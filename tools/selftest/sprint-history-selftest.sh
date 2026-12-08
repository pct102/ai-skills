#!/usr/bin/env bash
# Offline test of the signals sprint-history.mjs counts.
set -euo pipefail
cd "$(dirname "$0")/../.."
node --input-type=module -e '
import assert from "node:assert/strict"
const { signals, score } = await import("./skills/pct102-sprint/scripts/sprint-history.mjs")
const c = (author, body) => ({ author, body })
const bot = "This is by an automated agent, not a human.\n\n"
const s = signals([
  c("Owner", "Dev: @dev1 , QA: @qa1 @dev1 implement"),
  c("dev1", bot + "DEV LOCAL VERIFIED"),
  c("owner", "@qa1 qaverify"),
  c("qa1", bot + "**Bị chặn** khi qaverify"),
  c("owner", "Dev: @dev2 , QA: @qa1 @qa1 qaverify; if blocked say bị chặn"),
  c("qa1", bot + "## Kết quả QA: FAIL\nfinding"),
  c("owner", "@dev2 fix, see `@types/node`"),
], "owner")
assert.deepEqual(s, { blocked: 1, fails: 1, ownerMentions: 4, reassigned: 1, unanswered: ["dev2"] })
assert.equal(score(s), 8)
console.log("sprint-history selftest: ok")
'
