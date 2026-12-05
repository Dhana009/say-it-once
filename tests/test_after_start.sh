#!/bin/sh
# Tests hooks/after-start.sh in a throwaway HOME. Run: sh tests/test_after_start.sh
# Each case names the harm it guards against.
here=$(cd "$(dirname "$0")/.." && pwd)
fails=0
tmp=$(mktemp -d)
run() { printf '{"session_id": "s1", "source": "%s", "cwd": "%s"}' "$1" "$2" | HOME="$tmp" sh "$here/hooks/after-start.sh"; }
has() { if printf '%s' "$3" | grep -q -- "$2"; then echo "pass: $1"; else echo "FAIL: $1"; printf '%s\n' "$3"; fails=$((fails + 1)); fi; }
lacks() { if printf '%s' "$3" | grep -q -- "$2"; then echo "FAIL: $1"; printf '%s\n' "$3"; fails=$((fails + 1)); else echo "pass: $1"; fi; }
mkdir -p "$tmp/.claude" "$tmp/proj/.claude" "$tmp/.claude/say-it-once/run"
printf -- '- answer in short lines\n' > "$tmp/.claude/always-load.md"
printf -- '- the word is MANGO\n' > "$tmp/proj/.claude/always-load.md"
long=$(awk 'BEGIN { for (i = 0; i < 2000; i++) printf "x" }')
handoff="$tmp/.claude/say-it-once/s1.md"
words() { awk 'BEGIN { for (i = 0; i < 60; i++) printf "word " }' > "$handoff"; }

out=$(run startup "$tmp/proj")
has "the user's and the project's lists reach Claude at start (harm: an agreed rule never seen)" "MANGO" "$out"
has "  ...the user's list too" "short lines" "$out"
has "Claude is told where an agreed rule goes (harm: the agent cannot add one)" "$tmp/proj/.claude/always-load.md" "$out"
has "Claude adds a rule only when the user asks (harm: agents filling the list on their own)" "only when the user asks for a rule to be kept always" "$out"
out=$(run compact "$tmp/proj")
has "the lists come back after every compaction, Claude Code's own included (harm: a rule lost at compaction)" "MANGO" "$out"
out=$(run startup "$tmp")
[ "$(printf '%s' "$out" | grep -c 'short lines')" = 1 ] && echo "pass: a session in the home folder reads its list once (harm: the same rules twice)" || { echo "FAIL: home list twice"; fails=$((fails + 1)); }
printf '%s' "$long" > "$tmp/proj/.claude/always-load.md"
out=$(run startup "$tmp/proj")
has "a long list is named, not pasted (harm: a list crowding the context)" "is long (" "$out"
has "a long list tells the agent to tell the user it is no longer handed over whole (harm: rules silently dropped)" "no longer handed over whole" "$out"
printf -- '- the word is MANGO\n' > "$tmp/proj/.claude/always-load.md"

rm -f "$tmp/.claude/say-it-once/run/"*
words
out=$(run compact "$tmp/proj")
has "after Claude Code's own compaction, a fresh handoff is pointed at (harm: nothing reloaded)" "resume handoff is at $handoff" "$out"
out=$(run compact "$tmp/proj")
lacks "a handoff older than the last compaction is not pointed at again (harm: finished steps redone)" "resume handoff" "$out"
rm -f "$tmp/.claude/say-it-once/run/"*
words; sleep 1; : > "$tmp/.claude/say-it-once/run/s1.started"
out=$(run compact "$tmp/proj")
lacks "a handoff from before this run started is not pointed at (harm: yesterday's steps redone)" "resume handoff" "$out"
rm -f "$tmp/.claude/say-it-once/run/"*
words; : > "$tmp/.claude/say-it-once/run/s1.noted"
out=$(run compact "$tmp/proj")
lacks "no pointer when the mod gave this compaction its own note (harm: the same note twice)" "resume handoff" "$out"
rm -f "$tmp/.claude/say-it-once/run/"*
words
out=$(run startup "$tmp/proj")
lacks "a new session is not pointed at an old handoff (harm: a stale handoff in a new session)" "resume handoff" "$out"
rm -rf "$tmp"

[ "$fails" -eq 0 ] && echo "all pass" || { echo "$fails failed"; exit 1; }
