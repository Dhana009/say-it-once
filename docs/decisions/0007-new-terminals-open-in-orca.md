---
status: accepted
date: 2026-12-01
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# New terminals open as Orca tabs when the session runs in Orca

## Context and Problem Statement

`/restart` (decision 0006) and `/side` opened Mac Terminal windows. A person who works in Orca lands outside it. Where
should a new terminal open?

## Decision Drivers

* The maintainer: "you opened a new session in the terminal can you open it in the orca where i am working already".
* Orca gives each of its terminals an id (`ORCA_TERMINAL_HANDLE`), and its command line opens a tab in the same
  workspace (`orca terminal create`) and closes one (`orca terminal close`).

## Considered Options

* Always a Terminal or iTerm window
* An Orca tab when the session runs in Orca, else a Terminal or iTerm window

## Decision Outcome

Chosen option: "An Orca tab when in Orca", because the chat stays where the person works. For `/restart` the new tab
waits for this Claude to close, then closes the old terminal (its pane; a split tab keeps its other panes), then
resumes the chat. Under tmux or screen the old terminal is left open, since its id may name another tab. The new tab is
kept open when an Orca worker closes (`--keep-open`). Only on macOS and Linux: the line is POSIX shell. `/side` opens a tab
named for the side session and leaves the root's tab alone. When Orca refuses, a Terminal or iTerm window opens as
before.

### Consequences

* Good, because the restarted chat stays in Orca, in one tab.
* Bad, because it relies on Orca's command line, which may change; a refusal falls back to a Terminal window.

### Confirmation

Tests check the Orca path, the old terminal's close (only for `/restart`, never under tmux), `--keep-open`, Orca's own
launcher, Windows and the fallback. A real run on 2026-12-01: a
session in an Orca tab answered "KIWI", ran `/restart`, its tab closed, and a new Orca tab showed the same chat.
