# Agent guide: say-it-once

Read this before you change anything in this repo. `CLAUDE.md` imports this file.

## What the repo ships

One Claude Code plugin (a mod): `.claude-plugin/plugin.json` and `hooks/` (`hooks.json`, `register.ts`). The design is
`docs/design.md`; each agreed decision is in `docs/decisions/`; every source is saved in `docs/sources/`. It started as
a copy of [KHAEntertainment/handoff](https://github.com/KHAEntertainment/handoff) (MIT): keep `LICENSE` and `CREDITS.md`
true when you take anything else from anyone.

## Commands

```
claude plugin validate .   # manifest and layout
claude plugin test .       # hooks/register.test.ts
```

Run both before every commit. Each test names the harm it guards against.

## The range (decision 0002)

- Three marks, all settings: `noticePercent` (50), `pickUntilPercent` (65), `hardPercent` (70). Never type a number
  for them in code.
- From the notice mark the agent picks its own safe point; one short notice per 5% step, never one per tool call.
- At the hard mark the agent is asked to write the handoff now, once.
- **The safety net.** Claude Code can compact by itself without telling the mod. The `classic.SessionStart` hook
  (source `compact`) points at a handoff on disk, unless the mod already gave that compaction its own note. Keep it.

## Claude Code hook: invariants

These rules come from the original design and from the review of the `command.run` change in 0.1.2. Keep them unless the user says otherwise.

- **Catch a typed `/compact` on `command.run`, not `session.compact` alone.** Since Claude Code 2.1.301, the built-in `cc-plugin-sec-default` passes `session.compact` over user plugins in interactive sessions. A `command.run` hook still runs.
- **Never claim the user typed it unless the origin is `composer`.** A `session.compact` event with trigger `manual` can fire for a `/compact` nobody typed. Without a `composer` origin, the request says the mod cannot tell who sent it.
- **Keep the 15-minute stray rule as it is.** A bare `/compact` within 15 minutes of a compaction, with no handoff on disk and the context nearly empty, is ignored. `/compact now` and `/compact <instructions>` are never ignored. Do not widen the rule.
- **`/compact now` still points at a handoff already on disk.** It does not wait for a new one.
- **Own-run identity.** The mod's own fallback runs `$.command.run({command:'compact', args})` with an `OWN_COMPACT` marker and `isOwnPending=true`. The new handler must let it through and clear `isOwnPending` exactly once. Otherwise the next typed `/compact` is taken for the mod's own.
- **Never call `$.command.run` from inside the command handler.** The handoff request goes out through `$.prompt.submit` after the 500 ms `clock.after`, so the skip reply lands first.
- **Every compaction path sets `phase = 'cooling'` and `lastCompactAt`.** The stray guard and the 75% re-arm depend on both.
- **Ignore subagent events (`e.agentId !== undefined`) and precompute.** Both return early, before anything is latched.
- **A compaction counts as done only when Claude Code reports it.** Use the result of the `session.compact` call when that event reaches this copy. Otherwise match the command output that begins `Compacted`. Do not infer a compaction from the message count, because a short transcript can compact into the same number of rows.

## Testing a hook change

Unit tests mock the host, and the mocks have passed while production skipped the hook. Before you call a hook change done, check it in a real Claude Code session.

- Test the copy you changed. Use `claude --plugin-dir <this checkout>`. Run it from an existing directory: the terminal's working directory must still exist, or `claude` refuses to start.
- Test interactively. `claude -p` is not a substitute: the 2.1.305 checks in 0.1.2 that counted were run in an interactive session.
- Never load two copies at once. A plugin install and a `~/.claude/mods/context-handoff` symlink both hold `/compact`. 
- The `headless`/SDK fallback has no test that reaches it. Say so rather than implying it's covered.

## Versions and changelog

Bump `.claude-plugin/plugin.json` `version` for a release. Add user-facing changes to `CHANGELOG.md` under
`## Unreleased`.

## Things not to do

- Do not commit `.claude-plugin/types/`: Claude Code generates it.
- Do not write a personal path (a home folder, a private repo) into anything here: the repo is public.
