# Tests

| File | What it tests | Run |
|---|---|---|
| `../hooks/compaction.test.ts`, `../hooks/side-sessions.test.ts` | the mod | `claude plugin test .` |
| `test_mod_check.sh` | the mods check, `hooks/mod-check.sh` | `sh tests/test_mod_check.sh` |
| `test_after_start.sh` | the always-load list and the safety net, `hooks/after-start.sh` | `sh tests/test_after_start.sh` |
| `test_note_title.sh` | saving the session's name, `hooks/note-title.sh` | `sh tests/test_note_title.sh` |
| `test_install.sh` | `install.sh`, in a throwaway Claude Code setup | `sh tests/test_install.sh` |
