---
name: pct102-tdd
description: Applies the red-green-refactor loop from obra/superpowers and mattpocock/skills to behavior changes and regression fixes. Use before editing implementation logic when a durable test can capture the contract; prefer the installed test-driven-development or tdd skill when available.
---

# Personal TDD Adapter

Use the installed `test-driven-development` skill from `obra/superpowers` or `tdd` from `mattpocock/skills` first.

Before writing a test, agree on the public seam being tested and read the project's `CONTEXT.md` or equivalent vocabulary when present.

## Test gate

Before adding or changing a test, answer all four. A missing answer means do not write that test yet:

1. Which observable behavior, invariant or contract does it protect?
2. Which credible regression makes it fail?
3. Why does existing coverage not already catch that? Test each contract once, at the strongest boundary; prefer a new table case over a near-duplicate test.
4. Does it need a seam in production code (export, flag, injection hook) that no production caller needs? If so, test at the real boundary instead.

Reject tests that assert nothing, grep source or import strings, compare output with a value produced by the code under test, mock the behavior they claim to check, or would break under a refactor that keeps behavior. A bug's regression test must be seen failing on the unfixed code for the intended reason.

The gate is adapted from the `test-audit` skill of [every-app/open-seo](https://github.com/every-app/open-seo) (MIT, see LICENSE).

## Loop

For each vertical slice:

1. Write one behavior-focused test.
2. Run it and confirm it fails for the intended missing behavior.
3. Implement the minimum code required to pass.
4. Run the focused test.
5. Run related tests.
6. Refactor only after green, or leave refactoring to the review stage.
7. Run the full project test suite before completion.

Tests should describe observable behavior through a public interface, not private implementation. Do not weaken or delete a test to make it pass. If the expectation is wrong, return to the feature contract or diagnose the defect first.
