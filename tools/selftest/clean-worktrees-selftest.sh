#!/usr/bin/env bash
# Offline test of clean-worktrees.mjs: a throwaway repo and a fake gh; one worktree per rule.
set -euo pipefail
script="$(cd "$(dirname "$0")/../.." && pwd)/skills/pct102-sprint/scripts/clean-worktrees.mjs"
tmp="$(cd "$(mktemp -d)" && pwd -P)"; trap 'rm -rf "$tmp"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
mkdir "$tmp/bin" "$tmp/work"
git init -q -b dev "$tmp/repo"; cd "$tmp/repo"
printf 'node_modules\nnotes\n' > .gitignore; git add .; git commit -qm init
git clone -q --bare . "$tmp/origin.git"; git remote add origin "$tmp/origin.git"; git fetch -q
wt() { git worktree add -q -b "$1" "$tmp/work/$1"; }
for n in fix-issue-101-a fix-issue-102-a fix-issue-103-a fix-issue-104-a fix-issue-105-a fix-issue-106-a; do wt "$n"; done
git worktree add -q -b outside-101 "$tmp/outside-101-a"
mkdir "$tmp/work/fix-issue-101-a/node_modules"; touch "$tmp/work/fix-issue-101-a/node_modules/x"
touch "$tmp/work/fix-issue-103-a/new.txt"                                   # uncommitted
git -C "$tmp/work/fix-issue-104-a" commit -q --allow-empty -m local         # local-only commit
git -C "$tmp/work/fix-issue-105-a" commit -q --allow-empty -m squashed      # head of a merged PR
touch "$tmp/work/fix-issue-106-a/notes"                                     # ignored, not rebuildable
oid=$(git rev-parse fix-issue-105-a)
cat > "$tmp/bin/gh" <<G
#!/bin/sh
[ "\$1" = issue ] && echo '[{"number":101},{"number":103},{"number":104},{"number":105},{"number":106}]' || echo '[{"headRefOid":"$oid"}]'
G
chmod +x "$tmp/bin/gh"; export PATH="$tmp/bin:$PATH" SPRINT_WORKTREE_ROOT="$tmp/work"
node "$script" > /dev/null
[ "$(ls "$tmp/work" | wc -l)" -eq 6 ] || { echo "dry run removed something"; exit 1; }
node "$script" --apply > "$tmp/out.json"
got=$(ls "$tmp/work" | tr '\n' ' ')
[ "$got" = "fix-issue-102-a fix-issue-103-a fix-issue-104-a fix-issue-106-a " ] || { echo "kept: $got"; cat "$tmp/out.json"; exit 1; }
[ -d "$tmp/outside-101-a" ] || { echo "removed a worktree outside the root"; exit 1; }
git rev-parse -q --verify fix-issue-101-a > /dev/null || { echo "branch deleted"; exit 1; }
echo "clean-worktrees selftest: ok"
