# Design: say-it-once

**Status: Proposed, for the maintainer's yes** · Owner: the maintainer · Last checked: 2026-11-30

**For:** the maintainer, before anything is built; the builder, while building
**What:** the whole flow on one page: what runs when, code or model, what it reads and writes
**Why:** The maintainer, 2026-11-30: "after compaction, where it has to load whatever we agreed… hand off to one terminal to other…
it can actually rename itself so that we can identify… So, where you don't need to explain again and again."

Built on [KHAEntertainment/handoff](https://github.com/KHAEntertainment/handoff) (MIT), decision 0001. Everyone whose work it uses: [CREDITS.md](../CREDITS.md). Sources: [sources/](sources/).

## The picture

```
A. COMPACTION (same terminal, automatic)

  chat fill  0% ─────── 50% ───────────── 65% ──── 70% ── 75%
             work        │  agent picks a  │ remind  │ hard │ Claude Code
                         │  safe point     │         │ stop │ compacts
                         ▼                 ▼         ▼      (never reached)
  [code]  tells the agent the fill: at 50%, then every 5%
  [model] at a safe point: writes the handoff, ends turn "Handoff written."
  [code]  sees the handoff file → compacts the chat
  [code]  resume message: read the handoff, then the always-load list
  [model] reads them, carries on from "Next steps"

B. SIDE SESSION (new terminal, when the person asks)

  ROOT "compaction-plugin"            /side thresholds
    │  [code] writes the side brief: last 10 exchanges word for word,
    │         path to ROOT's full chat, ROOT's last handoff if any
    │  [code] opens a Mac terminal: claude -n "compaction-plugin › 1 thresholds"
    │  ROOT is not disturbed: no model turn, nothing added to its chat
    ▼
  SIDE "compaction-plugin › 1 thresholds"
    [model] reads the brief, works with the person
    person closes it                      → nothing goes back
    person types /report-back             →
    [model] writes the report: each question, its answer, decisions in the person's words
    [code]  drops it in ROOT's inbox
    ▼
  ROOT, the person's next message there
    [code]  adds the waiting report(s) to that message; moves them to "delivered"
    [model] reads them and goes on
```

## Each step

| # | Step | Runs it | Reads | Writes |
|---|---|---|---|---|
| A1 | Measure the fill after each tool call and each message | code | the session's token count | nothing |
| A2 | Tell the agent the fill (50%, every 5%; 65% reminder; 70% hard stop) | code | the fill, the three numbers (settings) | a note added to the agent's context |
| A3 | Write the handoff at a safe point | model | the chat | `~/.claude/say-it-once/<session>.md` |
| A4 | Compact once the handoff is on disk and the turn ended | code | the handoff file's size and time | the compacted chat |
| A5 | Resume: read the handoff and the always-load list | code, then model | `<project>/.claude/always-load.md`, `~/.claude/always-load.md` | nothing |
| B1 | Open a side session (`/side <topic>`) | code | the chat's messages, the session's name and transcript path | `~/.claude/say-it-once/sessions/<side>.json` (name, parent, point), `~/.claude/say-it-once/briefs/<side>.md` |
| B2 | Open a Mac terminal named for the tree | code | Terminal or iTerm; any other: prints the command | a new session |
| B3 | Report back (`/report-back`, only when the person types it) | model, then code | the side chat | `~/.claude/say-it-once/inbox/<root>/<side>.md` |
| B4 | Deliver at the root's next message | code | its own inbox folder only | moves the report to `inbox/<root>/delivered/` |

**At 10,000 sessions:** every step reads only its own session's files (one handoff, one brief, one inbox folder). No
step lists all sessions. The report finds its root by the parent id saved at B1, not by searching names.

## The handoff (A3)

KHA's six parts, plus one: **7. Agreed with the user**: each decision, in the user's own words, quoted.

## Names (B2)

`<root name> › <n> <topic>`. The root's name is the session title (`/rename`); a session with none is asked for one
the first time it opens a side session. A side session can open its own side sessions: `… › 1 thresholds › 1 numbers`.

## Settings (the plugin's own options)

| Setting | Default | Meaning |
|---|---|---|
| `noticePercent` | 50 | first fill notice; the agent may pick a safe point from here |
| `pickUntilPercent` | 65 | end of the free choice; a firmer reminder |
| `hardPercent` | 70 | stop now and write the handoff |
| `recentExchanges` | 10 | exchanges carried word for word into a side session (one exchange: a person's message and the whole reply) |
| `autoCompact` | true | compact by itself once the handoff is written |

The percent is of the **auto-compact window** (where Claude Code compacts by itself), as KHA measures it, so 70% is
always before Claude Code's own compaction, whatever the model's size.

## Kept, added, removed from KHA

- **Kept:** the fill watch, the handoff request, holding a typed `/compact` until the handoff is written, compact and
  resume, the record of tool work when a compaction comes first, the tests.
- **Added:** the 50/65/70 range, part 7 of the handoff, the always-load list, side sessions, names, report back.
- **Removed:** Traycer and the i-have-adhd reminder (other people's tools), the Codex and OpenCode copies and the npx
  installer (Claude Code only, decision 0001). Install is `/plugin install` from the GitHub repository.

## Files (one file, one job)

| File | Its one job |
|---|---|
| `hooks/register.ts` | connects Claude Code's events to the parts below |
| `hooks/compaction.ts` | part A: watch the fill, ask, compact, resume |
| `hooks/side-sessions.ts` | part B: brief, names, report back, inbox |
| `hooks/terminal.ts` | opens a Mac terminal with a command |
| `hooks/*.test.ts` | one test file per file above |

## Checked before this design (proof)

- Claude Code 2.1.332 allows each step: hooks reference (PreCompact, SessionStart "compact"), mod API (session messages,
  transcript path, compact, processes), `claude -n` and `sessionTitle` for names. Quotes in `sources/claude-code/`.
- CLAUDE.md is already re-read by Claude Code after a compaction (memory docs, "Instructions seem lost after
  /compact"), so the always-load list is for everything else.

## Open, checked while building

1. That the fill KHA measures is against the auto-compact window on a setup that sets `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`.
2. How a mod reads the current session's title, for the root's name.
3. That a report lands with the root's next message when the root is mid-turn.
