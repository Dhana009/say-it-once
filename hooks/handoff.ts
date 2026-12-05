import type { EngineInterface, On } from 'claude-code'
import { tellHub } from './hub'
import { folder } from './paths'

// say-it-once: /handoff asks the agent to write a handoff now, by the handoff skill (skills/write-handoff/SKILL.md), so the
// person can start a fresh session and carry on without explaining again (decision 0010). It opens nothing and
// compacts nothing: the person points a new session at the file.

// The handoff asked for and not yet seen on disk.
let pending: { path: string; askedAt: number } | undefined

export async function startHandoff($: EngineInterface) {
  await $.command
    .register({ name: 'handoff', description: 'Write a handoff now, to carry this chat on in a fresh session', argumentHint: '[focus]' })
    .catch(() => undefined)
}

const two = (n: number) => String(n).padStart(2, '0')

// A file name a person can read: when it was written, then the session's name (or its id).
export function handoffName(now: number, name: string) {
  const d = new Date(now)
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return `${stamp}-${slug === '' ? 'session' : slug}.md`
}

// The session's /rename title as note-title.sh saved it, else the first part of its id.
async function sessionName($: EngineInterface, id: string) {
  const title = await $.fs.read(`${await folder($)}/run/${id}.title`).catch(() => '')
  return typeof title === 'string' && title.trim() !== '' ? title.trim() : id.slice(0, 8)
}

export const pasteLine = (path: string) => `Read the handoff at ${path} in full, tell me in three lines what you understood, and wait for my okay.`

export function registerHandoff(on: On) {
  on('command.run', { command: 'handoff' }, async ($, e) => {
    const id = await $.session.id()
    const now = await $.clock.now()
    const path = `${await folder($)}/handoffs/${handoffName(now, await sessionName($, id))}`
    pending = { path, askedAt: now }
    const focus = e.args.trim()
    const { transcriptPath } = await $.session.info()
    const text = [
      `[say-it-once] The user asked for a handoff now, to carry this chat on in a fresh session. Read say-it-once's handoff skill at ${$.plugin.root}/skills/write-handoff/SKILL.md in full and follow it. Write the handoff at exactly this path, creating the folder if it is missing:`,
      `  ${path}`,
      ...(transcriptPath === undefined || transcriptPath === '' ? [] : ['', `The whole chat so far is saved at ${transcriptPath}: name it in the handoff.`]),
      ...(focus === '' ? [] : ['', `The user named the focus for the next session: ${focus}`]),
      '',
      'Talk it through with the user first, as the skill says: show the whole draft part by part, list what you are unsure of as numbered questions, ask what is wrong, missing or to drop, change it and ask again until they say it is right, and write the file only after that. Do not compact and do not continue the task. When it is written, end your turn with the single line "Handoff written."',
    ].join('\n')
    $.clock.after(500, () => void $.prompt.submit({ text }))
    return { text: 'Writing the handoff…' }
  })
}

// At the end of each main turn: once the asked-for handoff is on disk, give its path and the line to paste. Until then
// it keeps waiting: the agent first talks the draft over with the person, which takes a turn or more.
export async function afterHandoffTurn($: EngineInterface) {
  if (pending === undefined) return
  const { path, askedAt } = pending
  const stat = await $.fs.stat(path).catch(() => undefined)
  const isWritten = stat !== undefined && stat.kind === 'file' && stat.size > 0 && stat.mtimeMs >= askedAt - 1000
  if (!isWritten) return
  pending = undefined
  $.ui.log(`Handoff saved: ${path}`)
  $.ui.log(`In a new session, paste: ${pasteLine(path)}`)
  await tellHub($, { level: 'success', title: 'say-it-once: handoff saved', body: path })
}
