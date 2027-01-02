#!/usr/bin/env node
// sprint-history.mjs <vX.Y.Z> [--out <file.json>]   read-only. Run inside the project's git checkout.
// Reads every issue and comment of one milestone and counts where the work got stuck, for `retro`.
// The counts are keyword matches: they say which threads to read, they are not findings.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const isAgent = (body) => /automated agent|<!-- dsh-superagent:/i.test(body)
const head = (body) => body.split('\n').filter((l) => l.trim()).slice(0, 4).join('\n')
// CSS at-rules quoted in a comment are not people.
const mentions = (body) => [...body.matchAll(/(?:^|\s)@(?!(?:media|keyframes|import|apply|tailwind|layer)(?![\w-]))([a-z\d](?:[a-z\d-]*[a-z\d])?)/gi)].map((m) => m[1].toLowerCase())

// A verdict is a first line that opens with QA or the verdict itself; a Dev note that only cites a FAIL is not one.
const isFail = (line) => /^[\s#*>]*(?:(?:Kết quả )?QA\b.*)?(?<!không )(?:\bFAIL\b|CHƯA ĐẠT|KHÔNG ĐẠT)/.test(line)

export function signals(comments, owner) {
  let blocked = 0, fails = 0, ownerMentions = 0
  const roles = new Set(), waiting = new Set()
  for (const c of comments) {
    const author = c.author.toLowerCase(), body = c.body.replace(/`[^`]*`/g, '')
    waiting.delete(author)
    const top = head(body).replace(/This is by an automated agent, not a human\./g, '')
    if (isAgent(c.body)) {
      if (/^[\s#*>]*(BLOCKED\b|Bị chặn)/im.test(top)) blocked++
      if (isFail(top.split('\n').find((l) => l.trim() && !l.startsWith('<!--')) ?? '')) fails++
      continue
    }
    const role = body.match(/Dev:\s*@([\w-]+).*?QA:\s*@([\w-]+)/i)
    if (role) roles.add(`${role[1]}/${role[2]}`.toLowerCase())
    const to = mentions(body).filter((m) => m !== author)
    if (author === owner.toLowerCase() && to.length) ownerMentions++
    for (const m of to) waiting.add(m)
  }
  return { blocked, fails, ownerMentions, reassigned: Math.max(roles.size - 1, 0), unanswered: [...waiting] }
}

// More than two owner mentions means the owner had to push the work along.
export const score = (s) => s.blocked * 2 + s.fails * 2 + Math.max(s.ownerMentions - 2, 0) + s.reassigned + s.unanswered.length

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [version, ...args] = process.argv.slice(2)
  if (!version) { console.error('usage: sprint-history.mjs <milestone> [--out <file.json>]'); process.exit(2) }
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  const lines = (...a) => gh('api', '--paginate', ...a).split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const [owner, name] = JSON.parse(gh('repo', 'view', '--json', 'nameWithOwner')).nameWithOwner.split('/')
  const repo = `repos/${owner}/${name}`
  const milestone = lines(`${repo}/milestones?state=all&per_page=100`, '--jq', '.[]').find((m) => m.title === version)
  if (!milestone) { console.error(`no milestone "${version}"`); process.exit(1) }
  // One request per issue: a single bulk query with all comments is too big for GitHub on a large sprint.
  const issues = lines(`${repo}/issues?milestone=${milestone.number}&state=all&per_page=100`, '--jq', '.[] | select(.pull_request | not)').map((i) => {
    const comments = lines(`${repo}/issues/${i.number}/comments?per_page=100`, '--jq', '.[] | {author: .user.login, at: .created_at, body}')
    const s = signals(comments, owner)
    return { number: i.number, title: i.title, state: i.state, labels: i.labels.map((l) => l.name), body: i.body, ...s, score: score(s), comments }
  }).sort((a, b) => b.score - a.score || a.number - b.number)
  const out = args[0] === '--out' ? args[1] : null
  if (out) writeFileSync(out, JSON.stringify({ version, issues }, null, 1))
  const sum = (k) => issues.reduce((n, i) => n + i[k], 0)
  console.log(`${version}: ${issues.length} issues, ${sum('blocked')} blocked reports, ${sum('fails')} QA FAIL, ${sum('ownerMentions')} owner mentions`)
  console.log('| issue | blocked | FAIL | owner mentions | reassigned | unanswered | title |\n|---|---|---|---|---|---|---|')
  for (const i of issues.filter((x) => x.score > 0)) console.log(`| #${i.number} | ${i.blocked} | ${i.fails} | ${i.ownerMentions} | ${i.reassigned} | ${i.unanswered.join(' ') || '-'} | ${i.title.slice(0, 60).replace(/\|/g, '/')} |`)
}
