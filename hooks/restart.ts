import type { EngineInterface, On } from 'claude-code'
import { carriedEnv, openTerminal } from './terminal'

// say-it-once: /restart closes this session and resumes the same chat in a new terminal window, so nobody looks up
// a session id (decision 0006). The new window waits until this Claude has closed: one chat, one Claude at a time.

export async function startRestart($: EngineInterface) {
  await $.command
    .register({ name: 'restart', description: 'Close this session and resume the same chat in a new terminal window' })
    .catch(() => undefined)
}

// This Claude Code's process id: the parent of a shell it starts (checked in a real session, 2026-12-01).
async function claudePid($: EngineInterface) {
  const ran = await $.process.run(['sh', '-c', 'echo $PPID']).catch(() => undefined)
  const pid = Number(ran?.stdout.trim())
  return ran?.exitCode === 0 && Number.isInteger(pid) && pid > 1 ? pid : undefined
}

// Set once a restart has been handed out: a second /restart would open a second window waiting on the same process, and
// two Claudes would resume one chat when it closes.
let isRestarting = false

export function registerRestart(on: On) {
  on('command.run', { command: 'restart' }, async $ => {
    if (isRestarting) return { text: 'A restart is already waiting for this session to close: type /exit.' }
    const id = await $.session.id()
    const pid = await claudePid($)
    if (pid === undefined) return { text: `Could not find this Claude's process, so nothing was closed. To restart by hand: /exit, then claude --resume ${id}` }
    isRestarting = true
    const opened = await openTerminal($, { cwd: await $.session.cwd(), env: await carriedEnv($), argv: ['claude', '--resume', id], waitForPid: pid })
    if (!opened.isOpened) return { text: `Run this in a new terminal, then type /exit here; it resumes this chat once this one closes:\n${opened.command}` }
    $.clock.after(500, () =>
      void $.command.run({ command: 'exit' }).catch(() => $.ui.log('Could not close this session: type /exit, and the new window resumes this chat.')),
    )
    return { text: `Restarting: a new ${opened.app} window resumes this chat as soon as this one closes.` }
  })
}
