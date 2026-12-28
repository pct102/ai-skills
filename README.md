# pct102-ai-skills

Personal AI software delivery skills.

## Included workflows

- `app-sdlc`: top-level product and project orchestrator
- `feature-lifecycle`: one feature from contract to verified delivery
- `feature-autopilot`: hands-off feature delivery; Claude leads, opencode agents build (in parallel slices when the feature is big) and QA writes and runs the e2e suite from a test contract; QA is a required, machine-checked gate
- `feature-diagrams`: after acceptance, draws how the feature is built and what the user does (Archify)
- `bug-fix`: reproduce, isolate, confirm, regress, fix, verify
- `pct102-papercuts`: logs repository friction (flaky script, misleading error, gotcha) to the project's `.agents/PAPERCUTS.md`, and reviews that log on request
- `pct102-frontend-patterns`: frontend component selection, integration, motion, accessibility, and visual QA
- `pct102-ui-qa`: black-box UI QA from a URL (clicks, dropdowns, scroll, resize, drag, dark mode, responsive, transitions) with GitHub issue drafts
- `pct102-dev-fix`: fixes one small GitHub issue from its URL, comments before/after evidence, sets `ready-for-test` (no autopilot)
- `pct102-sprint`: one-week sprint on GitHub: `inception`, `daily`, `release`, `review` (re-test what shipped), `retro` (repeated trouble → proposed rule changes)
- `pct102-qa-verify`: independently verifies a `ready-for-test` issue (on the local app or a deployed env URL), sweeps for sibling defects, sets `verified` or `needs-fix`, and closes it with `--close` when the fix is live
- `pct102-qa-review` (`qareview`): completes an issue a person filed by hand (not from ui-qa): reproduces it, appends steps / expected / actual / affected pages, retitles it `[QA] <Area>: <problem>`, and labels it `qa-reviewed` + `auto-fix` (so `devfix` takes it) or `needs-info` when it cannot be reproduced
- `pct102-lesson`: a classroom lesson as one printable HTML (student sheet plus teacher frame), built on Matt Pocock's `teach`, plus an optional interactive HTML slide deck for projecting
- `pct102-lead-spec`: writes the spec of one big issue (a feature, or one MUGA lesson: real words, confusions, passage, 10–15 generators, cognitive matrix, blind re-solved samples, pictures checked by eye) so a cheap agent can build it; publishes it through a PR into dev and sets `spec-ready`
- `pct102-exam`: an exam from a blueprint (ma trận đề), with answer key and rubric, gated by `scripts/examcheck.mjs`, exported to Word or PDF
- `markitdown`: converts PDF, DOCX, PPTX, XLSX, EPUB, HTML, CSV/JSON/XML and more to Markdown so a model without native file reading can understand them; `scripts/mdconvert.sh` batch-converts and flags scanned PDFs that need OCR
- `morphicons-animate`: makes interactive icons move (hamburger to X, plus to minus, chevron, heart pop, sun to moon, bell swing, arrow nudge) with transform-only CSS driven by `aria-expanded` / `aria-pressed`; reduced-motion safe; stylesheet in `assets/morph.css`
- `pct102-qa-lead-check` / `pct102-dev-lead-fix` / `pct102-qa-lead-verify`: the three stages of the by-hand QA loop (`tools/sdlc-daily.mjs check|fix|verify`): file grouped issues with screenshots from a crawl of the deployed dev URL, fix each with a fresh agent and gate-merge its PR into dev, verify and close on the deployed env. Each stage writes a markdown report

`tools/` is the part that decides whether work actually passed. See **The machine layer**
below.

## Which tool for which job

Start here. "Ref" means a file in `references/` (an optional external tool, installed on demand; scan with SkillSpector first).

| I want to... | Use |
| --- | --- |
| Build or change a feature, fix a bug | `feature-autopilot`, `feature-lifecycle`, `bug-fix` |
| Design a new UI (style, colors, fonts) | ui-ux-pro-max (ref), then `pct102-frontend-patterns`, then `impeccable` |
| Write or review React / Next.js code for speed | `vercel-react-best-practices` |
| Build a company or marketing site that stands out | taste-skill (ref) |
| Note repo friction so the next agent does not hit it again | `pct102-papercuts` |
| Test a web UI from its URL | `pct102-ui-qa`, `pct102-qa-verify` |
| Test a native or Electron app by hand | agent-desktop (ref, manual only) |
| Read a PDF, Word, Excel, slide file | `markitdown` |
| Research a topic | `research`, plus agent-reach (ref) for YouTube, GitHub, Bilibili |
| Draw an architecture or flow diagram | `archify` |
| Explain an idea as an interactive illustration | anatomy (ref) |
| Write a classroom lesson (printable, with teacher frame) | `pct102-lesson` |
| Write an exam with matrix, key and rubric | `pct102-exam` |
| Prepare a big issue for a cheap agent (spec, word list, pictures) | `pct102-lead-spec` |
| Make an interactive lesson or course | OpenMAIC (ref, runs as a service) |
| Write social content (Instagram) | instagram-agent-skill (ref) |
| Find a skill this repo lacks | aitmpl.com (ref) |

## Install

Keep one clone and link it, so `git pull` updates every agent:

```bash
bash tools/link-skills.sh --hook   # --hook re-links after every git pull (new skills appear)
```

### Project `.gitignore` for autopilot runs

`sdlc-ship` never stages these, but ignoring them keeps `git status` readable:

```gitignore
.sdlc/opencode-server.log
.sdlc/claude/
.sdlc/features/*/.oc/
.sdlc/features/*/trace.*
.sdlc/features/*/jev-ledger.jsonl
.sdlc/features/*/evidence/
.sdlc/features/*/evidence.json
.sdlc/features/*/status.json
.sdlc/features/*/run-branch
test-results/
playwright-report/
```

## Dependency model

Reusable capabilities such as `grill-me`, `brainstorm`, `ponytail`, `jev`, `tdd`, and code-review skills are dependency contracts rather than copied implementations. Read `references/dependencies.md` before installing or wiring external skills.

`tools/` has no dependencies beyond Node 18+ and a POSIX shell. That is deliberate: the
component that grants acceptance should not be able to fail to install.

## External references

- `obra/superpowers`: brainstorming, worktrees, plans, subagent execution, TDD, review, verification, and branch finishing
- `mattpocock/skills`: `grill-me`, `grilling`, `tdd`, `code-review`, plus `retro`, `git-guardrails`, and the spec/ticket flow (see `references/mattpocock-skills.md`)
- `DietrichGebert/ponytail`: lazy senior developer ladder and intensity modes
- React Bits: frontend component reference catalog
- `public-apis/public-apis`: API discovery and provider evaluation catalog
- `cth9191/site-clone`: authorized site teardown and measured rebuild reference
- `NVIDIA/SkillSpector`: external skill and MCP installation security gate
- `ItsssssJack/SlopMonster`: English user-facing copy quality reference
- `chaseai-yt/claudex-loop`: optional cross-model plan and implementation review
- `microsoft/playwright-mcp`: browser exploration, QA, and visual verification
- `tt-a1i/archify`: validated architecture, workflow, sequence, data-flow, and lifecycle diagrams (vendored, MIT, at `skills/archify/`)
- `garrytan/gstack`: selected product, design, engineering, QA, release, and safety patterns
- `msitarzewski/agency-agents`: selective specialist role catalog
- `nextlevelbuilder/ui-ux-pro-max-skill`: design system generation before UI work (`references/ui-ux-pro-max.md`)
- `vercel-labs/agent-skills` (`react-best-practices`): React and Next.js performance rules, vendored and pinned (`references/vercel-react-best-practices.md`)
- `Leonxlnx/taste-skill`: distinctive, browser-checked company sites (`references/taste-skill.md`)
- `Panniantong/Agent-Reach`: optional research sources, login channels off (`references/agent-reach.md`)
- `wheresryan22/anatomy`: on-request interactive isometric explainers (`references/anatomy.md`)
- `Jakeschincariol/instagram-agent-skill`: Instagram content skills, no posting (`references/instagram-agent-skill.md`)
- `davila7/claude-code-templates` (aitmpl.com): discovery catalog, scan before install (`references/aitmpl.md`)
- `vercel-labs/agent-desktop`: native app control, manual use only (`references/agent-desktop.md`)
- `THU-MAIC/OpenMAIC`: interactive classroom generator, run as a service (`references/openmaic.md`)
- Local Jev service (`tools/jev-proxy/`, backed by a free Google AI Studio key): bounded `noul`, `choice`, and `score` routing decisions

## Safety: autopilot runs unattended

`autopilot` starts the leader with `claude -p --dangerously-skip-permissions` and the builder/QA with `opencode --auto`, so agents run shell commands and edit files without asking. Run it only on a throwaway branch or git worktree, ideally in a container or VM, and never in a directory holding credentials you care about. The local opencode server gets a random per-run password and listens on `127.0.0.1` only. opencode 2.x only enforces that password on its `/api` routes: measured on 2.0.27, the older routes (`/session`, `/project`, `/config`) answer without it. The server never leaves loopback, but any process on this machine can reach those routes, so run autopilot on a machine you trust.

## Keeping `.sdlc/` out of git (optional)

By default a finished feature is committed with its spec, plan, acceptance contract and e2e tests under `.sdlc/features/<f>/`. For a project where you want those local only, set `COMMIT_SDLC=no` in `<project>/.sdlc/autopilot.env`: nothing under `.sdlc/` is ever committed, and `.sdlc/` is added to `.git/info/exclude` (a per-clone ignore, not a tracked file, so the repository itself is unchanged). The files stay on disk for you to read. Files already committed earlier are not touched; remove them from history yourself.

## Issue tracker (optional)

Set `ISSUE_TRACKER=github` or `jira` in `autopilot.env` and the QA agent files an issue for each product defect it finds, reusing an open one with the same title (`tools/sdlc-issue.mjs`). GitHub uses your `gh auth login`; for Jira set `JIRA_EMAIL` and `JIRA_API_TOKEN` in your shell or in that project's git-ignored `.sdlc/autopilot.env`.

**The tracker is chosen per project**, never globally: leave `ISSUE_TRACKER` unset in the shared `autopilot.env` and set it (plus the Jira site, project and credentials) in `<project>/.sdlc/autopilot.env`, so one project can use GitHub and another Jira. Run the tools from the project root. Source control is separate: commits and pushes use plain `git` against that project's own `origin` (GitHub, GitLab, anything). On Jira, `tools/sdlc-issue.mjs` can also `get` a ticket, list its `comments`, add a `comment` and `attach` evidence files (`--key ABC-123 --attach file`); attachments that look like credentials are refused.

## Configuration and secrets

After a feature is accepted, autopilot writes `diagrams/evidence.html`: every Playwright test, failures first, with its steps, errors and screenshots (a red-bordered picture is the same screenshot from an earlier failed run). The `qa-evidence` gate also reads Playwright's JSON report, so a run where every test was skipped no longer passes. Set `VISUAL_QA=1` in `autopilot.env` to have a second model (not the one that wrote the tests) look at the screenshots against the spec; what it flags appears on that page as suspicions and never changes the verdict.

No keys live in this repo. Copy `autopilot.env.example` to `autopilot.env` (git-ignored) to choose the leader, builder and QA models. Provider logins stay outside the repo (`claude login`, `opencode auth login`); the Jev proxy reads `GEMINI_API_KEY` or `~/.config/jev-cli/gemini_key.txt` (see `tools/jev-proxy/README.md`).

## Repository layout

```text
skills/
  app-sdlc/
  feature-lifecycle/
  bug-fix/
  pct102-frontend-patterns/
  pct102-ui-qa/
  pct102-dev-fix/
  pct102-qa-review/
  pct102-qa-verify/
  pct102-qa-lead-check/ pct102-dev-lead-fix/ pct102-qa-lead-verify/
  archify/                   ← vendored renderer for diagrams (MIT, pinned; see VENDORED.md)
references/
  dependencies.md
tools/
  sdlc-verify.mjs            ← grants or refuses `accepted`
  sdlc-dispatch.mjs          ← decides which lanes may run in parallel
  sdlc-slices.mjs            ← splits a feature into slices for parallel builders and audits file ownership
  oc-wait.sh                 ← waits for every running lane in one command
  claude-follow.mjs          ← live view of what the leader (headless Claude) is doing, with token totals
  claude-stop.mjs            ← why a leader call ended, and how long to wait when the usage window is spent
  sdlc-resume.sh             ← the scheduled, unattended pass
  autopilot.sh               ← `autopilot "<request>"`: server, live viewers, Claude, trace
  link-skills.sh             ← symlink skills/* into ~/.claude/skills (Claude + opencode read it)
  sdlc-issue.mjs             ← QA files/looks up a GitHub issue or Jira ticket per product defect (opt-in); `comment --image`, `label`, `--url` on GitHub
  ui-qa.mjs                 ← `ui-qa.mjs <url>`: black-box UI check engine behind pct102-ui-qa; `ui-qa.mjs file <dir>` files its issues
  sdlc-ship.mjs              ← commits one accepted feature: owned files only, never a protected branch (`PROTECTED_BRANCHES`)
  sdlc-diagrams.mjs          ← trace + status as Archify diagrams, one hub page per feature
  oc-agent.sh                ← calls an opencode builder/qa agent, keeps its session
  selftest/                  ← run-all.sh is the gate for the three tools above
```

The repository is intentionally source-oriented. An installer or agent-specific adapter can later copy or link these skills into a target project.

## The machine layer

`skills/` says what should happen. `tools/` decides whether it did. The split matters: an
agent that reads only the skills can talk itself into believing a feature is finished.

| file | owns | refuses to be overridden by |
| --- | --- | --- |
| `.sdlc/features/<f>/acceptance.yaml` | the definition of done | an agent's summary |
| `.sdlc/features/<f>/ownership.json` | which paths a lane may edit | prose in `plan.md` |
| `.sdlc/features/<f>/status.json` | the phase, the repair count, gate approvals | a self-reported status |
| `.sdlc/features/<f>/evidence.json` | the recorded check results | a claim that checks passed |

Token use is recorded per agent call in `.sdlc/tokens/ledger.jsonl` (leader, builder, QA, diagrams, and the agents of the
daily loop; failed model attempts too). Run it in the project:

```bash
node $AI_SKILLS_HOME/tools/sdlc-tokens.mjs --days 30            # by role, phase, step, model, feature
node $AI_SKILLS_HOME/tools/sdlc-tokens.mjs --feature <f> --json # one feature, for a before/after comparison
```

`evidence.md` is written for a human. It is never evidence on its own.

```bash
# does this feature actually pass?
node tools/sdlc-verify.mjs --feature <name>

# which lanes may run at the same time?
node tools/sdlc-dispatch.mjs

# unattended pass: resume what was interrupted, escalate what is stuck
bash tools/sdlc-resume.sh --run --exec '<command with {feature} and {worktree}>'
```

`sdlc-verify` exits `0` all passed, `1` something failed, `2` a human gate is pending,
`3` the contract or state is invalid. `sdlc-resume` exits `2` it did work, `1` a human is
needed, `0` nothing to do.

### Why the repair budget is a number

`status.json` counts failed validations against the feature's `budget` and moves the lane
to `escalated` on its own. An escalated lane does not recover by being re-run. Only
`--reset-repair` returns it to `validating`, and that is a triage decision for a person.

The alternative — a loop that retries until it happens to pass — is how an unattended run
quietly burns a day of tokens and reports success. See
`skills/app-sdlc/references/state-schema.md`.

### Why ownership is a file

Parallel lanes are only safe if the collision check is mechanical. `sdlc-dispatch` compares
the static directory prefixes in every `ownership.json` and defers overlapping lanes with a
`file_conflict:<lane>` reason. It is deliberately conservative: it may defer a lane that
would have been safe, and it will never admit two lanes that might touch the same file.

### Tests

```bash
bash tools/selftest/run-all.sh
```

76 assertions covering the three guarantees that make the rest trustworthy: acceptance
cannot be granted by accident, a failing lane cannot loop forever, and a parallel lane
cannot silently collide. A change to `tools/` that breaks them has broken the guarantee
that `accepted` means verified.

## License

MIT, see `LICENSE`. Vendored `skills/archify/` keeps its own license.
