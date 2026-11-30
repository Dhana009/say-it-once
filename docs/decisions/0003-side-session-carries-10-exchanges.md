---
status: accepted
date: 2026-11-30
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# A side session starts with the last 10 exchanges word for word and the path to the full chat

## Context and Problem Statement

The person opens a side session to discuss something without disturbing the main chat. What does it get, so nothing is
explained again?

## Decision Drivers

* The maintainer: "I don't need to go and explain it again… It can go and read the entire session… it gets the last message what
  we discussed."
* Agent tools keep a verbatim tail of 6 to 20 messages; Microsoft counts whole exchanges (`../sources/web/`).

## Considered Options

* A summary written by the main chat's agent
* The last 10 exchanges word for word, plus the full chat's path, made by code

## Decision Outcome

Chosen option: "The last 10 exchanges, made by code", because code leaves the main chat untouched (no model turn there)
and words kept as said lose nothing. One exchange is the person's message and the whole reply. The maintainer: "agree".

### Consequences

* Good, because the main chat is never disturbed and the side session can read further back when it needs to.
* Bad, because a very long exchange makes the brief long; the brief is capped in size.

### Confirmation

A test opens a side session from a fixed chat and checks the brief holds exactly its last 10 exchanges and the path.
