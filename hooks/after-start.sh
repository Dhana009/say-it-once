#!/bin/sh
# say-it-once: runs after every session start: a new session, a resume, a /clear, and every compaction, Claude Code's
# own included. A plain hook, because Claude Code's built-in security mod passes this event over user mods.
#
# 1. The always-load list: ~/.claude/always-load.md and <project>/.claude/always-load.md, printed so Claude Code hands
#    them to Claude. After a compaction this puts them back, so an agreed rule is never lost.
# 2. The safety net, after a compaction: points Claude at a handoff written since the last compaction and since this
#    run started, unless the mod gave this compaction its own note in the last minute (it marks run/<session>.noted).

input=$(cat)
field() { printf '%s' "$input" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p" | head -1; }
session=$(field session_id)
source=$(field source)
cwd=$(field cwd)
home="$HOME/.claude/say-it-once"
run="$home/run"
cap=1500

# One list: pasted when short, named when long (so it does not crowd the context).
show() {
  [ -s "$1" ] || return 0
  if [ "$(wc -c < "$1")" -le "$cap" ]; then
    printf 'From %s:\n' "$1"
    cat "$1"
    echo
  else
    printf '%s is long (%s characters, over %s): read it in full, and tell the user once that it is no longer handed over whole and could be trimmed.\n' "$1" "$(wc -c < "$1" | tr -d ' ')" "$cap"
  fi
}

lists=$(show "$HOME/.claude/always-load.md"; [ -n "$cwd" ] && [ "$cwd" != "$HOME" ] && show "$cwd/.claude/always-load.md")
if [ -n "$lists" ]; then
  echo "# Always-load list (say-it-once)"
  echo "The user asked for this list to hold at all times. After a compaction, read again each file it names before anything else."
  echo
  echo "$lists"
  echo
fi
[ -n "$cwd" ] && echo "Add a line to $cwd/.claude/always-load.md only when the user asks for a rule to be kept always (\"keep this always\", \"add it to always-load\"); never on your own. Keep the file under $cap characters, so it is handed over whole; point to longer rules in other files."

if [ "$source" = compact ] && [ -n "$session" ]; then
  handoff="$home/$session.md"
  if [ -s "$handoff" ] && [ "$(wc -c < "$handoff")" -gt 200 ] \
    && { [ ! -e "$run/$session.compacted" ] || [ "$handoff" -nt "$run/$session.compacted" ]; } \
    && { [ ! -e "$run/$session.started" ] || [ "$handoff" -nt "$run/$session.started" ]; } \
    && [ -z "$(find "$run/$session.noted" -mmin -1 2>/dev/null)" ]; then
    echo "[say-it-once] The context was just compacted. Your resume handoff is at $handoff. Read it in full before doing anything else."
  fi
  mkdir -p "$run" && : > "$run/$session.compacted"
fi
exit 0
