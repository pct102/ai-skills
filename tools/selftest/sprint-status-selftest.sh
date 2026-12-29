#!/usr/bin/env bash
# Offline test of `sprint.mjs status`: a content spec without the validator's HARD 0 line goes back to the spec step.
# Fake `gh`, throwaway git repo. Run from the repository root:  bash tools/selftest/sprint-status-selftest.sh
set -euo pipefail
SPRINT="$(cd "$(dirname "$0")/../.." && pwd)/skills/pct102-sprint/scripts/sprint.mjs"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/home" "$T/proj"
cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
case "$*" in
  "repo view"*) echo '{"nameWithOwner":"o/r"}' ;;
  *milestones*) echo '[{"title":"v1.0.0","number":1,"due_on":null,"description":"","open_issues":4}]' ;;
  *branches*) echo dev ;;
  *graphql*) echo '{"data":{"repository":{"milestone":{"issues":{"pageInfo":{"hasNextPage":false,"endCursor":null},"nodes":[]}}}}}' ;;
  "issue list --milestone"*) cat "$FX" ;;
  *) echo '[]' ;;
esac
GH
chmod +x "$T/bin/gh"
export PATH="$T/bin:$PATH" FX="$T/issues.json" HOME="$T/home"
cd "$T/proj"; git init -q; git config user.email t@example.com; git config user.name t
spec() { mkdir -p ".sdlc/features/$1"; printf '%s\n' "$2" > ".sdlc/features/$1/spec.md"; }
spec bare '`lib/question-engine/generators/a.ts`. Done when: validator HARD 0.'
spec proven '`lib/question-engine/generators/a.ts`. `96 keys x 200 seeds, HARD 0, SOFT 0`'
spec ui 'components/Button.tsx'
git add -A; git commit -qm x; git update-ref refs/remotes/origin/dev HEAD
node -e '
const issue = (number, body, ...comments) => ({ number, title: "t" + number, state: "OPEN", stateReason: null, labels: [{ name: "spec-ready" }], body, comments: comments.map((b) => ({ body: b, author: { login: "o" }, createdAt: "2026-01-01T00:00:00Z" })) })
console.log(JSON.stringify([
  issue(1, "", "Spec: `.sdlc/features/bare/spec.md`"),
  issue(2, "old: .sdlc/features/bare/spec.md", "Spec: `.sdlc/features/proven/` (`spec.md`)"),
  issue(3, "", "Spec: .sdlc/features/ui/spec.md."),
  issue(4, "no spec file", "Spec: .sdlc/features/on-a-task-branch/spec.md"),
]))' > "$FX"
node "$SPRINT" status | node -e '
const assert = require("node:assert/strict")
const open = JSON.parse(require("node:fs").readFileSync(0, "utf8")).open
assert.deepEqual(open.map((x) => x.next), ["spec", "implement", "implement", "implement"])
assert.match(open[0].specGap, /bare\/spec\.md: thiếu dòng kết quả validator/)
assert.equal(open[1].specGap, undefined)
console.log("sprint-status selftest: ok")'
