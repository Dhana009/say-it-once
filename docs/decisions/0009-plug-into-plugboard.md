---
status: accepted
date: 2026-12-02
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# Plug into plugboard's hub, and point to what Claude Code already ships

## Context and Problem Statement

plugboard (https://github.com/Dhana009/plugboard) gives every Claude Code feature one shared panel: its settings as
one-press switches, its problems as cards, notices that reach the person away from the terminal. Should say-it-once
plug in, and what should it leave to Claude Code's own commands?

## Decision Drivers

* The maintainer asked to connect to plugboard, following its PLUG_IN.md.
* The maintainer: "See if any of the features we get by default… If it is better than what we have, then we will adapt
  to it… we can say it is available."
* say-it-once must keep working when plugboard is not installed.

## Considered Options

* Stay alone
* Plug in: hello with the version, the transcript lines that matter also sent to the hub

## Decision Outcome

Chosen option: "Plug in", because the settings appear on the panel with no code of ours, and a failed compaction, a
report sent or not written, and a stuck restart reach the person on the panel and their channels. The transcript lines
stay; without the hub nothing more shows (no toast, so nothing twice).

Claude Code's own commands, checked on 2.1.333's command list: `/autocompact` sets when Claude Code compacts (it writes
no handoff, so the handoff stays ours); `/btw` asks a quick side question and `/fork` copies the whole chat into a
background session (`/side` stays for a named window that can report back); `/rename` and `/resume` are used as
they are. The README names them.

### Consequences

* Good, because the person sees and changes say-it-once's settings on plugboard's panel.
* Bad, because the hub client is a copy of plugboard's file, to be copied again when plugboard changes it.
* Neutral: the client is kept in `hooks/hub.ts` and imported, as say-it-once's other parts are, not pasted into the
  hooks file as PLUG_IN.md says; a real session confirms it loads.

### Confirmation

Tests with plugboard's stand-in hub and without it (`tests/hub.test.ts`); each fails when its guard is removed. A real
session shows say-it-once and its settings on `/hub`.
