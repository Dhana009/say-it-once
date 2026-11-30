#!/bin/sh
# Tests hooks/note-title.sh in a throwaway HOME. Run: sh tests/test_note_title.sh
here=$(cd "$(dirname "$0")/.." && pwd)
fails=0
tmp=$(mktemp -d)
printf '{"session_id": "s1", "session_title": "plugin › 1 thresholds", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh"
[ "$(cat "$tmp/.claude/say-it-once/run/s1.title" 2>/dev/null)" = "plugin › 1 thresholds" ] && echo "pass: the session's name is saved for /side (harm: side sessions that cannot be named)" || { echo "FAIL: title not saved"; fails=$((fails + 1)); }
printf '{"session_id": "s2", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh"
[ ! -e "$tmp/.claude/say-it-once/run/s2.title" ] && echo "pass: no name, nothing saved (harm: an empty name used)" || { echo "FAIL: empty title saved"; fails=$((fails + 1)); }
rm -rf "$tmp"
[ "$fails" -eq 0 ] && echo "all pass" || { echo "$fails failed"; exit 1; }
