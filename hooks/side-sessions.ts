import type { EngineInterface, Register, SessionMessage } from 'claude-code'
import { tellHub } from './hub'
import { markAlive } from './marks'
import { folder } from './paths'
import { carriedEnv, modeArgs, openTerminal } from './terminal'

// say-it-once, part B: side sessions. /side <topic> opens a new terminal running a session named for its place in
// the tree ("<root> › <n> <topic>", decision 0005), which starts with a brief: the last exchanges word for word and
// the path to the whole chat (decision 0003). The session it came from is not touched: no prompt reaches its agent.
// /report-back, only when the person types it (decision 0004), has the side session's agent write a report into its
// root's inbox; the root reads it with the person's next message there.

type On = Parameters<Register>[0]
type Options = Parameters<Register>[1]

// A brief longer than this drops its oldest exchanges, and says so.
const BRIEF_CAP = 60_000

let recent = 10
// A report asked for in this side session and not yet found on disk: its path, and when it was asked.
let pending: { path: string; root: string; askedAt: number } | undefined
// A report longer than this is named in the root's prompt, not pasted.
const REPORT_CAP = 8_000
// This session's id, and the ids it had before a /clear gave it a new one (their inboxes are still read).
let currentId = ''
const formerIds: string[] = []

type SessionRecord = { name?: string; parent?: string; opened?: number }

async function readRecord($: EngineInterface, id: string): Promise<SessionRecord> {
  const text = await $.fs.read(`${await folder($)}/sessions/${id}.json`).catch(() => '')
  try {
    return typeof text === 'string' && text !== '' ? (JSON.parse(text) as SessionRecord) : {}
  } catch {
    return {}
  }
}

async function writeRecord($: EngineInterface, id: string, record: SessionRecord) {
  await $.fs.write(`${await folder($)}/sessions/${id}.json`, JSON.stringify(record, null, 1))
}

// A person's message: a user row with words of its own, not the tool results Claude Code files as user rows.
const isPerson = (m: SessionMessage) => m.role === 'user' && m.text.trim() !== '' && (m.toolResults ?? []).length === 0

// What a reply did besides talking: one line per tool step.
const steps = (m: SessionMessage) =>
  m.toolUses.map(use => {
    const target = use.input.file_path ?? use.input.notebook_path ?? use.input.command ?? use.input.pattern ?? ''
    return `- (${use.tool}${typeof target === 'string' && target !== '' ? ` ${target.replace(/\s+/g, ' ').slice(0, 160)}` : ''})`
  })

// The last `count` exchanges, word for word: each is the person's message and the whole reply, tool steps included.
export function exchanges(messages: readonly SessionMessage[], count: number, cap = Infinity) {
  const all: { person: string; reply: string[] }[] = []
  for (const m of messages) {
    if (isPerson(m)) all.push({ person: m.text.trim(), reply: [] })
    else if (m.role === 'assistant' && all.length > 0) {
      const last = all[all.length - 1]!
      if (m.text.trim() !== '') last.reply.push(m.text.trim())
      last.reply.push(...steps(m))
    }
  }
  const text = all
    .slice(-count)
    .map((x, i) => [`### Exchange ${i + 1}`, '', `**User:** ${x.person}`, '', `**Claude:** ${x.reply.join('\n')}`].join('\n'))
    .join('\n\n')
  // One exchange can still be too long: keep its end, the latest part, and say where the rest is.
  return text.length <= cap ? text : `(cut to the last ${cap} characters: the rest is in the whole chat)\n${text.slice(-cap)}`
}

function brief(root: string, child: string, transcript: string, messages: readonly SessionMessage[], lastHandoff: string) {
  let count = recent
  let text = exchanges(messages, count)
  while (text.length > BRIEF_CAP && count > 1) text = exchanges(messages, --count)
  if (text.length > BRIEF_CAP) text = exchanges(messages, 1, BRIEF_CAP)
  return [
    `# Side session brief: ${child}`,
    '',
    `You are the side session "${child}", opened from "${root}". The user opened you to discuss something without disturbing that session. Do not ask them to explain what came before: it is below.`,
    '',
    `- The whole chat so far: ${transcript === '' ? '(not saved)' : transcript} (read it when the exchanges below are not enough).`,
    ...(lastHandoff === '' ? [] : [`- The last handoff "${root}" wrote before a compaction: ${lastHandoff}`]),
    `- The last ${count} exchanges, word for word${count < recent ? ` (cut from ${recent} to fit)` : ''}:`,
    '',
    text,
  ].join('\n')
}

// At each session start: offer /side, and in a session /side opened, remember its name and parent from the launch.
export async function startSideSessions($: EngineInterface) {
  await $.command.register({ name: 'side', description: 'Open a side session in a new terminal that already knows this chat', argumentHint: '<topic>' }).catch(() => undefined)
  await $.command.register({ name: 'report-back', description: 'Send what was asked, answered and decided here to the session this one came from' }).catch(() => undefined)
  const parent = await $.env.get('SAY_IT_ONCE_PARENT')
  const name = await $.env.get('SAY_IT_ONCE_NAME')
  currentId = await $.session.id().catch(() => '')
  if (parent === undefined || parent === '' || name === undefined || name === '') return
  const id = currentId
  const known = await readRecord($, id)
  if (known.name === undefined) await writeRecord($, id, { ...known, name, parent }).catch(() => undefined)
}

// The session's name (its /rename title), as note-title.sh last saved it from Claude Code.
async function readTitle($: EngineInterface, id: string) {
  const text = await $.fs.read(`${await folder($)}/run/${id}.title`).catch(() => '')
  return typeof text === 'string' ? text.trim() : ''
}

// The latest /rename, read from the transcript itself, where Claude Code writes it at once as a "custom-title" row.
// note-title.sh only sees a new name at the next message, so a /rename just before /side would be missed.
export function renamedIn(transcript: string) {
  let name = ''
  for (const match of transcript.matchAll(/"type":"custom-title","customTitle":"((?:[^"\\]|\\.)*)"/g)) {
    try {
      name = JSON.parse(`"${match[1]}"`) as string
    } catch {
      // A row cut short: keep the last good one.
    }
  }
  return name.trim()
}

// A name for a session nobody named: the first words of the person's first message, else the folder it runs in.
export function defaultName(messages: readonly SessionMessage[], cwd: string) {
  const first = messages.find(isPerson)?.text ?? ''
  const words = first.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').split(/\s+/).filter(w => w !== '').slice(0, 5).join(' ')
  const name = words.length > 40 ? words.slice(0, 40).trim() : words
  return name !== '' ? name : (cwd.split('/').filter(p => p !== '').at(-1) ?? 'session')
}

const reportAsk = (me: string, root: string, path: string) =>
  [
    `[say-it-once] The user asked to report back to "${root}", the session this side session came from. Write the report at exactly this path, creating the folder if it is missing:`,
    `  ${path}`,
    '',
    `Start it with the line: # Report from "${me}"`,
    'Then, for a reader in that session who saw none of this one:',
    '1. Questions: each question the user asked here, in their own words, numbered; under each, how it was answered in a few words, and whether it was answered (yes, partly or no, judged by what the user did next).',
    '2. Decisions: each decision the user made here, quoted in their own words, with what it settled.',
    '3. For the root: anything that session should now do or change, or "nothing".',
    'Keep the full answers out: they stay in this session. When it is written, end your turn with the single line "Report written."',
  ].join('\n')

// At the root, at each prompt: the reports waiting in its inbox (and in the inboxes of the ids it had before a /clear),
// each version once. A report read while still empty is left for the next prompt.
export async function inboxNote($: EngineInterface) {
  const id = await $.session.id().catch(() => '')
  if (id === '') return undefined
  const parts: string[] = []
  for (const owner of [...formerIds, id]) {
    const box = `${await folder($)}/inbox/${owner}`
    const entries = await $.fs.list(box).catch(() => [])
    const read = await $.fs.read(`${box}/delivered.json`).catch(() => '[]')
    let delivered: string[] = []
    try {
      delivered = JSON.parse(typeof read === 'string' && read !== '' ? read : '[]') as string[]
    } catch {
      delivered = []
    }
    const done: string[] = []
    for (const entry of entries) {
      // A report is known by its name and the time it was written, so a later report from the same side session is new.
      const key = `${entry.name}@${entry.mtimeMs}`
      if (entry.kind !== 'file' || !entry.name.endsWith('.md') || delivered.includes(key)) continue
      const path = `${box}/${entry.name}`
      const text = await $.fs.read(path).catch(() => '')
      if (typeof text !== 'string' || text.trim() === '') continue
      parts.push(text.length <= REPORT_CAP ? text.trim() : `A report is waiting at ${path}: read it in full.`)
      done.push(key)
    }
    if (done.length > 0) await $.fs.write(`${box}/delivered.json`, JSON.stringify([...delivered, ...done])).catch(() => undefined)
  }
  if (parts.length === 0) return undefined
  return [`[say-it-once] ${parts.length === 1 ? 'A side session reported back' : `${parts.length} side sessions reported back`} since your last message. Read it, then go on with the user's message.`, '', ...parts].join('\n\n')
}

// At each prompt: a /clear can give this session a new id. Its record (name, parent, count) moves with it,
// and the old id's inbox is still read, so the tree survives the /clear.
export async function followSession($: EngineInterface, id: string | undefined) {
  if (id === undefined || id === '') return
  if (currentId !== '' && currentId !== id) {
    const old = await readRecord($, currentId)
    const known = await readRecord($, id)
    if (known.name === undefined && (old.name !== undefined || old.parent !== undefined)) await writeRecord($, id, { ...old, ...known })
    if (!formerIds.includes(currentId)) formerIds.push(currentId)
    await markAlive($, id)
  }
  currentId = id
}

// At the end of each main turn of a side session: say whether the report reached its root.
export async function afterReportTurn($: EngineInterface) {
  if (pending === undefined) return
  const stat = await $.fs.stat(pending.path).catch(() => undefined)
  const isWritten = stat !== undefined && stat.kind === 'file' && stat.size > 0 && stat.mtimeMs >= pending.askedAt - 1000
  const root = pending.root
  pending = undefined
  $.ui.log(
    isWritten
      ? `Report sent to "${root}": it reaches that session with the next message there. You can close this one.`
      : `The report to "${root}" was not written; run /report-back again.`,
  )
  await tellHub(
    $,
    isWritten
      ? { level: 'success', title: `say-it-once: report sent to "${root}"` }
      : { level: 'warning', title: `say-it-once: the report to "${root}" was not written`, body: 'Run /report-back again in the side session.' },
  )
}

export const registerSideSessions = (on: On, options: Options) => {
  recent = typeof options.recentExchanges === 'number' ? options.recentExchanges : 10
  const mode = modeArgs(options.permissionMode)

  on('command.run', { command: 'report-back' }, async ($) => {
    const id = await $.session.id()
    const me = await readRecord($, id)
    if (me.parent === undefined) return { text: '/report-back works in a side session opened with /side: this session has no session to report to.' }
    const rootName = (await readRecord($, me.parent)).name ?? 'the session this one came from'
    const path = `${await folder($)}/inbox/${me.parent}/${id}.md`
    pending = { path, root: rootName, askedAt: await $.clock.now() }
    const text = reportAsk(me.name ?? (await readTitle($, id)), rootName, path)
    $.clock.after(500, () => void $.prompt.submit({ text }))
    return { text: `Writing the report for "${rootName}"…` }
  })

  on('command.run', { command: 'side' }, async ($, e) => {
    const topic = e.args.trim()
    if (topic === '') return { text: 'Give the side session a topic: /side <topic>' }
    const id = await $.session.id()
    const me = await readRecord($, id)
    const messages = await $.session.messages().catch(() => [] as SessionMessage[])
    const { transcriptPath } = await $.session.info()
    const cwd = await $.session.cwd()
    // The name, newest first: a /rename in the transcript, the one note-title.sh saved, the one kept here, else a default.
    const transcript = transcriptPath === '' ? '' : await $.fs.read(transcriptPath).catch(() => '')
    const title = (typeof transcript === 'string' ? renamedIn(transcript) : '') || (await readTitle($, id)) || (me.name ?? '')
    const root = title !== '' ? title : defaultName(messages, cwd)
    const isDefault = title === ''
    const n = (me.opened ?? 0) + 1
    const child = `${root} › ${n} ${topic}`
    const path = `${await folder($)}/briefs/${id.slice(0, 8)}-${n}.md`
    const handoffPath = `${await folder($)}/${id}.md`
    const lastHandoff = (await $.fs.stat(handoffPath).catch(() => undefined))?.kind === 'file' ? handoffPath : ''
    await $.fs.write(path, brief(root, child, transcriptPath, messages, lastHandoff))
    await writeRecord($, id, { ...me, name: root, opened: n })
    const opened = await openTerminal($, {
      cwd,
      env: { ...(await carriedEnv($)), SAY_IT_ONCE_PARENT: id, SAY_IT_ONCE_NAME: child },
      title: child,
      argv: ['claude', '-n', child, ...mode, `Read your side-session brief at ${path} in full, then say in one line that you are ready and wait for the user.`],
    })
    const named = isDefault ? `This session had no name, so it is now "${root}" (/rename to change it). ` : ''
    return {
      text: opened.isOpened
        ? `${named}Opened "${child}" in a new ${opened.place}. This session is untouched.`
        : `${named}Run this in a new terminal to open "${child}":\n${opened.command}`,
    }
  })
}
