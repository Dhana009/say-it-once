---
status: accepted
date: 2026-11-30
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# A side session reports back to its root only when the person asks

## Context and Problem Statement

When a side session is done, should its result go back to the session it came from?

## Decision Drivers

* The maintainer: "It's not automatic. If the user wants to report back, he can report back, or else they can just close it."

## Considered Options

* Report back automatically when the side session ends
* Report back only on a command the person types

## Decision Outcome

Chosen option: "Only on a command", per the maintainer. The report lists each question, its answer, and the decisions in the
person's own words, like the question rows of a study app's doubt chat (CREDITS.md). The root reads it with the person's next
message there.

### Consequences

* Good, because nothing reaches the root that the person did not choose to send.
* Bad, because a forgotten report is lost when the session closes.

### Confirmation

A test: a closed side session leaves the root's inbox empty; `/report-back` puts one report there; the root's next
message carries it.
