---
status: accepted
date: 2026-12-01
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# /restart closes the session and resumes the same chat in a new window

## Context and Problem Statement

Restarting a session by hand means exiting, finding the session's id, and typing `claude --resume <id>`. How can one
command do all of it?

## Decision Drivers

* The maintainer: "Restart means where you close this one and open a new terminal, and exactly or resume the session…
  because I have to get the ID all this problem."
* Only one Claude may hold a chat at a time: two writing one transcript would mix it.
* Claude Code has no restart for a session in a terminal (`claude respawn` restarts background sessions only).

## Considered Options

* Tell the person to run `claude -c` (resumes the folder's latest chat, which may be another one)
* `/restart`: open a new window that waits for this Claude to close, then resumes this chat by its id; this session
  closes itself

## Decision Outcome

Chosen option: "/restart", because the plugin already knows the id, opens windows (`/side`) and can run commands. The
new window carries how this Claude is set up (its config folder, plugin folders, Code Mode and the like), because a
Code Mode chat "can be resumed only with Code Mode on".

### Consequences

* Good, because restarting is one command, and the chat comes back whole.
* Bad, because the new session is in a Terminal or iTerm window, not the tab it was in; off a Mac the command is shown
  to run by hand.
* Bad, because only the settings listed in `hooks/terminal.ts` are carried: a chat on another provider or model set
  by environment (`ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK` and the like) resumes on the default one. Keys are
  never carried, since the line is typed into the shell and kept in its history.
* Bad, because the line the window runs is POSIX shell (zsh, bash); in fish it fails after this session has closed,
  and the id shown in the window is the way back.

### Confirmation

Tests check the wait, the id, the carried setup, and that nothing closes when the window did not open. A real run on
2026-12-01: a session answered "PLUM", ran `/restart`, and a new Terminal window showed the same chat about 4 s later.
