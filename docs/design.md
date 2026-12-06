# Design: say-it-once

**Status: Accepted 2026-11-30** · Owner: the maintainer · Last checked: 2026-11-30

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
  [code]  resume message: read the handoff; a plain hook hands back the
          always-load list after every compaction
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

## What runs where (found in the real-session test, 2026-12-01)

Claude Code's built-in security mod (`cc-plugin-sec-default`) runs first and passes three events over user mods:
SessionStart, UserPromptSubmit and `prompt.compose`. The unit tests could not see this; the first real session did. So
those jobs are plain hooks, which run as ordinary commands, and read the marks the mod writes in `run/`:

| Job | Runs as |
|---|---|
| The always-load list, at every start and after every compaction | plain SessionStart hook `after-start.sh` |
| The safety net after Claude Code's own compaction | the same hook, reading `run/<session>.started`, `.noted`, `.compacted` |
| The session's name, for `/side` | plain UserPromptSubmit hook `note-title.sh`, writing `run/<session>.title` |
| The mods check | plain UserPromptSubmit hook `mod-check.sh`, reading `run/<session>.alive` and `run/cleared` |
| The range, the handoff, compact and resume, `/side`, `/report-back`, the inbox | the mod (these events reach it) |

A compaction the mod did not see, or a `/clear`, shows up as the chat suddenly emptying: the mod starts the range again.

## Each step

| # | Step | Runs it | Reads | Writes |
|---|---|---|---|---|
| A1 | Measure the fill after each tool call and each message | code | the session's token count | nothing |
| A2 | Tell the agent the fill (50%, every 5%; 65% reminder; 70% hard stop) | code | the fill, the three numbers (settings) | a note added to the agent's context |
| A3 | Write the handoff at a safe point | model | the chat | `~/.claude/say-it-once/<session>.md` |
| A4 | Compact once the handoff is on disk and the turn ended | code | the handoff file's size and time | the compacted chat |
| A5 | Hand Claude the always-load list at every start and after every compaction (plain hook `after-start.sh`); after a compaction the agent reads the files it names again | code, then model | `<project>/.claude/always-load.md`, `~/.claude/always-load.md` (a list over 1,500 characters is named, not pasted) | nothing |
| A6 | Safety net: Claude Code compacted by itself → `after-start.sh` points at a handoff written since the last compaction and since this run started, unless the mod just gave its own note | code | the handoff's time, `run/<session>.started`, `.noted`, `.compacted` | `run/<session>.compacted` |
| B1 | Open a side session (`/side <topic>`) | code | the chat's messages, the session's name and transcript path, its last handoff | `~/.claude/say-it-once/briefs/<first 8 of root id>-<n>.md`; the root's record `sessions/<root>.json` (name, count); the side session writes its own record at start (name, parent) |
| B2 | Open a Mac terminal named for the tree | code | Terminal or iTerm; any other: prints the command | a new session |
| B3 | Report back (`/report-back`, only when the person types it) | model, then code | the side chat | `~/.claude/say-it-once/inbox/<root>/<side>.md` |
| B4 | Deliver at the root's next message | code | its own inbox folder only | adds the report's name to `inbox/<root>/delivered.json`, so it is read once |

**At 10,000 sessions:** every step reads only its own session's files (one handoff, one brief, one inbox folder). No
step lists all sessions. The report finds its root by the parent id saved at B1, not by searching names.

## The handoff (A3)

KHA's six parts, plus one: **7. Agreed with the user**: each decision, in the user's own words, quoted.

## Names (B2)

`<root name> › <n> <topic>`. The root's name is the session title (`/rename`), read from the transcript at `/side`, so a
rename just made counts with no restart. A session with none is named by default from the first words of its first
message (else its folder), told so once, and that name becomes its Claude Code title at the next message (the user, 2026-12-06:
"by default, if there is no rename… you rename it and you give it a name by default"). A side session can open its own side sessions: `… › 1 thresholds › 1 numbers`.

## Settings (the plugin's own options)

| Setting | Default | Meaning |
|---|---|---|
| `noticePercent` | 50 | first fill notice; the agent may pick a safe point from here |
| `pickUntilPercent` | 65 | end of the free choice; a firmer reminder |
| `hardPercent` | 70 | stop now and write the handoff |
| `recentExchanges` | 10 | exchanges carried word for word into a side session (one exchange: a person's message and the whole reply) |
| `autoCompact` | true | compact by itself once the handoff is written |

The percent is of the limit Claude Code compacts against: the model's context limit, or a smaller compaction window when
one is set, as KHA measures it. With Claude Code's defaults, 70% comes before its own compaction.

## Kept, added, removed from KHA

- **Kept:** the fill watch, the handoff request, holding a typed `/compact` until the handoff is written, compact and
  resume, the record of tool work when a compaction comes first, the tests.
- **Added:** the 50/65/70 range, part 7 of the handoff, the always-load list, side sessions, names, report back.
- **Removed:** Traycer and the i-have-adhd reminder (other people's tools), the Codex and OpenCode copies and the npx
  installer (Claude Code only, decision 0001). Install is `install.sh` from a clone, which checks the Claude Code
  version and installs and enables the plugin; `/plugin install` from GitHub once the repository is public.

## Files (one file, one job)

| File | Its one job |
|---|---|
| `hooks/register.ts` | connects Claude Code's events to the parts below (a mod hooks an event once, so shared events are hooked here) |
| `hooks/compaction.ts` | part A: watch the fill, ask, compact, resume, the safety net |
| `hooks/paths.ts` | where the files live |
| `hooks/marks.ts` | the marks the plain hooks read (`run/`) |
| `hooks/after-start.sh` | plain hook: the always-load list and the safety net |
| `hooks/note-title.sh` | plain hook: saves the session's name |
| `hooks/side-sessions.ts` | part B: brief, names, report back, inbox |
| `hooks/restart.ts` | `/restart`: resume this chat in a new window once this one closes (decision 0006) |
| `hooks/handoff.ts` | `/handoff`: ask for a handoff by the skill, then give its path and the line to paste (decision 0010) |
| `skills/write-handoff/SKILL.md` | what a handoff holds and how it is talked through: the one home of the format |
| `hooks/hub.ts` | the link to plugboard's hub: hello, and notices to it (decision 0009) |
| `hooks/terminal.ts` | opens a new terminal with a command (an Orca tab in Orca, else Terminal or iTerm), carrying how this Claude is set up |
| `hooks/mod-check.sh` | the mods check: tells the person when the mod did not load |
| `install.sh`, `.claude-plugin/marketplace.json` | install from a clone: version check, install, enable |
| `hooks/*.test.ts`, `tests/` | the tests: `compaction.test.ts`, `side-sessions.test.ts`, `restart.test.ts`, the two shell scripts' tests |

## Checked before this design (proof)

- Claude Code 2.1.332 allows each step: hooks reference (PreCompact, SessionStart "compact"), mod API (session messages,
  transcript path, compact, processes), `claude -n` and `sessionTitle` for names. Quotes in `sources/claude-code/`.
- CLAUDE.md is already re-read by Claude Code after a compaction (memory docs, "Instructions seem lost after
  /compact"), so the always-load list is for everything else.

## Open, checked while building

1. That the fill KHA measures is against the auto-compact window on a setup that sets `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`.
2. How a mod reads the current session's title, for the root's name.
3. That a report lands with the root's next message when the root is mid-turn.
