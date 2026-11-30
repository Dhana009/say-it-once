---
status: accepted
date: 2026-11-30
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# Every session is named for its place in the tree

## Context and Problem Statement

With several sessions open from one root, which is which, and where does a report go?

## Decision Drivers

* The maintainer: "Renaming is one of the most important ways so that it is easy to identify… the rename with that name only it
  will identify."

## Considered Options

* Leave sessions unnamed
* Name each one `<root> › <n> <topic>`

## Decision Outcome

Chosen option: "Name each one", because the person sees the tree in every title, the resume list and the terminal.
Claude Code supports it: `claude -n` for a new session, `sessionTitle` while one runs. The report itself finds its root
by the id saved when the side session opened, so two roots with the same name never mix.

### Consequences

* Good, because every session is identifiable at a glance.
* Bad, because a root with no title has to be asked for one first.

### Confirmation

A test opens two side sessions and checks their names; a real run shows them in Terminal's title.
