---
name: pct102-papercuts
description: Logs recurring repository friction (flaky script, misleading error, stale generated file, non-obvious gotcha) to the project's .agents/PAPERCUTS.md, and reviews that log on request. Use when something in the repo itself wastes time; not for product bugs or your own environment's failures.
---

# Papercuts

Record small repository friction without derailing the current task, so the next agent does not rediscover it.

## Two-question test

Log it only if both are true:

1. **Anyone would hit it.** Someone else on a fresh checkout would meet the same problem; it is not your sandbox, shell, machine, network or a one-time hiccup.
2. **The repo can fix it.** A change to its code, config, scripts or docs would prevent or shorten it.

Never log: permission or sandbox errors, your own shell mistakes, a failure that passed on retry with no repo-side cause, local state you corrupted, a third-party limit with no repo-side workaround, product bugs (those are issues), finished work, or secrets, personal data and local absolute paths.

## Log

1. Search `.agents/PAPERCUTS.md` in the project root for the same entry; do not add a duplicate. If the file is missing, create it with `# Papercuts`, `## Open` and `## Resolved`.
2. Append one item under `## Open`, one or two sentences: the command, error or path, the time it costs, and the smallest repo-side fix.

   `- [ ] 2026-01-31 (agent) <friction>. Fix or workaround: <smallest change>.`

3. Go back to the task. Do not fix it now unless the task needs it.

Leave the log out of commits that are about something else. If your role must not edit the project (QA), or you run in a temporary worktree whose changes are thrown away, put the entry in your final report instead.

## Review (only when asked)

Re-run the two-question test on every open entry, merge duplicates, check which still reproduce, and propose fixes ordered by time saved against upkeep. Recommend; edit or fix only when the user asks for that too. Move fixed items to `## Resolved` with the commit.

Adapted from the `papercuts` skill of [every-app/open-seo](https://github.com/every-app/open-seo) (MIT, see LICENSE).
