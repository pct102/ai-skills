#!/usr/bin/env node
// sprint.mjs status [--since <hours>]   read-only JSON: current sprint, what moved, next action per open issue
// sprint.mjs recurring --mark <id>[,<id>]   remember that a repeated-problem pattern was reported this sprint
// sprint.mjs board [--apply]            match the project board's Status to issue state, copy it to the GitHub
//                                       issue status, and move single-milestone views to the current sprint
//                                       (dry run without --apply)
// Run inside the project's git checkout. SPRINT_PROJECT=<owner>/<number> enables `board`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const json = (...a) => JSON.parse(gh(...a))
const [cmd = 'status', ...args] = process.argv.slice(2)
const repo = json('repo', 'view', '--json', 'nameWithOwner').nameWithOwner
const semver = (t) => (t.match(/^v(\d+)\.(\d+)\.(\d+)$/) || []).slice(1).map(Number)
const bySemver = (a, b) => { const x = semver(a.title), y = semver(b.title); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] }
const openSprints = () => json('api', `repos/${repo}/milestones?state=open&per_page=100`).filter((m) => semver(m.title).length).sort(bySemver)


// ---- parents: an open issue with sub-issues. `ready` = every subtask is closed, local-verified or verified.
const parentsOf = (m) => {
  const [o, r] = repo.split('/')
  const list = []
  let after = null
  do {
    const out = json('api', 'graphql', '-f', 'query=query($o:String!,$r:String!,$m:Int!,$a:String){repository(owner:$o,name:$r){milestone(number:$m){issues(first:100,after:$a,states:OPEN){pageInfo{hasNextPage endCursor} nodes{number title subIssuesSummary{total}}}}}}',
      '-f', `o=${o}`, '-f', `r=${r}`, '-F', `m=${m.number}`, ...(after ? ['-f', `a=${after}`] : [])).data.repository.milestone.issues
    list.push(...out.nodes.filter((n) => n.subIssuesSummary.total > 0))
    after = out.pageInfo.hasNextPage ? out.pageInfo.endCursor : null
  } while (after)
  return list.map((p) => {
    const subs = json('api', 'graphql', '-f', 'query=query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){subIssues(first:100){nodes{number state labels(first:30){nodes{name}}}}}}}',
      '-f', `o=${o}`, '-f', `r=${r}`, '-F', `n=${p.number}`).data.repository.issue.subIssues.nodes
    const lab = (s) => s.labels.nodes.map((l) => l.name)
    const done = (s) => s.state === 'CLOSED' || lab(s).includes('verified')
    const local = (s) => lab(s).includes('local-verified')
    return {
      number: p.number, title: p.title, total: subs.length,
      closed: subs.filter((s) => s.state === 'CLOSED').length,
      verified: subs.filter((s) => lab(s).includes('verified')).length,
      localVerified: subs.filter(local).length,
      notReady: subs.filter((s) => !done(s) && !local(s)).map((s) => s.number),
      ready: subs.length > 0 && subs.every((s) => done(s) || local(s)),
    }
  })
}

// ---- repeated problems: the same trouble in >= `threshold` issues of the sprint is a rule/spec/skill/prompt problem,
// not bad luck. Patterns live in references/patterns.json; a pattern is reported once per sprint (state file below).
const here = dirname(fileURLToPath(import.meta.url))
const PATTERNS = JSON.parse(readFileSync(join(here, '..', 'references', 'patterns.json'), 'utf8'))
const stateFile = (version) => join(homedir(), '.local', 'state', 'pct102-sprint', repo.replace('/', '__'), `${version}-recurring.json`)
const reportedIds = (version) => (existsSync(stateFile(version)) ? JSON.parse(readFileSync(stateFile(version), 'utf8')) : [])
export const recurringOf = (issues, version, owner, now = Date.now(), threshold = 5) => PATTERNS.map((p) => {
  const re = new RegExp(p.regex, 'i')
  const hit = issues.filter((x) => {
    const cs = x.comments.filter((c) => (c.author?.login ?? '') !== owner)
    if (p.kind === 'stalled') {
      const last = x.comments.at(-1)
      return x.state === 'OPEN' && last && (last.author?.login ?? '') !== owner && re.test(last.body)
        && now - Date.parse(last.createdAt) > p.hours * 3600e3 && !x.labels.some((l) => l.name === 'verified')
    }
    return cs.some((c) => re.test(p.head ? c.body.split('\n').filter((l) => l.trim()).slice(0, 4).join('\n') : c.body))
  }).map((x) => x.number)
  return { id: p.id, title: p.title, count: hit.length, issues: hit.slice(0, 40), threshold, crossed: hit.length >= threshold, alreadyReported: reportedIds(version).includes(p.id), fix: p.fix }
})

// Latest QA verdict in the comments. The first verdict word near the top wins: later text often quotes an older verdict.
export const verdict = (comments) => {
  for (const c of [...comments].reverse()) {
    const head = c.body.split('\n').filter((l) => l.trim()).slice(0, 4).join('\n')
    if (!/qa|verify|PASS|FAIL|ĐẠT/i.test(head)) continue
    const hit = head.match(/CHƯA ĐẠT|KHÔNG ĐẠT|\bFAIL\b|\bPASS\b|ĐẠT/)
    if (hit) return /PASS|^ĐẠT/.test(hit[0]) ? 'PASS' : 'FAIL'
  }
  return null
}

// ---- questions: an agent stopped until a person answers. The label `awaiting-answer` marks them (dsh-superagent sets and
// removes it); a question that ends the thread without the label is listed too, so one that was never labelled is not lost.
// `answered` with the label still on: the owner replied and the agent has not picked it up.
const AWAITING = 'awaiting-answer'
const plain = (body) => body.replace(/<!--[\s\S]*?-->/g, '').replace(/^This is by an automated agent, not a human\.?/i, '').trim()
export const questionOf = (issue, owner, now = Date.now()) => {
  const labelled = issue.labels.some((l) => l.name === AWAITING)
  const byOwner = (c) => (c.author?.login ?? '') === owner
  // A short message with a question anywhere in it asks (agents ask in one); a long report only when it ends with one.
  const asks = (c) => { const t = plain(c.body); return /^\W*BLOCKED\b/im.test(t.slice(0, 300)) || /\?\W*$/.test(t) || (t.length < 600 && /\?(\s|$)/.test(t)) }
  const cs = issue.comments, last = cs.at(-1)
  const answered = !!last && byOwner(last)
  if (!labelled && (!last || answered || !asks(last) || issue.labels.some((l) => l.name === 'verified'))) return null
  // The run of agent comments the question belongs to: after the owner's previous reply.
  let end = cs.length
  while (end > 0 && byOwner(cs[end - 1])) end--
  let start = end
  while (start > 0 && !byOwner(cs[start - 1])) start--
  const run = cs.slice(start, end), first = run.find(asks) ?? run.at(-1), short = run.findLast(asks) ?? run.at(-1)
  const hours = (at) => Math.round((now - Date.parse(at)) / 360e3) / 10
  return {
    number: issue.number, title: issue.title, labelled, answered,
    asker: short?.author?.login ?? null, question: short ? plain(short.body).slice(0, 600) : null,
    details: first?.url ?? null, waitingHours: first ? hours(first.createdAt) : null,
    ...(answered ? { answeredHoursAgo: hours(cs[end].createdAt) } : {}),
  }
}

// ---- Dev evidence: open issues handed in (a label says so, or a PR naming them merged) without the evidence comment or label.
// The rule is the project's own scripts/qa/dev-done.mjs on origin/dev; a project without it gets [].
const missingEvidenceOf = async (issues, merged) => {
  let rule
  try {
    const src = execFileSync('git', ['show', 'origin/dev:scripts/qa/dev-done.mjs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    rule = await import(`data:text/javascript,${encodeURIComponent(src)}`)
  } catch { return [] }
  const inPr = new Set(merged.filter((p) => !/^(spec|docs)\b/.test(p.title)).flatMap((p) => [...p.title.matchAll(/#(\d+)/g)].map((m) => Number(m[1]))))
  return issues.filter((x) => x.state === 'OPEN' && (inPr.has(x.number) || x.labels.some((l) => ['local-verified', 'ready-for-test', 'in-verify'].includes(l.name))))
    .map((x) => ({ number: x.number, title: x.title, missing: rule.missingOf(x) })).filter((x) => x.missing.length)
}

// ---- content specs: a spec that changes generators must carry the validator's own result line ("96 keys x 200 seeds, HARD 0").
// Without it the Dev finds the rejected words after building the lesson and stops. The spec is the newest `.sdlc/features/<dir>`
// the issue names, read from origin/dev; one that is not there (a subtask's spec on its task branch, a spec in a comment) is not judged.
const SPEC_PROVEN = /keys? x \d+ seeds, HARD 0\b/
const fromDev = (path) => { try { return execFileSync('git', ['show', `origin/dev:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return null } }
export const specGapOf = (issue, read = fromDev) => {
  const texts = [issue.body ?? '', ...issue.comments.map((c) => c.body)].reverse()
  const dir = texts.map((t) => [...t.matchAll(/\.sdlc\/features\/([\w.-]*\w)/g)].at(-1)?.[1]).find(Boolean)
  const path = `.sdlc/features/${dir}/spec.md`, spec = dir ? read(path) : null
  if (!spec || !spec.includes('lib/question-engine/generators/') || SPEC_PROVEN.test(spec)) return null
  return `${path}: thiếu dòng kết quả validator "N keys x 200 seeds, HARD 0"`
}

const nextAction = (labels, v, reopened, question) => {
  const has = (l) => labels.includes(l)
  if (question) return question.answered ? 'in-progress' : 'answer'
  if (has('needs-human') || has('needs-info')) return 'owner-decision'
  // A running re-test, or a reopened issue not verified again, outranks any older verdict.
  if (has('in-verify') || (reopened && !has('verified'))) return has('needs-fix') ? 'fix' : 'qa-verify'
  if (has('needs-fix') || v === 'FAIL') return 'fix'
  // `local-verified` alone is a subtask waiting for its parent; with `ready-for-test` it is a standalone issue QA tests itself.
  const subtask = has('local-verified') && !has('ready-for-test')
  if (has('verified') || (v === 'PASS' && !subtask)) return 'close'
  if (subtask) return 'merge-to-dev'
  if (has('ready-for-test') || has('in-verify')) return 'qa-verify'
  if (has('in-progress')) return 'in-progress'
  if (has('spec-ready')) return 'implement'
  if (has('needs-spec') || has('feature')) return 'spec'
  if (has('auto-fix')) return 'fix'
  return 'owner-decision'
}

if (cmd === 'status') {
  const i = args.indexOf('--since')
  const hours = i >= 0 ? Number(args[i + 1]) : 24
  const since = new Date(Date.now() - hours * 3600e3).toISOString()
  const milestones = openSprints()
  const m = milestones[0]
  const issues = m ? json('issue', 'list', '--milestone', m.title, '--state', 'all', '-L', '500', '--json', 'number,title,state,stateReason,labels,body,comments,closedAt') : []
  const owner = repo.split('/')[0]
  // Labelled issues of the whole repository, also outside the sprint, and the unlabelled questions of the sprint and of
  // every open issue that moved in the last 30 days: work also runs on issues without a milestone.
  const recent = json('issue', 'list', '--state', 'open', '--search', `updated:>=${new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)} comments:>0 no:milestone`, '-L', '200', '--json', 'number,title,state,labels,comments')
  const asked = json('issue', 'list', '--label', AWAITING, '--state', 'open', '-L', '200', '--json', 'number,title,labels,comments')
  const known = new Set(asked.map((x) => x.number))
  const awaiting = [...asked, ...[...issues, ...recent].filter((x) => x.state === 'OPEN' && !known.has(x.number))]
    .map((x) => questionOf(x, owner)).filter(Boolean).sort((a, b) => a.answered - b.answered || b.waitingHours - a.waitingHours)
  const questions = new Map(awaiting.map((q) => [q.number, q]))
  const open = issues.filter((x) => x.state === 'OPEN').map((x) => {
    const labels = x.labels.map((l) => l.name), v = verdict(x.comments)
    const next = nextAction(labels, v, x.stateReason === 'REOPENED', questions.get(x.number))
    const specGap = next === 'implement' ? specGapOf(x) : null
    return { number: x.number, title: x.title, labels, verdict: v, next: specGap ? 'spec' : next, ...(specGap ? { specGap } : {}) }
  })
  const mergedSince = json('pr', 'list', '--state', 'merged', '--search', `merged:>=${since}`, '-L', '200', '--json', 'number,title,baseRefName')
  const branches = gh('api', `repos/${repo}/branches?per_page=100`, '--paginate', '--jq', '.[].name').split('\n')
  console.log(JSON.stringify({
    repo, now: new Date().toISOString(), since,
    awaiting,
    devBranchExists: branches.includes(process.env.PR_BASE || 'dev'),
    sprint: m ? { version: m.title, due: m.due_on, goal: m.description, done: issues.length - open.length, total: issues.length } : null,
    upcoming: milestones.slice(1).map((x) => ({ version: x.title, due: x.due_on, open: x.open_issues, goal: x.description })),
    closedSince: json('issue', 'list', '--state', 'closed', '--search', `closed:>=${since}`, '-L', '200', '--json', 'number,title,milestone'),
    mergedSince,
    missingEvidence: await missingEvidenceOf(issues, mergedSince),
    newSince: json('issue', 'list', '--state', 'open', '--search', `created:>=${since} no:milestone`, '-L', '200', '--json', 'number,title,labels'),
    parents: m ? parentsOf(m) : [],
    recurring: m ? recurringOf(issues, m.title, owner) : [],
    open,
  }, null, 1))
} else if (cmd === 'recurring') {
  const i = args.indexOf('--mark')
  const version = openSprints()[0]?.title
  if (i < 0 || !args[i + 1] || !version) { console.error('usage: sprint.mjs recurring --mark <id>[,<id>]'); process.exit(2) }
  const ids = [...new Set([...reportedIds(version), ...args[i + 1].split(',')])]
  mkdirSync(dirname(stateFile(version)), { recursive: true })
  writeFileSync(stateFile(version), JSON.stringify(ids))
  console.log(`marked as reported for ${version}: ${ids.join(', ')}`)
} else if (cmd === 'board') {
  const [owner, number] = (process.env.SPRINT_PROJECT || '').split('/')
  if (!number) throw new Error('set SPRINT_PROJECT=<owner>/<number>')
  const project = json('project', 'view', number, '--owner', owner, '--format', 'json').id
  const field = json('project', 'field-list', number, '--owner', owner, '--format', 'json').fields.find((f) => f.name === 'Status')
  const q = `query($p:ID!,$endCursor:String){node(id:$p){... on ProjectV2{items(first:100,after:$endCursor){pageInfo{hasNextPage endCursor} nodes{id isArchived s:fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}} content{... on Issue{id number state status{name} milestone{title} repository{nameWithOwner} labels(first:30){nodes{name}}}}}}}}}`
  const items = gh('api', 'graphql', '--paginate', '-f', `query=${q}`, '-f', `p=${project}`, '--jq', '.data.node.items.nodes[]').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const [repoOwner, repoName] = repo.split('/')
  const issueStatuses = json('api', 'graphql', '-f', 'query=query($o:String!,$r:String!){repository(owner:$o,name:$r){planningStatuses(first:20){nodes{id name}}}}', '-f', `o=${repoOwner}`, '-f', `r=${repoName}`).data.repository.planningStatuses?.nodes ?? []
  // Board Status -> GitHub issue status. The board is the source.
  const toIssue = { Backlog: 'Backlog', Todo: 'Todo', 'In Progress': 'In progress', 'Ready for Test': 'In review', Done: 'Done' }
  const has = (name) => field.options.some((o) => o.name === name)
  let n = 0
  for (const it of items) {
    const c = it.content
    if (it.isArchived || !c?.number || c.repository.nameWithOwner !== repo) continue
    const l = c.labels.nodes.map((x) => x.name)
    const want = c.state === 'CLOSED' ? 'Done'
      : l.some((x) => ['in-progress', 'needs-fix'].includes(x)) ? 'In Progress'
      : l.some((x) => ['ready-for-test', 'in-verify', 'verified'].includes(x)) ? 'Ready for Test'
      : l.includes('local-verified') ? 'In Progress'
      // No label says where it is: only Backlog <-> Todo follows the milestone, any other choice stays the owner's.
      : !has('Backlog') ? null
      : c.milestone && (!it.s || it.s.name === 'Backlog') ? 'Todo'
      : !c.milestone && (!it.s || it.s.name === 'Todo') ? 'Backlog'
      : null
    if (want && it.s?.name !== want) {
      console.log(`#${c.number}: ${it.s?.name ?? '(none)'} -> ${want}`); n++
      if (args.includes('--apply')) {
        gh('project', 'item-edit', '--id', it.id, '--project-id', project, '--field-id', field.id, '--single-select-option-id', field.options.find((o) => o.name === want).id)
      }
    }
    // Closed issues keep GitHub's own status (Done, Not planned, Duplicate).
    const target = c.state === 'OPEN' && issueStatuses.find((s) => s.name === toIssue[want ?? it.s?.name])
    if (target && c.status?.name !== target.name) {
      console.log(`#${c.number}: issue status ${c.status?.name ?? '(none)'} -> ${target.name}`); n++
      if (args.includes('--apply')) {
        gh('api', 'graphql', '-f', 'query=mutation($i:ID!,$s:ID!){setIssueStatus(input:{issueId:$i,statusId:$s}){clientMutationId}}', '-f', `i=${c.id}`, '-f', `s=${target.id}`)
      }
    }
  }
  console.log(`${n} change(s) ${args.includes('--apply') ? 'applied' : 'pending (dry run)'}`)
  // A view filtered to one sprint milestone (and nothing else) follows the current sprint.
  const sprint = openSprints()[0]?.title
  const views = json('api', 'graphql', '-f', 'query=query($p:ID!){node(id:$p){... on ProjectV2{views(first:50){nodes{id name filter}}}}}', '-f', `p=${project}`).data.node.views.nodes
  for (const view of views) {
    const old = view.filter?.trim().match(/^milestone:"?(v\d+\.\d+\.\d+)"?$/)?.[1]
    if (!sprint || !old || old === sprint) continue
    console.log(`view "${view.name}": milestone:${old} -> milestone:${sprint}${args.includes('--apply') ? '' : ' (dry run)'}`)
    if (args.includes('--apply')) {
      gh('api', 'graphql', '-f', 'query=mutation($v:ID!,$f:String!){updateProjectV2View(input:{viewId:$v,filter:$f}){clientMutationId}}', '-f', `v=${view.id}`, '-f', `f=milestone:${sprint}`)
    }
  }
} else {
  console.error('usage: sprint.mjs status [--since <hours>] | recurring --mark <id> | board [--apply]'); process.exit(2)
}
