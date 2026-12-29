---
name: pct102-lead-spec
description: Writes the spec for one big GitHub issue (a feature, an enhancement, a bug with no known cause, or one MUGA lesson's 10–15 question generators) before a cheap agent such as dsh-superagent implements it. For a lesson it picks the real words, the confusions used as distractors, the reading passage, the generator list and the cognitive-level matrix, re-solves sample answers, and makes and checks the pictures. Posts the result on the issue and sets spec-ready. Use when the user gives an issue URL labelled needs-spec or asks to "spec", "lead-spec" or "chuẩn bị" an issue; not for small fixes (they go straight to the agent), not for writing the code, and not for teacher lessons or exams (pct102-lesson, pct102-exam).
---

# Lead spec

The agent that implements runs on a free text-only model. It codes well when every judgment is already made, and it makes things up when it has to choose: it invented "huôc" and "suôi" for #227 and kept them through five QA rounds. This skill makes those judgments with a strong model, once, and writes them where the agent will read them. It never writes the generator or feature code.

## Input

- An issue URL. The repository's local clone, for reading code and running checks.
- Run only on issues the owner labelled `needs-spec`. If the label is missing, ask whether the issue is big enough; a small fix needs no spec.

## Who decides what (do not let two skills decide one thing)

| Decision | Owner |
| --- | --- |
| Content: real words, confusions, passage, matrix, sample questions, pictures | this skill |
| Which base generator type, reuse or new (Steps 1–2 of the repo's `generator-create`) | this skill, written into the spec |
| Code, registration, tags, running the validator (Steps 3–5 of `generator-create`) | the implementing agent |
| Right or wrong | the repo's validator (`npm run validate:generator`) and QA |
| Teacher lesson HTML, exam papers | `pct102-lesson`, `pct102-exam`: never call them from here |

## 1. Read before writing

1. The issue, every comment, and the issues it links or is blocked by: `gh issue view <n> --repo <repo> --comments`.
2. The repo's rules: `AGENTS.md`, `.muga/lessons/INDEX.md`. Grep the lessons for words from the issue (`grep -i "fill\|ảnh\|distractor" .muga/lessons/*.md`) and copy every relevant ID into the spec.
3. For a lesson: `docs/VIETNAMESE-G1-ACTIVITY-PACK.md` (key list §1, bank size §2, fill rules §3a/§3b, reference files §10), the lesson's notes in `docs/lessonData/grade1/vietnamese-TAP1-NOTES.md` or `TAP2-NOTES.md`, and the textbook PDF pages for that lesson (use `markitdown`; read only, never copy text, D-V6).
   **English lesson (MUGA):** the source is the Global Success textbooks, never the Unit title alone. Follow `docs/lessonData/SGK-ENGLISH.md` (`git show origin/dev:docs/lessonData/SGK-ENGLISH.md`): download the book from the private release `sgk-english`, render the Unit's pages to images and look at them (scans with no text layer, so `markitdown` returns nothing), and name the file and pages read in the spec's source line. A book listed there as missing or damaged: ask the owner and stop.
4. `generator-create` Steps 1–2 in `.agents/skills/generator-create/SKILL.md`: decide reuse or new and record why.

## 2. Size the spec to the issue

| Issue | Write |
| --- | --- |
| Enhancement of one area | One comment: goal, done-when list, rules and reference files that apply. No files. |
| Feature, unknown-cause bug | `spec.md` and `plan.md` in `.sdlc/features/<date>-<topic>/`, following `AGENTS.md` §4 (Evidence table, `New in this spec`, `npm run spec:verify`). |
| One lesson (MUGA) | `spec.md` from `references/lesson-template.md`, in `.sdlc/features/<date>-tv1-bai-<n>/`, plus pictures. No `plan.md`: the template's generator table is the plan. |

Get the date from `date +%F`, not from memory.

## 3. A lesson: decide the content

Fill every section of `references/lesson-template.md`. The parts the cheap model gets wrong are the reason this skill exists, so do them carefully:

- **Words.** For each vần, 6–12 real words a six-year-old knows, each with a short meaning hint (the hint is what fill questions show, never the word). Check every word with the repo's dictionary; a word that fails is replaced, not added to the extra list unless it is a real word the dictionary lacks (say why):
  ```bash
  node -e 'const fs=require("fs");const set=new Set(["vi-syllables.txt","vi-syllables-extra.txt"].flatMap(f=>fs.readFileSync("src/scripts/data/"+f,"utf8").split("\n").map(l=>l.replace(/#.*/,"").trim().normalize("NFC").toLowerCase())));const bad=process.argv.slice(1).flatMap(w=>w.normalize("NFC").toLowerCase().split(/\s+/)).filter(s=>!set.has(s));console.log(bad.length?"NOT FOUND: "+bad.join(", "):"all real")' -- "luộc rau" "buộc dây"
  ```
  The dictionary places tones old-style (hoá); the validator accepts the modern style the repo uses (hóa), so a modern-style miss is fine.
- **Confusions.** The mistakes children really make with these vần (uôc/uôt, ươi/ươu, a wrong tone, a missing letter). Distractors come only from this list.
- **Passage.** 6–10 short real sentences using the lesson's words, written in your own words. They are copied verbatim into the code, so they must be final.
- **Generators.** 10–15 keys: the 7 required for the lesson type (§1) plus optional ones that fit. For each: key, factory, what it asks, bank items (at least 10), which rule IDs apply.
- **Matrix** (from `pct102-exam`). Each key gets a cognitive level: Nhận biết, Thông hiểu or Vận dụng. A lesson needs at least two keys at Thông hiểu or above.
- **Samples.** 10 sample questions across the keys, each with its answer. Then **re-solve each from the question alone, without looking at your answer**, and fix any mismatch. Re-solve only from what the pupil's screen shows: a type that does not show the passage may not depend on the passage. Wrong keys are the main failure of model-written questions.
- **The pack is code, in the spec (§5.5 of the template).** The free model that implements retypes tables badly, and a spec item that the repo's validator rejects (a word missing from the dictionary, `fill-answer-not-in-text`, a 7-card reorder) only shows up after the Dev has built the lesson: five lessons of the 41–50 batch stopped on exactly this and waited for the owner. So you write the final pack file yourself, as a fenced block ` ```ts file=<repo path> `, and prove it before publishing:
  1. In a throw-away worktree from `origin/dev` (never commit this): `node scripts/spec/pack-from-spec.mjs --write <spec.md> --lesson <n>`, add the registry import and table line and the tag line the spec names, then run `npm run validate:generator -- --grade <g> --lesson <n>` and `npx tsc --noEmit`.
  2. Anything the validator rejects is **your** defect: change the item in the spec (replace the word, shorten the reorder, keep the blank's word inside the passage), then run again. Do not leave a "NOT FOUND" or a HARD finding for the Dev to settle, and do not add a syllable to `vi-syllables-extra.txt` unless it is a real word the dictionary lacks, with the reason on its line.
  3. Paste the result line (`N keys x 200 seeds, HARD 0 …`) into the spec header. No HARD 0 line, no `spec-ready`.
  Start the pack from the nearest existing one of the same grade (`lib/question-engine/generators/vietG<g>PackL*.ts`) so factories and bank shapes match.

## 4. Pictures (only if the lesson has `_IMAGE_PICK`)

**Reuse before drawing, across the whole parent.** A parent covers several lessons and a picture serves every lesson, grade and subject. Before drawing for a subtask, read the parent's spec (and its siblings' pictures tables) and run `npm run images:find` for every word: a picture the parent or a sibling already made, or that the library already holds as `approved`, is reused and recorded as "dùng lại"; never drawn twice. Draw only what no one has drawn. The QA no longer re-looks at library pictures (AGENTS.md §1b), so the only human look is yours here and the owner's on the spec PR below.

Pictures live in one shared library, one file per thing, for every lesson, grade and subject: `public/images/library/<english-concept>.jpg` (issue #801, spec `.sdlc/features/2026-12-02-image-library-concept-naming/spec.md`). Never name a file after a lesson (`bai<n>-`) or in accent-stripped Vietnamese: that is what produced three flag files and `canh` / `canh2`.

0. **Guard.** If the repo has no `scripts/images-find.js`, #801 is not built yet. Do NOT generate pictures: list the words that need one in the spec and tell the owner.
1. Pick words that can be drawn unambiguously (a thing or an animal, not "ngoan" or "buộc").
2. **Look up first:** `npm run images:find -- "<word>" ...` for every word. An `approved` hit is reused as `/images/library/<concept>.jpg`; never draw it again. Record reuse in the spec.
3. For each miss, name the concept: English ASCII describing what is drawn, no digits, no lesson or grade, `vn-` prefix only for things with no English word (`toad`, `soup`, `tree-branch`). Write `subjects.json` as `{"toad": {"subject": "A brown toad with bumpy warty skin, sitting, side view, only the toad, no rock, no plants", "vi": ["con cóc", "cóc"]}}`: describe the thing in English with its distinguishing features, never the Vietnamese word; `vi` lists every Vietnamese label the picture may illustrate. A white subject (cow, stork, white cat) adds `"white": true`. Follow `.agents/skills/image-generate/SKILL.md` in the repo.
4. In the repo: `npm run images:gen -- --subjects <path>/subjects.json` (local Z-Image-Turbo, switching to Cloudflare Workers AI by itself when local fails; keys from `.env.development.local`, never print them). Report which pictures came from which provider. Never conclude "mflux is not installed" from `which mflux` or a missing `.env.development.local`: the tool is `~/.local/bin/mflux-generate-z-image-turbo` (not on PATH) and the model is `~/Models/Z-Image-Turbo`; check with `ls` on those two paths, then just run the script and read its own output. No service has to be started. If it hangs, check `sysctl vm.swapusage` and see the repo's `image-generate` skill (q8 model).
5. **Look at every image** with the Read tool (`npm run images:sheet -- --status pending-review --out <dir>` makes a labelled sheet) and check it against Q1–Q26 of the repo's `image-generate` skill. If it does not clearly show the word, fix the subject and regenerate (`--redo <concept>`), up to 3 times; then drop the word.
6. `npm run images:approve -- <concept>[,<concept>] --i-looked-at-every-image`. The validator then fails any option whose picture does not list that word in `vi`.

## 5. Publish

0. **Subtask rule (saves Vercel deploys: the Free plan allows 100 per day for the whole account).** Check whether the issue is a subtask: `gh api repos/{owner}/{repo}/issues/<n> --jq '.parent_issue_url'` (or the "Parent: #N" line on the issue). If it is, the work goes on the parent's task branch, never straight to `dev`. Use the branch the parent already has on origin or names in its body (for example `feature-400-new-dashboard`); only when none exists is it `task/issue-<parent>`. Below, `task/issue-<parent>` means that branch:
   - Make sure `task/issue-<parent>` exists and is based on the latest `origin/dev` (create it from `origin/dev` if missing; if it is behind, `git rebase origin/dev` or merge `origin/dev` into it, and push). Do this first, every time.
   - Branch the spec from it (`spec/issue-<n>` from `origin/task/issue-<parent>`), open the PR with `--base task/issue-<parent>`, and merge it there.
   - Write into the spec's "done" section: "Base branch: `task/issue-<parent>`. Open the PR into it, not into `dev`. Only the parent issue's PR goes into `dev`."
   - An issue with no parent follows step 1 as written.
1. Branch from the latest `origin/dev`: `spec/issue-<n>`. Commit the spec directory, any new pictures and `public/images/library/index.json`. Run `npm run spec:verify <spec.md>` for a feature spec; for a lesson, the pack proof of §3 replaces the word check. Push and open a PR into `dev`. **Merge policy:**
   - No new or changed file under `public/images/library/` (`git diff --name-only origin/dev...HEAD -- public/images/library/` prints nothing): when CI is green, merge it yourself with `gh pr merge <pr> --rebase --delete-branch`, so the agent starts from a `dev` that has the spec. No owner review is needed.
   - Any new or changed picture: **do not merge.** Leave the PR open, attach the labelled sheet (`npm run images:sheet`), tell the owner which pictures are new, and wait for the owner's merge. That review is the only human look a picture gets; after it, QA relies on the validator.
2. Comment on the issue in Vietnamese. Start with the PR link and the spec path. Then add one `<details>` section per part: words, confusions, passage, generators and matrix, samples, pictures (a table of word and file), and the rule IDs that apply. End with what "done" means, in checkable terms, including `npm run validate:generator -- --lesson <n>` exit 0.
3. Labels: `gh issue edit <n> --add-label spec-ready --remove-label needs-spec`.
4. Tell the owner the spec is ready and which accounts to tag. Do not tag the agent yourself; the owner decides who builds and who verifies.

## 6. Parent first, then its subtasks

A MUGA parent ("Phần 5/7 — Bài 41–50") is specced once and its subtasks (one per lesson) are marked ready from that spec:

1. **Parent.** Write one `spec.md` for the whole part: the shared decisions (conventions, word list, confusions, pictures table) and, for each lesson, its §5.5 pack block with the proof of §3. Make and approve the pictures for all lessons here (reuse first, §4). Publish with the merge policy of §5 step 1: no new pictures merges itself, new pictures wait for the owner.
2. **Each subtask.** No new spec file and no new PR. Check the parent spec has a pack block for this lesson and that `pack-from-spec.mjs --check` on a clean `origin/dev` tree reports it as MISSING (not built yet) rather than DIFFERS. Skip drawing: the parent already did. Comment on the subtask with the pointer ("Spec của phần #<parent> đã merge vào `dev`: `<path>`, mục Bài <n>"), the base branch (`task/issue-<parent>`), the tag line, and the proof result line; set `spec-ready`.
3. **No QA role on a subtask.** The owner gives each subtask a Dev only; QA works on the parent after the parent merged into `dev` (AGENTS.md §1c).

## Done when

- [ ] The pack block is in the spec, `validate:generator` printed HARD 0 for it on a clean `origin/dev` tree, and the result line is in the spec header.
- [ ] Every syllable the spec uses passes the dictionary, or is in `vi-syllables-extra.txt` with a reason on its line.
- [ ] 10–15 keys, each with at least 10 bank items, and a cognitive level for each.
- [ ] 10 samples re-solved blind, with no mismatch left.
- [ ] Every picture was looked up in the library first (and in the parent spec); every new one was looked at and approved (`images:approve`).
- [ ] Spec PR merged into `dev` (itself when no new pictures; by the owner when there are); issue comment posted; `spec-ready` set.
