# Credits

say-it-once stands on other people's work. Thank you to each of them.

## The code it starts from

| Project | Author | Licence | What we took |
|---|---|---|---|
| [KHAEntertainment/handoff](https://github.com/KHAEntertainment/handoff) | Billy Brenner, KHA Entertainment | MIT | The code base: watching the fill, asking the agent for its own handoff, holding a typed `/compact` until it is written, compacting and resuming, the record of tool work, and the tests. Its licence and copyright stay in [LICENSE](LICENSE). |

## Ideas we took

| Project | Author | Licence | The idea |
|---|---|---|---|
| [kenimo49/compact-ops](https://github.com/kenimo49/compact-ops) | ken imoto | MIT | Warn the agent before the limit, measured by the plugin itself; reload after compaction from the SessionStart `compact` hook |
| [u-ichi/compact-plus](https://github.com/u-ichi/compact-plus) | Yuichi Uemura | MIT | The design compact-ops builds on |
| [392fyc/claude-handoff](https://github.com/392fyc/claude-handoff) | FAN | MIT | Open a new terminal with the handoff as the first message (our `/side`) |
| [REMvisual/claude-handoff](https://github.com/REMvisual/claude-handoff) | REMrepo | MIT | A handoff that records decisions and what the user said (our part 7, "Agreed with the user") |
| [ahmedsanad33-stack/self-handoff](https://github.com/ahmedsanad33-stack/self-handoff) | ahmedsanad33-stack | MIT | Keep the handoff trigger below Claude Code's own compaction point (our 70% hard stop) |
| The maintainer's own earlier idea (unpublished) | the maintainer | — | A side chat opened at a point in the main chat, whose question-and-answer record goes back to it (our side sessions and `/report-back`) |

## Studied, not used

| Project | Author | Licence | Why not |
|---|---|---|---|
| [alexknowshtml/claude-auto-handoff](https://github.com/alexknowshtml/claude-auto-handoff) | Alex Hillman | MIT | Another model writes the brief and the session restarts with `/clear`; we want the agent's own handoff |
| [parcadei/Continuous-Claude-v3](https://github.com/parcadei/Continuous-Claude-v3) | parcadei | MIT | A whole system (Docker, a database, 109 skills); warns only at 90% |
| [sofumel/claude-handoff-revive](https://github.com/sofumel/claude-handoff-revive) | Daiki Yoshino | MIT | Built for usage limits, not compaction |
| [rhuss/cc-handoff](https://github.com/rhuss/cc-handoff) | Roland Huss | Apache-2.0 | A handoff at session end, loaded by hand |
| [EndUser123/snapshot](https://github.com/EndUser123/snapshot) | EndUser123 | MIT | Saves at the last moment, from the transcript |
| [who96/claude-code-context-handoff](https://github.com/who96/claude-code-context-handoff) | luobo | MIT | Saves at the last moment, from the transcript |
| [DuanWeiye/AutoHandoff_Mod](https://github.com/DuanWeiye/AutoHandoff_Mod) | Weiye Duan | MIT | Reminds at a fixed token count, not a range |

Their READMEs, as read on 2026-11-30, are saved in [docs/sources/plugins/](docs/sources/plugins/).

## Research

| Work | Author | What it backs |
|---|---|---|
| [Context Rot: How Increasing Input Tokens Impacts LLM Performance](https://research.trychroma.com/context-rot) (Chroma, 2025) | Kelly Hong, Anton Troynikov, Jeff Huber | Compact well before the chat is full |
| [Context Window Management: 50 Sessions of Data](https://blakecrosley.com/en/blog/context-window-management) (2026) | Blake Crosley | The 50–65% range |
| [Context Engineering - Short-Term Memory Management with Sessions](https://developers.openai.com/cookbook/examples/agents_sdk/session_memory) | OpenAI | Keep the last exchanges word for word |
| [Compaction](https://learn.microsoft.com/en-us/agent-framework/agents/conversations/compaction) | Microsoft | Count whole exchanges, not single messages |
| [Claude Code documentation](https://code.claude.com/docs) | Anthropic | Every Claude Code behaviour the plugin relies on |

Quotes from each are in [docs/sources/](docs/sources/).

## plugboard and claude-mods

`hooks/hub.ts` (the hub-client region), `types/mods-hub.d.ts` and `tests/hub.ts` are copied from
[plugboard](https://github.com/Dhana009/plugboard), built on [claude-mods](https://github.com/Plagemes/claude-mods) by
Plagemes (MIT).
