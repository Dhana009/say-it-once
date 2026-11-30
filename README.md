# say-it-once

**Say it once.** A Claude Code plugin that stops Claude forgetting what you agreed when a long chat is compacted.

## What it does

| When | What happens |
|---|---|
| The chat reaches 50% full | Claude is told, and picks a safe moment (not mid-work) to write a handoff |
| 50% to 65% | One short reminder per 5% |
| 65% | The free choice ends: finish the step, then write the handoff |
| 70% | Hard stop: write the handoff now |
| Handoff written | The chat compacts by itself, and Claude is told to read the handoff and carry on |
| Claude Code compacts by itself first | The next start still points Claude at the handoff on disk |

The handoff covers the goal, the state now, what is in play, what was ruled out, the next steps, what must survive, and
**what was agreed with you, in your own words**.

Coming next: a list of files to reload after every compaction, side sessions in a new named terminal (`/side`), and
`/report-back`. See [docs/design.md](docs/design.md).

## Settings

`noticePercent` (50), `pickUntilPercent` (65), `hardPercent` (70), `autoCompact` (on). Change them with `/plugin`.
The percent is of Claude Code's auto-compact window.

## Install

Needs Claude Code 2.1.305 or later (mods). For now, from a clone:

```
claude --plugin-dir /path/to/say-it-once
```

## Credits

Built on [KHAEntertainment/handoff](https://github.com/KHAEntertainment/handoff) by Billy Brenner (MIT), with ideas from
several other plugins and research: see [CREDITS.md](CREDITS.md).
