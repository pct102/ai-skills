#!/usr/bin/env node
// sdlc-tokens.mjs — token ledger: one line per agent call, plus a report by role, phase, step and model.
//
//   --log --source opencode --file <events.jsonl> --feature <f> --actor <a> [--model <m>] [--step <s>] [--outcome <o>] [--rc <n>] [--ms <n>]
//   --log --source claude   --file <result.json>  (same options)
//   [--report] [--feature <f>] [--since <ISO date>] [--until <ISO date>] [--days <n>] [--top <n>] [--json]
//   --line [--feature <f>] [--since ...]        one-line total, for the end of a run
//
// oc-agent.sh logs every model attempt (also the ones that hit a limit, hung or were killed: their tokens are spent too),
// autopilot.sh logs every leader call. The numbers are the provider's own, read from the `step_finish` events of
// `opencode run --format json` and from the result object of `claude -p --output-format json`; nothing is estimated.
//
// Ledger: .sdlc/tokens/ledger.jsonl (git-ignored by its own .gitignore). From a linked git worktree it is the main checkout's
// file, so it survives the worktree. SDLC_TOKENS_FILE overrides the path.
//
// Not seen: a step that was cut before it finished, the child sessions an opencode agent may start, and agents that run through
// neither script (an interactive session, an AGENT_CMD other than oc-daily-agent.sh). A call whose usage could not be read is
// kept with measured:false and counted in the report, never shown as 0 tokens spent.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, basename, relative, resolve } from 'node:path'

const a = process.argv.slice(2)
const has = (k) => a.includes('--' + k)
const opt = (k, d = '') => { const i = a.indexOf('--' + k); return i < 0 || a[i + 1] === undefined ? d : a[i + 1] }
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const fail = (m) => { console.error(m); process.exit(3) }

function ledgerPath() {
  if (process.env.SDLC_TOKENS_FILE) return process.env.SDLC_TOKENS_FILE
  let root = process.cwd()
  try {
    const git = (...x) => execFileSync('git', ['rev-parse', ...x], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    const own = resolve(git('--git-dir')), common = resolve(git('--git-common-dir'))
    if (own !== common && basename(common) === '.git') root = join(dirname(common), git('--show-prefix'))
  } catch {}
  return join(root, '.sdlc', 'tokens', 'ledger.jsonl')
}
const LEDGER = ledgerPath()

const parseLines = (f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } })

// ---------- reading what one call used
function fromOpencode(file) {
  const u = { in: 0, out: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0, steps: 0, ctxMax: 0, tools: {} }, seen = new Set()
  for (const e of parseLines(file)) {
    const p = e.part || {}
    if (e.type === 'step_finish' && p.tokens) {
      if (p.id && seen.has(p.id)) continue
      seen.add(p.id)
      const t = p.tokens, i = num(t.input), r = num(t.cache?.read), w = num(t.cache?.write)
      u.in += i; u.cacheRead += r; u.cacheWrite += w; u.out += num(t.output); u.reasoning += num(t.reasoning); u.steps++
      u.ctxMax = Math.max(u.ctxMax, i + r + w)
    } else if (e.type === 'tool_use') { // characters each tool put into the context: what the next steps read again
      const o = p.state?.output, n = typeof o === 'string' ? o.length : 0, t = (u.tools[p.tool || '?'] ||= { calls: 0, chars: 0 })
      t.calls++; t.chars += n
    }
  }
  return u
}
function fromClaude(file) {
  let j = JSON.parse(readFileSync(file, 'utf8'))
  if (Array.isArray(j)) j = j.find((x) => x && x.type === 'result')
  const models = Object.entries(j?.modelUsage || {}), u = { in: 0, out: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0, steps: num(j?.num_turns) }
  if (models.length) { // the whole call, subagents included
    for (const [, m] of models) { u.in += num(m.inputTokens); u.out += num(m.outputTokens); u.cacheRead += num(m.cacheReadInputTokens); u.cacheWrite += num(m.cacheCreationInputTokens) }
    u.model = models.map(([k]) => k).join('+')
  } else if (j?.usage) {
    const m = j.usage; u.in = num(m.input_tokens); u.out = num(m.output_tokens); u.cacheRead = num(m.cache_read_input_tokens); u.cacheWrite = num(m.cache_creation_input_tokens)
  } else throw new Error('no usage in the result')
  return u
}

if (has('log')) {
  const source = opt('source'), file = opt('file'), feature = opt('feature') || fail('--feature required')
  if (!['opencode', 'claude'].includes(source)) fail('--source opencode|claude')
  let u = null
  try { u = source === 'claude' ? fromClaude(file) : fromOpencode(file) } catch {}
  // opencode that did not report a single finished step: a model that never answered (limited, silent) spent nothing; anything else is unknown
  const outcome = opt('outcome', 'ok'), measured = !!u && (source === 'claude' || u.steps > 0 || ['limited', 'silent'].includes(outcome))
  let phase = opt('phase'); if (!phase) try { phase = JSON.parse(readFileSync(join('.sdlc', 'features', feature, 'status.json'), 'utf8')).phase || '' } catch {}
  const e = { ts: new Date().toISOString(), source, feature, actor: opt('actor', '?'), phase: phase || undefined,
    step: opt('step').replace(/^.*\//, '').replace(/\.md$/, '').replace(/^\d+-/, '') || undefined,
    outcome, rc: opt('rc') === '' ? undefined : num(opt('rc')), ms: opt('ms') === '' ? undefined : num(opt('ms')), measured, ...(measured ? u : {}) }
  e.model = u?.model || opt('model') || undefined
  if (e.tools && !Object.keys(e.tools).length) delete e.tools
  mkdirSync(dirname(LEDGER), { recursive: true })
  if (!process.env.SDLC_TOKENS_FILE && !existsSync(join(dirname(LEDGER), '.gitignore'))) writeFileSync(join(dirname(LEDGER), '.gitignore'), '*\n')
  appendFileSync(LEDGER, JSON.stringify(e) + '\n')
  process.exit(0)
}

// ---------- report
const day = (k) => { const v = opt(k); if (!v) return null; const d = new Date(v); return isNaN(d) ? fail(`--${k}: not a date: ${v}`) : d.toISOString() }
const since = day('since') || (opt('days') ? new Date(Date.now() - num(opt('days')) * 864e5).toISOString() : ''), until = day('until') || '9'
const rows = (existsSync(LEDGER) ? parseLines(LEDGER) : []).filter((e) => (!opt('feature') || e.feature === opt('feature')) && e.ts >= since && e.ts < until)
const total = (e) => num(e.in) + num(e.out) + num(e.reasoning) + num(e.cacheRead) + num(e.cacheWrite)
const sum = (list) => {
  const m = list.filter((e) => e.measured), t = m.reduce((s, e) => s + total(e), 0), steps = m.reduce((s, e) => s + num(e.steps), 0), cache = m.reduce((s, e) => s + num(e.cacheRead), 0)
  return { calls: list.length, unmeasured: list.length - m.length, steps, tokens: t, perStep: steps ? Math.round(t / steps) : 0, cachePct: t ? Math.round((100 * cache) / t) : 0,
    out: m.reduce((s, e) => s + num(e.out) + num(e.reasoning), 0), ctxMax: Math.max(0, ...m.map((e) => num(e.ctxMax))) }
}
const group = (key) => {
  const g = new Map(); for (const e of rows) { const k = key(e) || '-'; g.set(k, [...(g.get(k) || []), e]) }
  return [...g].map(([name, l]) => ({ name, ...sum(l) })).sort((x, y) => y.tokens - x.tokens)
}
const h = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n))
const all = sum(rows), lost = sum(rows.filter((e) => e.outcome !== 'ok')), where = relative(process.cwd(), LEDGER) || LEDGER
const role = (e) => e.actor.split('-')[0]

if (has('line')) {
  const missing = all.unmeasured ? `, ${all.unmeasured} call(s) not measured` : ''
  console.log(rows.length ? `tokens: ${h(all.tokens)} in ${all.calls} call(s), ${all.steps} steps, ${h(all.perStep)} per step (${group(role).map((g) => `${g.name} ${h(g.tokens)}`).join(', ')}${missing})` : 'tokens: nothing recorded for this run')
  process.exit(0)
}
const tools = {}
for (const e of rows) for (const [k, v] of Object.entries(e.tools || {})) { const t = (tools[k] ||= { calls: 0, chars: 0 }); t.calls += v.calls; t.chars += v.chars }
const data = { ledger: where, total: all, notOk: lost, byRole: group(role), byPhase: group((e) => e.phase), byStep: group((e) => `${role(e)}: ${e.step || e.phase || '-'}`),
  byModel: group((e) => e.model), byFeature: group((e) => e.feature), byOutcome: group((e) => e.outcome),
  toolOutput: Object.entries(tools).map(([name, t]) => ({ name, ...t })).sort((x, y) => y.chars - x.chars) }
if (has('json')) { console.log(JSON.stringify(data, null, 2)); process.exit(0) }
if (!rows.length) { console.log(`no calls recorded in ${where}${since || opt('feature') ? ' for this filter' : ''}`); process.exit(0) }

const top = num(opt('top', '12')) || 12
const table = (title, list) => {
  console.log(`\n## ${title}\n\n| | tokens | share | calls | steps | per step | cache read | output | largest context |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`)
  for (const g of list.slice(0, top)) console.log(`| ${g.name.replace(/\|/g, '/')} | ${h(g.tokens)} | ${all.tokens ? Math.round((100 * g.tokens) / all.tokens) : 0}% | ${g.calls}${g.unmeasured ? ` (${g.unmeasured} not measured)` : ''} | ${g.steps} | ${h(g.perStep)} | ${g.cachePct}% | ${h(g.out)} | ${g.ctxMax ? h(g.ctxMax) : '-'} |`)
  if (list.length > top) console.log(`\n(${list.length - top} more, use --top)`)
}
console.log(`# Token use\n\n${rows[0].ts.slice(0, 16)} to ${rows.at(-1).ts.slice(0, 16)} UTC, ${where}\n\nTotal **${h(all.tokens)}** in ${all.calls} calls and ${all.steps} steps: ${h(all.perStep)} per step, ${all.cachePct}% cache reads, ${h(all.out)} output.`)
if (all.unmeasured) console.log(`${all.unmeasured} call(s) reported no usage and are NOT in the total.`)
if (lost.calls) console.log(`${lost.calls} call(s) did not end ok (limit, silent, stalled, timeout, killed, error): ${h(lost.tokens)}.`)
table('By role', data.byRole); table('By phase', data.byPhase); table('By step', data.byStep); table('By model', data.byModel)
if (!opt('feature')) table('By feature', data.byFeature)
if (lost.calls) table('By outcome', data.byOutcome)
if (data.toolOutput.length) {
  console.log('\n## Tool output put into the context (opencode calls)\n\n| tool | calls | characters | per call |\n| --- | ---: | ---: | ---: |')
  for (const t of data.toolOutput.slice(0, top)) console.log(`| ${t.name} | ${t.calls} | ${h(t.chars)} | ${h(Math.round(t.chars / t.calls))} |`)
}
