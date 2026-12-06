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

## The always-load list

Rules and files that must hold at all times go in `~/.claude/always-load.md` (every project) or
`<project>/.claude/always-load.md`, one per line. say-it-once hands them to Claude at every start and after every
compaction, and after a compaction Claude reads the files they name again. When you agree a standing rule, Claude adds
it to the project's list.

## Side sessions

`/side <topic>` opens a new Orca tab (in Orca) or Terminal (or iTerm) window with a Claude session that already knows this chat: it starts
with the last 10 exchanges word for word and the path to the whole chat, so you never explain again. This session is not
touched. Side sessions are named for their place in the tree, so you can tell them apart everywhere:

```
plugin                      ← this session (its /rename name, or a default from its first message)
plugin › 1 thresholds       ← /side thresholds
plugin › 2 naming           ← /side naming
plugin › 1 thresholds › 1 numbers
```

Where no terminal can open (Windows, or Linux outside Orca), `/side` prints the command to run in a new terminal.

## Reporting back

When a side session is done, you choose: close it, and nothing goes back; or type `/report-back`. Claude then writes a
short report for the session it came from: each question you asked (in your words), how it was answered, and each
decision you made, quoted. That session reads it with your next message there, once.

## Starting fresh with a handoff

When a chat has grown long, type `/handoff` (or `/handoff <what the next session should focus on>`). Claude shows you
the whole draft of what it will hand over, part by part, with numbered questions about what it is unsure of, and
changes it until you say it is right. Only then it writes the file, at
`~/.claude/say-it-once/handoffs/<date-time>-<session name>.md`, and shows you one line to paste into a new session:
that session reads it, tells you in three lines what it understood, and waits for your okay.

What goes in a handoff is in [skills/write-handoff/SKILL.md](skills/write-handoff/SKILL.md); the handoff before a
compaction follows the same skill.

## Restarting

`/restart` closes this session and opens the same chat again: no session id to look up. In Orca it comes back in a new
Orca tab that replaces this one; elsewhere in a new Terminal (or iTerm) window. The new terminal waits until this one
has closed, so only one Claude holds the chat. Where neither can open (Windows, or Linux outside Orca), `/restart`
prints the command to run.

The whole design: [docs/design.md](docs/design.md).

## Settings

`noticePercent` (50), `pickUntilPercent` (65), `hardPercent` (70), `autoCompact` (on), `recentExchanges` (10),
`permissionMode` (auto: the mode a session `/restart` or `/side` opens starts in; `bypassPermissions` skips every
permission prompt). Change them with `/plugin`.
The percent is of the limit Claude Code compacts against (the model's context limit, or a smaller compaction window).

## Install

Needs Claude Code 2.1.305 or later: say-it-once is a mod. In Claude Code:

```
/plugin install say-it-once --marketplace Dhana009/say-it-once
```

Or from a clone of this repository, which also checks your Claude Code version first:

```
sh install.sh
```

It checks your Claude Code version (and offers `claude update` when it is too old), then installs and enables the
plugin. Restart Claude Code to load it.

If the plugin is installed but its mod does not load, say-it-once tells you at your first message, with the fix.

## With plugboard

With [plugboard](https://github.com/Dhana009/plugboard) installed, say-it-once shows on its panel (`/hub`): its
settings as one-press switches, and a failed compaction, a report sent or not written, or a stuck `/restart` as notices
that also reach your channels. Without plugboard it works the same, with no extra messages.

## Already in Claude Code

Use these as they are; say-it-once does not repeat them:

| Command | What it does | Next to say-it-once |
|---|---|---|
| `/autocompact` | sets how full the chat gets before Claude Code compacts | say-it-once hands off before that; keep `hardPercent` below it |
| `/btw` | a quick side question, without interrupting | for a question; `/side` for a named window that reports back |
| `/fork` | copies the whole chat into a new background session | for a full copy; `/side` carries the last exchanges and can report back |
| `/rename`, `/resume` | name a session; open an old one | `/side` names come from `/rename`; `/restart` resumes for you |

## Credits

Built on [KHAEntertainment/handoff](https://github.com/KHAEntertainment/handoff) by Billy Brenner (MIT), with ideas from
several other plugins and research: see [CREDITS.md](CREDITS.md).
