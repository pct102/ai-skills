#!/usr/bin/env bash
# Selftest for tools/sdlc-tokens.mjs and the places that call it.
#
# Proves the ledger holds what the provider reported and nothing invented:
#   - opencode steps are summed (input, output, reasoning, cache), a repeated event counts once
#   - a Claude result counts every model of the call, subagents included
#   - usage that cannot be read is "not measured", never 0 tokens
#   - oc-agent.sh logs each model attempt, also the one that hit its limit and the one that was killed
#   - a linked worktree writes to the main checkout's ledger
#
# Run from the repository root:  bash tools/selftest/tokens-selftest.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOLS="$(cd "$HERE/../.." && pwd)/tools"; TK="$TOOLS/sdlc-tokens.mjs"
pass=0
fail=0
check() { if [ "$2" = "$3" ]; then echo "ok   $1"; pass=$((pass + 1)); else echo "FAIL $1 (expected '$2', got '$3')"; fail=$((fail + 1)); fi; }

T="$(mktemp -d)"
case "$T" in /tmp/*|/var/*|/private/*) ;; *) echo "unexpected temp dir $T"; exit 1 ;; esac
trap 'rm -rf "$T"' EXIT
unset SDLC_TOKENS_FILE SDLC_TASK
export AUTOPILOT_GLOBAL_ENV="$T/none.env" OC_LEASE_DIR="$T/leases"
mkdir -p "$T/p" "$T/bin"; cd "$T/p" || exit 1
L=.sdlc/tokens/ledger.jsonl
q() { node -e 'const r=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n").map(JSON.parse);process.stdout.write(String(eval(process.argv[2])))' "${LEDGER:-$L}" "$1"; }
j() { node "$TK" --json "${@:2}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);process.stdout.write(String(eval(process.argv[1])))})' "$1"; }

# the shape opencode 2.4 prints
step() { echo '{"type":"step_finish","sessionID":"s","part":{"id":"'"$1"'","type":"step-finish","tokens":{"input":'"$2"',"output":'"$3"',"reasoning":'"$4"',"cache":{"read":'"$5"',"write":0}}}}'; }
{ step a 1000 30 20 2000; step a 1000 30 20 2000
  echo '{"type":"tool_use","part":{"tool":"read","state":{"output":"12345"}}}'
  step b 100 5 5 3000; echo 'not json'; } > ev.jsonl
mkdir -p .sdlc/features/f; echo '{"phase":"building"}' > .sdlc/features/f/status.json
node "$TK" --log --source opencode --file ev.jsonl --feature f --actor builder-ui --model m1 --step x/prompts/03-build-ui.md --rc 0 --ms 5
check "opencode steps are summed, a repeated event counts once" "1100 35 25 5000 2" "$(q '[r[0].in,r[0].out,r[0].reasoning,r[0].cacheRead,r[0].steps].join(" ")')"
check "…with the largest context and the tool output size" "3100 5" "$(q '[r[0].ctxMax,r[0].tools.read.chars].join(" ")')"
check "…under the feature's phase and a readable step name" "building build-ui" "$(q '[r[0].phase,r[0].step].join(" ")')"
check "the ledger is hidden from git by its own .gitignore" "*" "$(cat .sdlc/tokens/.gitignore)"

echo '{"type":"result","num_turns":4,"usage":{"input_tokens":1,"output_tokens":1},"modelUsage":{"big":{"inputTokens":10,"outputTokens":20,"cacheReadInputTokens":300,"cacheCreationInputTokens":70},"small":{"inputTokens":1,"outputTokens":2,"cacheReadInputTokens":3,"cacheCreationInputTokens":4}}}' > c.json
node "$TK" --log --source claude --file c.json --feature f --actor leader --phase spec
check "a Claude call counts every model it used" "11 22 303 74 4 big+small" "$(q '[r[1].in,r[1].out,r[1].cacheRead,r[1].cacheWrite,r[1].steps,r[1].model].join(" ")')"

echo 'Killed' > bad.json
node "$TK" --log --source claude --file bad.json --feature f --actor leader --outcome error
check "unreadable usage is recorded as not measured" "false undefined" "$(q '[r[2].measured,String(r[2].in)].join(" ")')"
check "the report adds it up by role and counts the unmeasured call apart" "6160 410 1" "$(j '[d.byRole.find(x=>x.name=="builder").tokens,d.byRole.find(x=>x.name=="leader").tokens,d.total.unmeasured].join(" ")')"
check "…and says so in words" "1" "$(node "$TK" | grep -c '1 call(s) reported no usage and are NOT in the total')"
check "a period outside the ledger is empty, not an error" "0 0" "$(node "$TK" --until 2020-01-01 >/dev/null; echo "$?") $(j d.total.calls --until 2020-01-01)"
check "a bad date is refused" "3" "$(node "$TK" --since nonsense >/dev/null 2>&1; echo $?)"

# ---- oc-agent.sh: every attempt of the model chain
cat > "$T/bin/opencode" <<'FAKE'
#!/bin/sh
case "$*" in *--help*) exit 0 ;; esac
[ "$1" = export ] && exit 1
m=""; while [ $# -gt 0 ]; do [ "$1" = -m ] && m=$2; shift; done
echo '{"type":"step_finish","sessionID":"s","part":{"id":"'$m'","tokens":{"input":100,"output":1,"reasoning":0,"cache":{"read":0,"write":0}}}}'
[ "$m" = m1 ] && { echo "429 Too Many Requests" >&2; exit 1; }
echo '{"type":"text","sessionID":"s","part":{"type":"text","text":"ok"}}'
echo $$ > "$FAKEPID"; exec sleep "${FAKE_SLEEP:-0}"
FAKE
chmod +x "$T/bin/opencode"; export PATH="$T/bin:$PATH" FAKEPID="$T/fake.pid"
echo hi > 01-go.md
BUILDER_MODEL=m1,m2 bash "$TOOLS/oc-agent.sh" builder chain 01-go.md >/dev/null 2>&1; rc=$?
check "the tokens of a model that hit its limit are kept, then the next model's" "0 m1:limited:100 m2:ok:100" "$rc $(q 'r.filter(x=>x.feature=="chain").map(x=>[x.model,x.outcome,x.in].join(":")).join(" ")')"
rm -f "$FAKEPID"; FAKE_SLEEP=20 BUILDER_MODEL=m2 bash "$TOOLS/oc-agent.sh" builder kill 01-go.md >/dev/null 2>&1 & W=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$FAKEPID" ] && break; sleep 0.5; done
kill -TERM $W; wait $W 2>/dev/null
check "a killed call leaves one line with what it spent" "killed:100" "$(q 'r.filter(x=>x.feature=="kill").map(x=>[x.outcome,x.in].join(":")).join(" ")')"
SDLC_TASK=qa-12 BUILDER_MODEL=m2 bash "$TOOLS/oc-agent.sh" builder daily 01-go.md >/dev/null 2>&1
check "the daily loop's task name is the step" "qa-12" "$(q 'r.at(-1).step')"
SDLC_TOKENS_FILE=/nonexistent/x BUILDER_MODEL=m2 bash "$TOOLS/oc-agent.sh" builder daily 01-go.md >/dev/null 2>&1; rc=$?
check "a ledger that cannot be written never fails the agent call" "0" "$rc"

# ---- a linked worktree
mkdir "$T/main" && cd "$T/main" && git init -q . && git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m x && git worktree add -q "$T/wt" 2>/dev/null
cd "$T/wt" && node "$TK" --log --source opencode --file "$T/p/ev.jsonl" --feature w --actor qa
check "a linked worktree writes to the main checkout's ledger" "1 0" "$(ls "$T/main/$L" 2>/dev/null | wc -l | tr -d ' ') $(ls "$T/wt/$L" 2>/dev/null | wc -l | tr -d ' ')"

echo
echo "passed=$pass failed=$fail"
[ "$fail" -eq 0 ]
