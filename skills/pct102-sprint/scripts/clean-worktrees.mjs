#!/usr/bin/env node
// clean-worktrees.mjs [--apply]   remove the worktrees agents left behind for finished issues (dry run without --apply)
// Run inside the project's git checkout. Only looks under SPRINT_WORKTREE_ROOT (default ~/.dsh/state/superagent/work).
// Removes a worktree only when ALL hold: its issue (number in the folder name) is closed; its HEAD is in origin/<PR_BASE>
// or is the head of a merged PR; nothing uncommitted; no ignored file beyond the rebuildable ones below; no process in it.
// Never uses --force and never deletes a branch.
import { execFile, execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, sep } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const opt = { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }
const sh = async (c, ...a) => (await run(c, a, opt)).stdout
const apply = process.argv.includes('--apply')
const base = `origin/${process.env.PR_BASE || 'dev'}`
const root = realpathSync(process.env.SPRINT_WORKTREE_ROOT || join(homedir(), '.dsh/state/superagent/work')) + sep
const REBUILDABLE = /^(node_modules|\.next|\.turbo|\.env[^/]*|next-env\.d\.ts|[^/]*\.tsbuildinfo|test-results|playwright-report|\.DS_Store)\/?$/

execFileSync('git', ['fetch', '-q', 'origin'], opt)
const [issues, prs] = await Promise.all([
  sh('gh', 'issue', 'list', '--state', 'closed', '--limit', '5000', '--json', 'number'),
  sh('gh', 'pr', 'list', '--state', 'merged', '--limit', '5000', '--json', 'headRefOid'),
])
const closed = new Set(JSON.parse(issues).map((i) => i.number))
const merged = new Set(JSON.parse(prs).map((p) => p.headRefOid))
// lsof exits 1 when it cannot read some processes; its output is still good, but no output at all means we know nothing.
const cwds = await run('lsof', ['-a', '-d', 'cwd', '-Fn'], opt).then((r) => r.stdout, (e) => e.stdout || '')
if (!cwds) throw new Error('lsof gave no output: cannot tell which worktrees are in use')
const inUse = cwds.split('\n').filter((l) => l.startsWith('n')).map((l) => l.slice(1) + sep)

const trees = (await sh('git', 'worktree', 'list', '--porcelain')).split('\n\n').filter(Boolean)
  .map((b) => ({ path: b.match(/^worktree (.*)$/m)[1], locked: /^locked/m.test(b) }))
  .filter((t) => t.path.startsWith(root))

const whyKeep = async ({ path, locked }) => {
  if (locked) return 'locked'
  const n = Number(basename(path).match(/-(\d+)(?:-|$)/)?.[1])
  if (!n) return 'no issue number in the name'
  if (!closed.has(n)) return `#${n} is not closed`
  if (inUse.some((d) => d.startsWith(path + sep))) return 'a process is running in it'
  const head = (await sh('git', '-C', path, 'rev-parse', 'HEAD')).trim()
  const inBase = await run('git', ['merge-base', '--is-ancestor', head, base]).then(() => true, () => false)
  if (!inBase && !merged.has(head)) return `commits not in ${base} or a merged PR`
  const status = (await sh('git', '-C', path, 'status', '--porcelain', '--ignored')).split('\n').filter(Boolean)
  if (status.some((l) => !l.startsWith('!!'))) return 'uncommitted files'
  const extra = status.map((l) => l.slice(3)).filter((f) => !REBUILDABLE.test(f))
  return extra.length ? `ignored files to look at: ${extra.slice(0, 5).join(', ')}` : null
}

const out = { apply, root, removable: [], removed: [], kept: [], failed: [] }
const queue = [...trees]
const worker = async () => {
  for (let t; (t = queue.shift());) {
    const name = basename(t.path)
    try {
      const why = await whyKeep(t)
      if (why) { out.kept.push(`${name}: ${why}`); continue }
      out.removable.push(name)
      if (apply) { await sh('git', 'worktree', 'remove', t.path); out.removed.push(name) }
    } catch (e) { out.failed.push(`${name}: ${String(e.stderr || e.message).trim()}`) }
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
console.log(JSON.stringify({ ...out, removable: apply ? out.removable.length : out.removable }, null, 1))
if (out.failed.length) process.exitCode = 1
