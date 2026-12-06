# Changelog

## Unreleased

- `/side` no longer stops to ask for a `/rename`: a session with no name is named from the first words of its first
  message, and that becomes its title. A `/rename` made just before `/side` is seen at once, with no restart. 0.6.1.
- `/handoff [focus]`: talks the draft through with you, then writes a dated handoff for a fresh session and shows the
  line to paste (decision 0010). What a handoff holds now lives in the plugin's own skill `skills/write-handoff/SKILL.md`,
  used before compaction too: decisions tagged, state with how it was checked, what to watch out for, a read-back.
  The always-load list is added to only when you ask. 0.6.0.
- Plugs into plugboard's hub (decision 0009): hello with the version, so the settings show on `/hub`; a failed
  compaction, a report sent or not written and a stuck `/restart` also reach the hub. The README names Claude Code's own
  `/autocompact`, `/btw`, `/fork`, `/rename` and `/resume`. 0.5.0.
- `permissionMode` setting: sessions `/restart` and `/side` open start in auto mode by default, or the mode the person
  picks, such as `bypassPermissions` (decision 0008).
- In Orca, `/restart` and `/side` open an Orca tab in the same workspace; `/restart`'s tab closes the old one before
  resuming (decision 0007). Outside Orca, or when Orca refuses, a Terminal or iTerm window opens as before.
- `/restart`: closes this session and resumes the same chat in a new Terminal or iTerm window, once this one has
  closed (decision 0006). New windows (`/restart`, `/side`) also carry Code Mode, agent teams, the auto-compact
  override and the effort level (`CLAUDE_CODE_EFFORT_LEVEL`). A second `/restart` while one waits opens no second window.
- say-it-once 0.1.0, built on KHAEntertainment/handoff 0.2.1 (see CREDITS.md).
- The handoff is offered from 50% full: the agent picks a safe point until 65%, and 70% is a hard stop. The three
  marks are settings (`noticePercent`, `pickUntilPercent`, `hardPercent`), replacing `thresholdPercent`.
- The handoff has a seventh part, "Agreed with the user": each decision, in the user's own words.
- After a compaction Claude Code started by itself, the next session start points at the handoff on disk.
- Files move to `~/.claude/say-it-once/`.
- The always-load list: `~/.claude/always-load.md` and `<project>/.claude/always-load.md` are handed to Claude at every
  start and after every compaction (plain hook `after-start.sh`: Claude Code's security mod passes SessionStart,
  UserPromptSubmit and `prompt.compose` over user mods, so those jobs are plain hooks).
- `/side` carries `CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_PLUGIN_DIRS` into the new window, so the side session runs logged
  in and with say-it-once.
- The safety net points only at a handoff written since the last compaction.
- The mods check: when the plugin is installed but its mod did not load, Claude tells the person once, with the fix.
- `/side <topic>`: a side session in a new Terminal or iTerm window, named `<root> › <n> <topic>`, that starts with the
  last 10 exchanges (`recentExchanges`) and the path to the whole chat; the session it came from is untouched.
- `/report-back`, only when typed: the side session's agent writes its questions, answers and the user's decisions (in
  their words) into the root's inbox; the root reads it with the next message there, once.
- `install.sh`: checks Claude Code is 2.1.305 or later (offers `claude update`), then installs and enables the plugin.
- Removed: the Codex and OpenCode ports, the npm installer, Traycer support and the i-have-adhd reminder.

## History from KHAEntertainment/handoff

### 0.2.1

- Release: a pushed `v*` tag now tests the package and stages it on npm through trusted publishing (`.github/workflows/release.yml`, no npm token); it goes public only after a maintainer approves it with 2FA. Pre-releases, and versions below the current `latest`, are staged under `next`. Pull requests run the installer and Codex tests.
- Codex: the threshold check now counts the reasoning from before the newest instruction (a prompt, or a message sent while a task runs) since the last compaction, at 4 bytes of encrypted content a token. Codex 0.163 counts that reasoning toward `model_auto_compact_token_limit`, but the API no longer bills it, so the billed tokens alone ran 4–22% under Codex's figure and the handoff was never asked for: session `01a16a09` auto-compacted at 477,489 billed tokens (82% of 580,000) while Codex counted 583,096. Replayed on that session, the request now comes about 10 minutes before the compaction. The estimate runs high, so the request can come early but not late. The rollout is now read from its newest `compacted` record rather than its last 3 MB.

### 0.2.0

- Installer: `npx @khaentertainment/handoff` (new npm package, version 0.2.0) detects Claude Code, Codex and OpenCode and installs the handoff for all or some of them (`install`, `status`, `uninstall`; `--harness`, `--all`, `-y`). It stages this version's files in `~/.handoff/marketplace`, a local marketplace for Claude Code and Codex, and copies the OpenCode plugin to `~/.config/opencode/plugins/handoff.js`. A `handoff@kha-marketplace` install is kept by default (`--switch-claude` replaces it): never both. Earlier manual Codex and OpenCode installs are replaced after a confirm, with backups in `~/.handoff/backups/`. `status` reads Codex hook approval through `codex app-server`.
- Installer safety: config files (`hooks.json`, the install record `~/.handoff/state.json`) are written to a temp file and renamed into place, and a linked `hooks.json` is backed up by content and rewritten where it points. OpenCode's `handoff.js` is replaced or removed only when it matches what the installer wrote (`--force` backs up and takes over any other). The old Codex hooks folder is renamed aside and deleted only after the install commits, so a failed removal can never leave it half deleted. A failed cleanup of the old copy (`handoff@kha-marketplace` in every scope, or the manual Codex/OpenCode files) rolls the new install back. A marketplace named `handoff` from another source is refused and never removed.
- Codex: `codex/` is now a Codex plugin (`.codex-plugin/plugin.json` and a `hooks.json` with the five hooks), installable through `codex plugin add`. Approve the hooks in `/hooks` after installing.
- Codex: `context_handoff.py` runs on Python 3.9 (macOS `/usr/bin/python3`). It imported `tomllib` (3.11 or later) at the top, so every mode crashed there; the import is now lazy and the compact limit falls back to reading `model_auto_compact_token_limit` with a regex (top-level key only, underscores in the number allowed).
- Codex: hold a manual `/compact` once when no handoff is on disk, using the `PreCompact` hook (Codex 0.163 or later). The next prompt asks the agent for the handoff and to hand back; a second `/compact` goes through. Automatic compactions are never held, because stopping one aborts the agent's turn. The threshold check now finds the session's rollout under `$CODEX_HOME/sessions` (default `~/.codex`) when Codex sends no `transcript_path`, and reads the compact limit from `$CODEX_HOME/config.toml`. Adds `codex/test_context_handoff.py`.

### 0.1.2

- Claude Code: a typed `/compact` is held for a handoff again. Since Claude Code 2.1.301 the built-in `cc-plugin-sec-default` hands `session.compact` past user plugins in interactive sessions, so a bare `/compact` compacted at once with no handoff. The mod now holds the command on `command.run`, which it still receives. A command from the person's prompt (`composer`) is reported to the agent as the user's; from anywhere else (SDK, headless Traycer agents) the request still says the mod cannot tell who sent it. `/compact now` still compacts at once and, as before, points at a handoff already on disk; the 15-minute stray-`/compact` rule is unchanged. After a typed compaction, the pointer or tool-work note now rides on the command's output, once Claude Code reports `Compacted`. A manual compaction that reaches `session.compact` with no known source no longer says the user asked for it, even with instructions. A compaction Claude Code starts by itself still gets no note while `session.compact` is passed over. The `session.compact` handler stays for builds and modes where it still fires, guarded so one compaction is never decided twice.

### 0.1.1

- OpenCode: approve the plugin's own handoff permission asks (`external_directory`, `edit`, `read`) from the `permission.asked` event. Only for a tracked, non-child session and only when the ask names that session's exact handoff file (or its folder). Relative paths (the `edit` ask names its target relative to the session directory) are resolved against that session's own directory and approved only if they land on the handoff file; unresolved paths are never approved. Fixes resumed agents stalling on an unanswered ask under hosts that override user permission config. The `permission.ask` plugin hook is not called by OpenCode 1.18.

### 0.1.0

First public release. Claude Code plugin (repo root), plus experimental Codex and OpenCode ports under `codex/` and `opencode/`.
