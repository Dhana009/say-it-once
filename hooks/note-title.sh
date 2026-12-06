#!/bin/sh
# say-it-once: notes the session's name (its /rename title) at each prompt, in run/<session>.title, for /side to name
# side sessions after it. A session with no title but a name /side gave it (sessions/<session>.json) gets that name
# from Claude Code too, so the chat shows the same name /side used. A plain hook, because Claude Code's built-in
# security mod passes this event over user mods.
input=$(cat)
field() { printf '%s' "$2" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p" | head -1; }
session=$(field session_id "$input")
title=$(field session_title "$input")
[ -n "$session" ] || exit 0
home="$HOME/.claude/say-it-once"
if [ -n "$title" ]; then
  mkdir -p "$home/run" && printf '%s' "$title" > "$home/run/$session.title"
  exit 0
fi
record="$home/sessions/$session.json"
[ -f "$record" ] || exit 0
name=$(field name "$(tr -d '\n' < "$record")")
[ -n "$name" ] || exit 0
mkdir -p "$home/run" && printf '%s' "$name" > "$home/run/$session.title"
printf '{"hookSpecificOutput":{"hookEventName":"UserPromptSubmit","sessionTitle":"%s"}}\n' "$name"
exit 0
