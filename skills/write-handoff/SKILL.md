---
name: write-handoff
description: How to write a say-it-once handoff, so a fresh session can carry on this chat as if it were this one, with no re-explaining. Use when the person types /handoff, asks for a handoff, wants to continue in a new session because this chat grew too long, or when say-it-once asks for a handoff before compaction.
---

# Writing the handoff

The handoff replaces this whole chat for a reader who saw none of it: a new session the person starts, or this session
after compaction. Everything that reader needs to continue without asking the person again goes in; nothing they can
read for themselves is copied.

## Where it goes

- If say-it-once gave you a path, write exactly there.
- Otherwise: `~/.claude/say-it-once/handoffs/<YYYY-MM-DD-HHMM>-<session name, lowercase, dashes>.md`. Create the folder
  if it is missing. Never overwrite an older handoff.

## Talk it through with the person first

When the person asked for the handoff (`/handoff`, or in words), the discussion comes before the file, and it matters
most: a few minutes here save the next session from guessing and the person from explaining again. Never skip it.

1. In the chat, show the whole draft as plain lines, part by part (the parts below): the goal, every decision with its
   tag, the person's rules, the state of each piece, what was ruled out, what is in play, what to watch out for, the
   next step, what waits on them. No file yet.
2. Under it, list what you are unsure of as numbered questions: each [inferred] or [my call] item ("Did you decide X, or
   did I?"), anything that may be missing ("Was there a decision about Y?"), anything that may be stale.
3. Ask: "What is wrong, missing or to drop?" Then wait for their answer.
4. Change the draft by what they said, show what changed, and ask again. Repeat until they say it is right.
5. Only then write the file.

When say-it-once asks for the handoff before compaction, write it straight away: the person may be away.

## What it holds, in this order

Start with these lines, filled in:

    # Handoff: <one line on the work>
    Written <date and time> from session "<name>" (<id>), in <folder>, branch <branch>.
    The whole earlier chat: <transcript path>. Read it only where this handoff is not enough.
    A new session: read this in full and the files under "Read first", then tell the person in three lines what you
    understood, and wait for their okay before you act.

Then these parts. Leave a part out only when it has nothing; never pad.

1. **Goal**: the end state, who asked for it and why, in the person's words. Any reply still owed to anyone.
2. **Read first**: the files, documents, commits or pages that hold the truth, each with what matters in it (a section,
   a line range). Point; do not copy.
3. **Agreed with the person**: every decision made in this chat, and every option turned down, each with what it
   settled. Quote the person's own words. Tag each one: [person] they decided it, [inferred] you read it from what
   they said, [my call] you chose it and they did not object.
4. **The person's rules**: how they want to be talked to, what not to do, steps only they may take, anything they had
   to say twice. Quote them; never retell.
5. **State of each piece**: done (and how it was checked: the test, the count, the real run), half-done (what is left
   inside it), not started. Never call something done that was not checked.
6. **Tried and ruled out**: each approach that failed or was dropped, and why, so it is not tried again.
7. **In play**: files changed and why, uncommitted work, branches, open pull requests, anything still running
   (servers, tabs, timers, background jobs) and where. Mark paths that exist only on this machine.
8. **Watch out**: what could go wrong next and what to do then; traps you fell into.
9. **Next**: the exact first step (file and command), then the rest in order. Name a fork as a fork.
10. **Waiting on the person**: questions or approvals still open, word for word.

## Rules

- Write for a reader with none of this chat. No "as discussed", no names without what they are.
- The person's words stay their words: quote decisions and rules.
- Prefer pointers to copies: git, files and earlier documents already hold the detail.
- No secrets, tokens or passwords; name where a key lives, never its value.
- As long as it needs to be, never a transcript.

## When it is written

End your turn with the single line "Handoff written." when say-it-once asked for that. Otherwise say in one line where it is, then give the person the line to paste into a new session:

    Read the handoff at <path> in full, tell me in three lines what you understood, and wait for my okay.

When say-it-once asked for it before compaction, end as that request says instead.

## Why it is shaped this way

- Hospital shift handoffs with a fixed shape and a read-back by the person taking over (I-PASS) cut medical errors by
  23% across 9 hospitals and 10,740 admissions (Starmer et al., NEJM 2014).
- Anthropic's long-running agents: each new session first reads the git log and a progress file; the failures were work
  left half-done and undocumented, and work called done without testing
  (anthropic.com/engineering/effective-harnesses-for-long-running-agents).
- Tagging each decision as the person's, an inference or the agent's own call: compound-engineering's ce-handoff.
- Decisions taken and rejected, the person's exact words, evidence and numbers: the self-handoff, cc-handoff,
  claude-handoff-revive and snapshot plugins (docs/sources/plugins/).
