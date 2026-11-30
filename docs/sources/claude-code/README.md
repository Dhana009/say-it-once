# Claude Code facts this plugin relies on

Checked 2026-11-30 on Claude Code 2.1.332. Quoted word for word from Anthropic's documentation.

| Fact | Quote | Source |
|---|---|---|
| A plugin can stop a compaction | "Exit with code 2 to block compaction." | [Hooks reference, PreCompact](https://code.claude.com/docs/en/hooks#precompact) |
| A plugin can steer the summary | "When a PreCompact hook exits 0 and doesn't block, Claude Code uses its stdout as instructions for the compaction summary." | same |
| A hook runs right after compaction | SessionStart `source`: "`compact` \| Auto or manual compaction" | [Hooks reference, SessionStart](https://code.claude.com/docs/en/hooks#sessionstart) |
| A session can be named when it starts | `sessionTitle`: "Sets the session title, with the same effect as `/rename`." | same |
| A new session can be named from the command line | "-n, --name <name>  Set a display name for this session (shown in the prompt box, /resume picker, and terminal title)." | `claude --help`, 2.1.332 |
| A running session can be renamed | `hookSpecificOutput.sessionTitle` is accepted from UserPromptSubmit and SessionStart hooks | Claude Code 2.1.332 plugin API types (`claude-code.d.ts`, shipped with Claude Code) |
| CLAUDE.md comes back by itself | "Project-root CLAUDE.md survives compaction: after `/compact`, Claude re-reads it from disk and re-injects it into the session." | [Memory, troubleshooting](https://code.claude.com/docs/en/memory) |
| What "full" is measured against | "The auto-compact window is how full the context window can get before Claude Code compacts the conversation." | [Model configuration](https://code.claude.com/docs/en/model-config#set-the-auto-compact-window) |
