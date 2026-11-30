---
status: accepted
date: 2026-11-30
decision-makers: the maintainer
consulted: Claude (Opus 5.5)
---

# The agent picks its own moment to compact between 50% and 65%; 70% is a hard stop

## Context and Problem Statement

KHA asks for a handoff at 80%. Compacting in the middle of hard work loses the most; compacting at a quiet moment loses
the least. When should the agent hand off?

## Decision Drivers

* The maintainer: "from 50 to 65 percent… You can pick a safe point where you can compact yourself, write a handoff, and it can
  automatically do that compact… 70% consider, okay. It is a hard limit."
* The maintainer: "the agent has to know" the fill.
* One developer's 50 sessions: quality falls near 60% full; no official number (`../sources/web/`).

## Considered Options

* One threshold at 80% (KHA)
* A range: notice at 50%, free choice to 65%, hard stop at 70%
* The same range, but also capped in tokens (100k / 130k / 140k, or 250k / 325k / 350k), whichever comes first

## Decision Outcome

Chosen option: "A range", because the agent can pick a safe point and the hard stop stays before Claude Code's own
compaction. The maintainer: "agree" (2026-11-30). The percent is of the auto-compact window. The three numbers are settings.

A token cap was considered, because the research saw quality fall near 120,000 tokens on older, smaller windows,
and 50% of a 1 million window is about 500,000 tokens. It was rejected: no study measures today's 1 million models, and
the maintainer judged them sound to 50%: "we are using today's opus models. Okay, 50% is something a reasonable margin…
after 50%, only the thing 50 to 70% only things will start degrading… let's keep it 50 to 70 percent, okay? Let the
model decide."

### Consequences

* Good, because compaction lands at a safe point, not mid-edit.
* Bad, because a notice every 5% adds a line to the agent's context each time.
* Bad, because on a 1 million window the first notice comes near 500,000 tokens; if those models slip earlier, the
  three percents are settings and can be lowered.

### Confirmation

A test drives the fill through 49, 50, 55, 65, 70% and checks each note; a real session compacts between 50% and 70%.
