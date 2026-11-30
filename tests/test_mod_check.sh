#!/bin/sh
# Tests hooks/mod-check.sh in a throwaway HOME. Run: sh tests/test_mod_check.sh
# Each case names the harm it guards against.
here=$(cd "$(dirname "$0")/.." && pwd)
fails=0
check() { # name, expected (note|quiet), actual output
  case "$2:$3" in
    note:*"did not load"*|quiet:) echo "pass: $1" ;;
    *) echo "FAIL: $1 (got: $3)"; fails=$((fails + 1)) ;;
  esac
}
run() { printf '%s' "$1" | HOME="$tmp" sh "$here/hooks/mod-check.sh"; }

tmp=$(mktemp -d)
check "no mark: the person is told the mod did not load (harm: silent loss at compaction)" note "$(run '{"session_id": "s1"}')"
check "told once per session (harm: the same note on every prompt)" quiet "$(run '{"session_id": "s1"}')"
mkdir -p "$tmp/.claude/say-it-once/run" && : > "$tmp/.claude/say-it-once/run/s2.alive"
check "mark present: quiet (harm: a false warning)" quiet "$(run '{"session_id": "s2"}')"
check "no session id: quiet (harm: a note nobody can act on)" quiet "$(run '{}')"
: > "$tmp/.claude/say-it-once/run/cleared"
check "just after a /clear, the new id is accepted (harm: a false warning after /clear)" quiet "$(run '{"session_id": "s3"}')"
rm -rf "$tmp"

[ "$fails" -eq 0 ] && echo "all pass" || { echo "$fails failed"; exit 1; }
