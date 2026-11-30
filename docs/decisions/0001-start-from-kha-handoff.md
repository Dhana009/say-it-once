---
status: accepted
date: 2026-11-30
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# Start from KHAEntertainment/handoff, for Claude Code on a Mac

## Context and Problem Statement

After a compaction the agent loses what was agreed, and the person explains it again. We need a public plugin that
hands off before compaction and between sessions. Do we build one, or start from one that exists?

## Decision Drivers

* The maintainer, 2026-11-30: "If people have already built it, right? Then why do we have to build it?"
* It must be public: "Anybody. Public, it will be public."

## Considered Options

* Build from nothing
* Start from KHAEntertainment/handoff
* Start from alexknowshtml/claude-auto-handoff
* Use compact-ops as it is

## Decision Outcome

Chosen option: "Start from KHAEntertainment/handoff", because it already makes the agent write its own handoff before
compaction, compacts, and resumes, which is the hardest part; it is MIT and has tests. The maintainer: "let's take the plugin what
is already available and let's start rewriting it and adapting towards our use cases". Claude Code only, Mac first
(The maintainer: "By default, let's keep Claude Code… Yeah, let's pick MacBook only"); the same terminal by default, a new
terminal when the person asks ("by default it will be the same terminal or else it can be if the user wants in a new
terminal").

### Consequences

* Good, because the compaction flow and its tests come working.
* Bad, because it uses Claude Code's mod API (2.1.305 or later), which can change.

### Confirmation

A real compaction in a test session: the handoff is written, the chat compacts, the agent resumes from it.

## Pros and Cons of the Options

### Start from alexknowshtml/claude-auto-handoff

* Good, because it is the most used (130 stars).
* Bad, because another model writes the brief, not the agent itself, and it restarts with /clear.

### Use compact-ops as it is

* Good, because it reloads a state file after compaction.
* Bad, because it only warns; it has no new terminal, names or agreed list.

## More Information

The plugins compared are saved in `../sources/plugins/`; credits in `../../CREDITS.md`. Original: https://github.com/KHAEntertainment/handoff.
