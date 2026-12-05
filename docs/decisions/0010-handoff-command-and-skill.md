---
status: accepted
date: 2026-12-06
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# /handoff writes a handoff for a fresh session, after talking it through; one skill holds the format

## Context and Problem Statement

A chat grows so long that the person wants a fresh session, without explaining everything again. How does
say-it-once write a handoff good enough to replace the whole chat, and where does its format live?

## Decision Drivers

* The maintainer: "you had one cloud session… you want to open a new cloud session and continue because it became so
  large… but you don't want to re-explain everything… This is not just a simple handoff."
* "just make it that you write the handoff document… keep it ID… the user opens a new cloud session and he can point
  at… don't unnecessarily complicate it."
* "don't rely on any skill or anything, just make it part of this plugin."
* "before it is writing… it can talk to me… It can confirm and then it can write"; "The discussion is very important."

## Considered Options

* `/handoff` writes, then opens a new session (an Orca tab)
* `/handoff` talks the draft through, writes a dated file, and shows the line to paste into a new session

## Decision Outcome

Chosen option: "talks it through, writes a dated file", because it works in any terminal, opens nothing, and the
person checks the content before it is saved. The format lives in one place, the plugin's own skill
`skills/write-handoff/SKILL.md`; the handoff before compaction follows the same skill (written at once, with no talk,
as the person may be away). The skill's parts come from a small research: I-PASS shift handoffs with a read-back
(errors down 23%, NEJM 2014), Anthropic's long-running agents (state, half-done work, nothing called done without a
check), and the handoff plugins in `docs/sources/plugins/` (decisions taken and rejected, the person's exact words).

The always-load list's start message now says to add a line only when the person asks; a test session had added a rule
from one casual message.

### Consequences

* Good, because a fresh session starts from a handoff the person agreed, and reads it back before acting.
* Bad, because `/handoff` takes a turn or two of talk before the file exists.

### Confirmation

Tests for the file name, the request, the focus, the talk-first wording, the wait and the saved message, each failing
when its guard is removed. Real runs on 2026-12-06: a session showed its whole draft with five numbered questions,
waited, then wrote the file after "okay", and the plugin showed the path and the line to paste.
