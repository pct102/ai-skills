# review: is what the sprint shipped really working?

Run after `release`. Argument: the version (default: the newest closed milestone).
**Find and record only.** Do not change code, rules or labels of existing issues, and open no pull request.

1. **Inventory.** `gh issue list --milestone <v> --state all -L 500 --json number,title,labels,state`. Group by what a tester does: content (question generators, texts, pictures), student screens and flows, admin screens, tooling with nothing to see.
   Before testing, list what is **already filed**: `gh issue list --state all --search "<v> in:title" -L 100` and the next milestone's bugs. A defect with an issue is listed with its number, not counted again; a filed one that looks fixed but is still open goes under "ready to close".
   Note **what you are testing**: `git rev-list --count <v>..origin/<deploy branch>`. When the env is past the sprint's tag, say so, and for each failing check run it at the tag too: report "already there at <v>" or "came after <v>".
2. **How to test** comes from the project's `AGENTS.md` on the branch the dev env deploys (which role proves what, how to sign in, what is read-only). It wins over this file. Test the deployed dev URL only; no URL or no sign-in means `BLOCKED`, never a local substitute.
3. **Test every item**, not a sample, with `pct102-qa-verify`'s method for signing in and evidence:
   - content: preview **every** generator key of every lesson the sprint touched, with the project's own preview script when its `AGENTS.md` names one (do not write another). Count keys previewed against keys in the specs and report both numbers;
   - screens and flows: drive the real flow as the role that uses it;
   - run the project's own checks on that commit (validators, picture checks, `tsc`) and report the real output.
   - Pictures: only a model that can see them may judge them. Otherwise list them as not covered.
4. **Report** `.sdlc/sprint/<v>/review.md` (make `.sdlc/sprint/.gitignore` containing `*` first: reports and screenshots are not committed), in the owner's language: commit and URL tested; a table of every issue with result (`ok`, `defect`, `not covered` + why); defects with page, role, steps and one screenshot each; check output.
5. **One issue, with approval.** Draft `Sprint <v> review: <n> defects left`, a checklist with one line per defect and its evidence, in the next milestone. The report file exists only on this machine, so the issue must stand alone: environment, defects, evidence, not covered. Show it and wait; create it only after the owner agrees, with the publish check of `pct102-qa-verify` step 6 (no secrets, no real people's data). Nothing left: say so and create nothing.
6. Report in five lines: tested, defects, not covered, where the report is. Suggest `retro`.
