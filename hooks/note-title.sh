#!/bin/sh
# say-it-once: notes the session's name (its /rename title) at each prompt, in run/<session>.title, for /side to name
# side sessions after it. A plain hook, because Claude Code's built-in security mod passes this event over user mods.
input=$(cat)
field() { printf '%s' "$input" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p" | head -1; }
session=$(field session_id)
title=$(field session_title)
[ -n "$session" ] && [ -n "$title" ] || exit 0
run="$HOME/.claude/say-it-once/run"
mkdir -p "$run" && printf '%s' "$title" > "$run/$session.title"
exit 0
