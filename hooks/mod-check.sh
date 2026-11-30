#!/bin/sh
# The mods check (piece 2b): tells the person when say-it-once is installed but its mod did not load.
#
# Claude Code runs this plain hook at every prompt (UserPromptSubmit), with the prompt's details as JSON on standard
# input. The mod writes ~/.claude/say-it-once/run/<session>.alive when it starts; a missing mark means the mod did not
# load, so nothing guards against losing context at compaction. Then this prints one note, once per session, which
# Claude Code hands to Claude as context, and Claude tells the person how to fix it. It never blocks anything.

# The session's id, read from the JSON Claude Code sends.
session=$(sed -n 's/.*"session_id" *: *"\([^"]*\)".*/\1/p' | head -1)
[ -n "$session" ] || exit 0

run="$HOME/.claude/say-it-once/run"
[ -f "$run/$session.alive" ] && exit 0
[ -f "$run/$session.warned" ] && exit 0
# A /clear gives the session a new id before the mod has marked it: the mod marks run/cleared at the /clear.
if [ -n "$(find "$run/cleared" -mmin -5 2>/dev/null)" ]; then
  : > "$run/$session.alive"
  exit 0
fi
mkdir -p "$run" && : > "$run/$session.warned"

echo "[say-it-once] The say-it-once plugin is installed, but its mod did not load in this session, so nothing will hand off before compaction or reload after it. Tell the user this in one line, with the fix: update Claude Code to 2.1.305 or later (claude update) and restart it; if the note comes back, run 'claude plugin validate' on the say-it-once plugin folder."
exit 0
