#!/bin/sh
# Tests hooks/note-title.sh in a throwaway HOME. Run: sh tests/test_note_title.sh
here=$(cd "$(dirname "$0")/.." && pwd)
fails=0
tmp=$(mktemp -d)
printf '{"session_id": "s1", "session_title": "plugin › 1 thresholds", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh"
[ "$(cat "$tmp/.claude/say-it-once/run/s1.title" 2>/dev/null)" = "plugin › 1 thresholds" ] && echo "pass: the session's name is saved for /side (harm: side sessions that cannot be named)" || { echo "FAIL: title not saved"; fails=$((fails + 1)); }
printf '{"session_id": "s2", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh"
[ ! -e "$tmp/.claude/say-it-once/run/s2.title" ] && echo "pass: no name, nothing saved (harm: an empty name used)" || { echo "FAIL: empty title saved"; fails=$((fails + 1)); }
mkdir -p "$tmp/.claude/say-it-once/sessions"
printf '{\n "name": "question 1",\n "opened": 1\n}' > "$tmp/.claude/say-it-once/sessions/s3.json"
out=$(printf '{"session_id": "s3", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh")
[ "$out" = '{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","sessionTitle":"question 1"}}' ] && echo "pass: a name /side gave becomes the session's title (harm: the chat shows no name)" || { echo "FAIL: got $out"; fails=$((fails + 1)); }
out=$(printf '{"session_id": "s3", "session_title": "mine", "prompt": "hi"}' | HOME="$tmp" sh "$here/hooks/note-title.sh")
[ -z "$out" ] && [ "$(cat "$tmp/.claude/say-it-once/run/s3.title")" = "mine" ] && echo "pass: the person's own /rename wins (harm: their name overwritten)" || { echo "FAIL: own title not kept"; fails=$((fails + 1)); }
rm -rf "$tmp"
[ "$fails" -eq 0 ] && echo "all pass" || { echo "$fails failed"; exit 1; }
