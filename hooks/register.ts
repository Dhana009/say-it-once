import type { Register } from 'claude-code'
import { afterTurn, clearCompaction, promptNote, registerCompaction, startCompaction } from './compaction'
import { afterHandoffTurn, registerHandoff, startHandoff } from './handoff'
import { helloHub } from './hub'
import { mark } from './marks'
import { registerRestart, startRestart } from './restart'
import { afterReportTurn, followSession, inboxNote, registerSideSessions, startSideSessions } from './side-sessions'

// say-it-once: connects Claude Code's events to its parts (one file, one job each; docs/design.md, "Files").
// A mod may hook an event once without a matcher, so the events both parts need are hooked here. Claude Code's
// security mod passes SessionStart, UserPromptSubmit and prompt.compose over user mods: those jobs are plain hooks
// (hooks/after-start.sh, note-title.sh, mod-check.sh), which read the marks the mod writes (marks.ts).
export const register: Register = (on, options) => {
  registerCompaction(on, options)
  registerSideSessions(on, options)
  registerRestart(on, options)
  registerHandoff(on)

  on('session.start', async ($, e, next) => {
    await startCompaction($)
    await startSideSessions($)
    await startRestart($)
    await startHandoff($)
    helloHub($)
    return next(e)
  })

  // A /clear: the range starts again, and mod-check.sh accepts the new id it has not seen marked yet.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      clearCompaction()
      await mark($, 'cleared')
    }
    return next(e)
  })

  // Each prompt carries the compaction note when one is due, and the reports waiting in this session's inbox. A typed
  // slash command carries neither: it may never reach the model, so they wait for the next message.
  on('prompt.submit', async ($, e, next) => {
    await followSession($, await $.session.id().catch(() => undefined)).catch(() => undefined)
    if (e.command !== undefined) return next(e)
    const notes = [await promptNote($), await inboxNote($).catch(() => undefined)].filter((note): note is string => note !== undefined)
    return notes.length === 0 ? next(e) : next({ ...e, context: [...(e.context ?? []), ...notes] })
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined || e.reason !== 'answer') return done
    await afterTurn($)
    await afterReportTurn($).catch(() => undefined)
    await afterHandoffTurn($).catch(() => undefined)
    return done
  })
}
