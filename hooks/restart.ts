import type { EngineInterface, On, PluginOptions } from 'claude-code'
import { tellHub } from './hub'
import { carriedEnv, modeArgs, openTerminal } from './terminal'

// say-it-once: /restart closes this session and resumes the same chat in a new terminal, so nobody looks up a
// session id (decision 0006): in Orca a tab that replaces this one (decision 0007), else a Terminal window. The new
// terminal waits until this Claude has closed: one chat, one Claude at a time.

export async function startRestart($: EngineInterface) {
  await $.command
    .register({ name: 'restart', description: 'Close this session and resume the same chat in a new terminal (an Orca tab in Orca)' })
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

export function registerRestart(on: On, options: PluginOptions) {
  const mode = modeArgs(options.permissionMode)
  on('command.run', { command: 'restart' }, async $ => {
    if (isRestarting) return { text: 'A restart is already set up: if a command was shown, run it in a new terminal first; then type /exit.' }
    const id = await $.session.id()
    const pid = await claudePid($)
    if (pid === undefined) return { text: `Could not find this Claude's process, so nothing was closed. To restart by hand: /exit, then claude --resume ${id}` }
    isRestarting = true
    const opened = await openTerminal($, { cwd: await $.session.cwd(), env: await carriedEnv($), argv: ['claude', '--resume', id, ...mode], waitForPid: pid, replacesThisTab: true })
    if (!opened.isOpened) {
      return { text: `Run this in a new terminal, then type /exit here; it resumes this chat once this one closes:\n${opened.command}` }
    }
    $.clock.after(500, () =>
      void $.command.run({ command: 'exit' }).catch(async () => {
        $.ui.log('Could not close this session: type /exit, and the new terminal resumes this chat.')
        await tellHub($, { level: 'warning', title: 'say-it-once: restart is waiting', body: 'Could not close the session: type /exit there, and the new terminal resumes the chat.' })
      }),
    )
    return { text: `Restarting: a new ${opened.place} resumes this chat as soon as this one closes. If it does not come back: claude --resume ${id}` }
  })
}
