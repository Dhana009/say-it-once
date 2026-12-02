import type { CommandRunResult, EngineInterface, Register, SessionMessage } from 'claude-code'

import { tellHub } from './hub'
import { folder } from './paths'
import { mark, markAlive } from './marks'

type On = Parameters<Register>[0]
type Options = Parameters<Register>[1]

// say-it-once, part A: compaction. Watches the fill, asks for the handoff, compacts and resumes.
// Built on KHAEntertainment/handoff (MIT): see CREDITS.md.
//
// armed: watching the fill. offered: past the notice mark, the agent picks a safe point to write the handoff.
// nudged: past the hard mark, the handoff asked for now. ready: handoff on disk.
// cooling: just compacted, waiting for the fill to drop before watching again.
type Phase = 'armed' | 'offered' | 'nudged' | 'ready' | 'cooling'

const REMIND_AFTER_STEPS = 30
const END_TURN_EVERY_STEPS = 10
const COMPACT_RETRIES = 5
const DIGEST_FILES = 25
const DIGEST_COMMANDS = 8
// Marks a compaction this mod started, so its own hook lets it through.
const OWN_COMPACT = 'A resume handoff was just written to'
const TAG = '[say-it-once]'
// The step between notices inside the free range, in percent.
const NOTICE_STEP = 5

// The three marks of decision 0002, as settings: notice, end of the free choice, hard stop.
let notice = 50
let pickUntil = 65
let hard = 70
let isAuto = true
// The 5% step of the last notice given in the free range.
let lastStep = 0
// How full the chat was when the handoff was first asked for: a fall well below it means a compaction or a /clear.
let askedPercent = 0
// When this mod last handed the agent a note or prompt about a compaction.
let lastNoteAt = 0
// When this process started: a handoff older than this belongs to an earlier run.
let startedAt = 0

let phase: Phase = 'armed'
let nudgedAt = 0
let stepsSinceNudge = 0
let hasChased = false
// Tool calls made after the handoff was found: work the handoff does not cover.
let stepsSinceReady = 0
let handoff = ''
let isCompacting = false
// Set while a compaction this mod queued through the command is still to arrive.
let isOwnPending = false
// Set while a /compact the command.run hook already decided is running, so session.compact does not decide it again.
let isRouted = false
// Set when session.compact reached this mod inside a routed /compact and the compaction was installed.
let isRoutedInstalled = false
// The compaction window can be smaller than the model's, so measure against it.
let limit: { window: number; tokens: number } | undefined
// When the last compaction finished, for ignoring a stray /compact right after it.
let lastCompactAt = 0
const RECENT_COMPACT_MS = 15 * 60 * 1000
const MAX_LOGGED = 50
const compactLog: unknown[] = []

async function fill($: EngineInterface) {
  const { context } = await $.session.usage()
  if (context.tokens === undefined) return undefined
  if (limit?.window !== context.window) {
    limit = { window: context.window, tokens: context.window }
    const full = await $.session.usage({ breakdown: 'summary' }).catch(() => undefined)
    const raw = full?.context.breakdown?.rawMaxTokens
    if (raw !== undefined && raw > 0 && raw < context.window) limit.tokens = raw
  }
  return { tokens: context.tokens, of: limit.tokens, percent: Math.round((context.tokens / limit.tokens) * 100) }
}

async function locate($: EngineInterface) {
  const session = await $.session.id().catch(() => 'session')
  handoff = `${await folder($)}/${session}.md`
}

async function isWritten($: EngineInterface) {
  if (handoff === '') return false
  const stat = await $.fs.stat(handoff).catch(() => undefined)
  return stat !== undefined && stat.kind === 'file' && stat.size > 200 && stat.mtimeMs >= nudgedAt - 1000
}

const fullness = (percent: number, tokens: number, of: number) =>
  `This session's context window is ${percent}% full (${tokens.toLocaleString('en-US')} of ${of.toLocaleString('en-US')} tokens) and will be compacted soon.`

// What the handoff holds and how to finish it: KHA's six parts plus part 7 (design.md, "The handoff").
const outline = () =>
  [
    `  ${handoff}`,
    'Replace any earlier one. Create the folder if it is missing.',
    '',
    'Write it for a reader who has none of this conversation:',
    '1. Goal: the end state, who asked for it, and any reply you still owe (agent id, responseId).',
    '2. State now: what is done and verified, what is half-done, and the exact step you paused at.',
    '3. In play: files, branch or worktree, uncommitted changes, PRs, tickets, artifacts, with paths.',
    '4. Tried and ruled out: each approach that failed, and why.',
    '5. Next steps: ordered and concrete, with paths and commands, so step 1 can start at once.',
    '6. Must survive: instructions and constraints from the user or orchestrator, things not to do, steps only the owner may take, waits or timers in progress.',
    '7. Agreed with the user: each decision the user made in this session, quoted in their own words, with what it settled.',
    'Point to what git or a file already records rather than copying it.',
    '',
    isAuto
      ? 'When it is written, end your turn with the single line "Handoff written." Do not continue the task and do not message anyone about this pause: the session is compacted automatically and you are told to resume straight after.'
      : 'When it is written, tell the user it is ready so they can compact, then wait.',
  ].join('\n')

const KEEPS = 'Compaction keeps the conversation text only in part and drops tool inputs and outputs entirely.'

// The hard stop, and a /compact held for a handoff: write it at the next safe point, now.
const ask = (lead: string) =>
  [
    `${TAG} ${lead} ${KEEPS}`,
    '',
    'Pause at the next safe point (no half-applied edit, no command still running), then write yourself a resume handoff at exactly this path:',
    outline(),
  ].join('\n')

// The notice mark: the agent picks its own moment, before the end of the free choice.
const offer = (lead: string) =>
  [
    `${TAG} ${lead} ${KEEPS}`,
    '',
    `From now until ${pickUntil}% full, pick a safe point to hand off: not in the middle of hard work, no half-applied edit, no command still running. A quiet moment is best, such as a task just finished or a question just answered. If the work is light, hand off now rather than later.`,
    'At that point, write yourself a resume handoff at exactly this path:',
    outline(),
    '',
    `At ${hard}% you will be asked to stop and write it at once.`,
  ].join('\n')

const step = (percent: number) => Math.floor(percent / NOTICE_STEP) * NOTICE_STEP

const pointer = () =>
  `${TAG} The context was just compacted. Your resume handoff is at ${handoff}. Read it in full before doing anything else.`

// A compaction finished lately and the window is well under the notice mark: nothing worth a handoff.
async function justCompacted($: EngineInterface) {
  if (lastCompactAt === 0 || (await $.clock.now()) - lastCompactAt > RECENT_COMPACT_MS) return false
  const now = await fill($).catch(() => undefined)
  return now !== undefined && now.percent < notice - 5
}

// Every compact event the mod sees, kept in ~/.claude/say-it-once/.compact-events-<session>.json, so a
// compaction nobody asked for can be traced to its source. Best effort: never fails the compaction.
async function logCompact($: EngineInterface, e: { trigger?: string; instructions?: string }, outcome: string) {
  try {
    const session = await $.session.id().catch(() => 'session')
    const now = await fill($).catch(() => undefined)
    compactLog.push({
      at: await $.clock.now(),
      outcome,
      trigger: e.trigger,
      instructionChars: (e.instructions ?? '').length,
      eventKeys: Object.keys(e),
      phase,
      isCompacting,
      isOwnPending,
      fillPercent: now?.percent,
      sinceLastCompactMs: lastCompactAt === 0 ? null : (await $.clock.now()) - lastCompactAt,
    })
    if (compactLog.length > MAX_LOGGED) compactLog.shift()
    await $.fs.write(`${await folder($)}/.compact-events-${session.slice(0, 8)}.json`, JSON.stringify(compactLog, null, 1))
  } catch {
    // diagnostics only
  }
}

// A /clear starts a new chat: the range starts again from the notice mark.
function reset() {
  phase = 'armed'
  lastStep = 0
  nudgedAt = 0
  stepsSinceNudge = 0
  hasChased = false
  stepsSinceReady = 0
  handoff = ''
}

// This mod handed the agent its note about a compaction: after-start.sh then adds no pointer of its own.
async function noteGiven($: EngineInterface) {
  lastNoteAt = await $.clock.now()
  await mark($, `${await $.session.id().catch(() => 'session')}.noted`)
}

// A compaction happened: after-start.sh points only at a handoff written after this.
async function compactionSeen($: EngineInterface) {
  lastCompactAt = await $.clock.now()
  await mark($, `${await $.session.id().catch(() => 'session')}.compacted`)
}

// A compaction this mod did not see (Claude Code's own passes the mod by) or a /clear empties the chat: the range
// starts again from the notice mark, so the next chat gets its notices and nothing is compacted twice.
async function sawDrop($: EngineInterface) {
  if (phase !== 'offered' && phase !== 'nudged' && phase !== 'ready') return false
  const now = await fill($).catch(() => undefined)
  if (now === undefined || now.percent >= Math.min(notice - 5, askedPercent - 10)) return false
  reset()
  lastCompactAt = await $.clock.now()
  return true
}

// Starts a handoff request: the path, and the counters the later steps read.
async function begin($: EngineInterface) {
  await locate($)
  askedPercent = (await fill($).catch(() => undefined))?.percent ?? 100
  nudgedAt = await $.clock.now()
  stepsSinceNudge = 0
  hasChased = false
  stepsSinceReady = 0
}

// The 50/65/70 range (decision 0002), read after each tool call and each prompt.
async function check($: EngineInterface) {
  if (phase !== 'armed' && phase !== 'cooling' && phase !== 'offered') return undefined
  const now = await fill($)
  if (now === undefined) return undefined
  if (phase === 'cooling') {
    if (now.percent < notice - 5) phase = 'armed'
    return undefined
  }
  if (now.percent < notice) return undefined
  const lead = fullness(now.percent, now.tokens, now.of)
  if (now.percent >= hard) {
    if (phase === 'armed') await begin($)
    phase = 'nudged'
    $.ui.log(`context ${now.percent}% full: hard stop, asked for a handoff at ${handoff}`)
    return ask(`${lead} This is the hard stop.`)
  }
  if (phase === 'armed') {
    await begin($)
    phase = 'offered'
    lastStep = step(now.percent)
    $.ui.log(`context ${now.percent}% full: the agent may hand off at a safe point, to ${handoff}`)
    return offer(lead)
  }
  if (step(now.percent) <= lastStep) return undefined
  lastStep = step(now.percent)
  return now.percent >= pickUntil
    ? `${TAG} The context window is ${now.percent}% full: the free choice has ended. Finish the step you are on, then write the handoff at ${handoff} as outlined at ${notice}%, and end your turn with the single line "Handoff written." At ${hard}% you must stop at once.`
    : `${TAG} The context window is ${now.percent}% full. Hand off at the next safe point before ${pickUntil}%: the handoff goes to ${handoff}, as outlined at ${notice}%.`
}

async function afterStep($: EngineInterface) {
  if (await sawDrop($)) return check($)
  if (phase === 'ready') {
    stepsSinceReady += 1
    return isAuto && stepsSinceReady % END_TURN_EVERY_STEPS === 0
      ? `${TAG} You have made ${stepsSinceReady} tool calls since writing the handoff at ${handoff}, and it does not cover them. Add what changed to it, then end your turn with the single line "Handoff written." so the session can compact.`
      : undefined
  }
  if (phase === 'offered' && (await isWritten($))) phase = 'nudged'
  if (phase !== 'nudged') return check($)
  if (await isWritten($)) {
    phase = 'ready'
    stepsSinceReady = 0
    return isAuto
      ? `${TAG} Handoff found at ${handoff}. End your turn now with the single line "Handoff written."`
      : `${TAG} Handoff found at ${handoff}. Tell the user it is ready to compact.`
  }
  stepsSinceNudge += 1
  return stepsSinceNudge === REMIND_AFTER_STEPS
    ? `${TAG} Reminder: the handoff asked for earlier is still missing at ${handoff}. Pause at the next safe point and write it.`
    : undefined
}

async function compactAndResume($: EngineInterface, attempt: number): Promise<void> {
  if (phase !== 'ready' || isCompacting) return
  const instructions = `${OWN_COMPACT} ${handoff}. Keep that path in the summary.`
  isCompacting = true
  // The resume prompt below is this compaction's note: after-start.sh must not add another.
  await noteGiven($)
  let failure: string | undefined
  let skipped: string | undefined
  try {
    skipped = (await $.session.compact({ instructions })).skip
  } catch (error) {
    failure = String(error)
  }
  // A headless session (the SDK) compacts only through the command.
  if (failure !== undefined && /headless/.test(failure)) {
    isOwnPending = true
    failure = await $.command.run({ command: 'compact', args: instructions }).then(
      () => undefined,
      (error: unknown) => String(error),
    )
  }
  isCompacting = false
  if (failure !== undefined) {
    // Usually a turn is running: someone prompted first. Try again once it may have ended.
    isOwnPending = false
    if (attempt < COMPACT_RETRIES) $.clock.after(3000, () => void compactAndResume($, attempt + 1))
    else {
      $.ui.log(`could not compact (${failure}); the handoff stays at ${handoff}`)
      await tellHub($, { level: 'error', title: 'say-it-once: could not compact', body: `${failure}. The handoff stays at ${handoff}.` })
    }
    return
  }
  if (skipped !== undefined) {
    $.ui.log(`compaction did not run (${skipped}); the handoff stays at ${handoff}`)
    await tellHub($, { level: 'warning', title: 'say-it-once: compaction did not run', body: `${skipped}. The handoff stays at ${handoff}.` })
    return
  }
  phase = 'cooling'
  await compactionSeen($)
  await $.prompt.submit({
    text: `The context was compacted. Read your handoff at ${handoff} in full, then carry on from its next steps. If it says the task is finished or you are waiting on someone, do nothing more. Nobody is waiting for a reply to this message.`,
  })
}

// What the tool calls before a compaction touched: all of them, or only the last few.
const digest = (messages: readonly SessionMessage[], last?: number) => {
  const all = messages.flatMap(message => message.toolUses)
  const uses = last === undefined ? all : all.slice(-last)
  const files: string[] = []
  const commands: string[] = []
  for (const use of uses) {
    const path = use.input.file_path ?? use.input.notebook_path
    if (typeof path === 'string' && /^(Edit|Write|NotebookEdit)$/.test(use.tool)) {
      const at = files.indexOf(path)
      if (at >= 0) files.splice(at, 1)
      files.push(path)
    }
    if (use.tool === 'Bash' && typeof use.input.command === 'string') commands.push(use.input.command)
  }
  if (files.length === 0 && commands.length === 0) return undefined
  return [
    ...(files.length > 0 ? ['Files written or edited (most recent last):', ...files.slice(-DIGEST_FILES).map(f => `  ${f}`)] : []),
    ...(commands.length > 0
      ? ['Last shell commands:', ...commands.slice(-DIGEST_COMMANDS).map(c => `  ${c.replace(/\s+/g, ' ').slice(0, 240)}`)]
      : []),
  ].join('\n')
}

// Command output is shown under the names of the plugins hooking the command, so these carry no name of their own.
// With autoCompact off nothing compacts by itself: the agent tells the user and the user types /compact again.
const held = () =>
  isAuto
    ? 'Compaction postponed until the handoff is written; it compacts by itself after that. Type /compact now to compact at once.'
    : 'Compaction postponed until the handoff is written; type /compact again once it is ready. Type /compact now to compact at once.'
const IGNORED = 'Ignored a /compact right after a compaction (the context is nearly empty). Type /compact now to force one.'

// Only the person's Enter is stamped `composer`. From anywhere else it may not be the user, so the prompt does not say it was.
const leadFor = (typed: string, isPerson: boolean) => {
  if (typed === '')
    return isPerson
      ? 'The user asked to compact this session.'
      : 'A /compact command arrived for this session. The mod cannot tell whether the user typed it. If it looks spurious (for example right after a compaction, with little context used), say so and carry on instead of writing a handoff.'
  return isPerson
    ? `The user asked to compact this session, with these instructions for it: "${typed}".`
    : `A /compact command arrived for this session, with these instructions for it: "${typed}". The mod cannot tell whether the user typed it.`
}

// A compaction held for a handoff: the request goes out as a prompt of its own, once the skip reply has landed.
async function askFirst($: EngineInterface, lead: string) {
  await begin($)
  phase = 'nudged'
  $.clock.after(500, () => void $.prompt.submit({ text: ask(lead) }))
}

async function routed<T>(run: () => Promise<T>) {
  isRouted = true
  isRoutedInstalled = false
  try {
    return await run()
  } finally {
    isRouted = false
  }
}

// What a compaction this mod did not start leaves for the agent to read afterwards.
const noteFor = (hasHandoff: boolean, messages: readonly SessionMessage[]) => {
  if (!hasHandoff) {
    const record = digest(messages)
    return record === undefined
      ? undefined
      : `${TAG} The context was compacted before a handoff was written. This is a mechanical record of the tool work before it, not a summary of intent:\n${record}\nRead a file again before you edit it.`
  }
  if (stepsSinceReady === 0) return pointer()
  const since = digest(messages, stepsSinceReady)
  return [
    pointer(),
    `It predates your last ${stepsSinceReady} tool calls, so it does not cover them.`,
    ...(since === undefined ? [] : ['A mechanical record of that later work:', since]),
    'Read a file again before you edit it.',
  ].join('\n')
}

// After a compaction this mod did not start: wait for the fill to drop, return the note.
async function afterOther($: EngineInterface, hasHandoff: boolean, messages: readonly SessionMessage[]) {
  const note = noteFor(hasHandoff, messages)
  phase = 'cooling'
  await compactionSeen($)
  if (note !== undefined) await noteGiven($)
  return note
}

// A typed /compact let through: run it, then leave the note as the command's context, read after the summary.
async function compactTyped($: EngineInterface, run: () => Promise<CommandRunResult>, hasHandoff: boolean) {
  const before = await $.session.messages().catch(() => [] as SessionMessage[])
  if (hasHandoff) await noteGiven($)
  const done = await routed(run)
  // Only the engine's own word says it compacted: session.compact installing messages where it still reaches this
  // mod, else the command's output ("Compacted · 418,794 → 33,070 tokens"; a skip reads "Not compacted · ...").
  if (!isRoutedInstalled && !/^Compacted\b/.test(done.text ?? '')) return done
  const note = await afterOther($, hasHandoff, before)
  return note === undefined ? done : { ...done, context: [...(done.context ?? []), note] }
}

// At each session start: mark the session alive (the mods check) and leave one small file naming the last session
// that loaded the mod, the only sign outside the debug log.
export async function startCompaction($: EngineInterface) {
  startedAt = await $.clock.now()
  const session = await $.session.id()
  await markAlive($, session)
  await mark($, `${session}.started`)
  const loaded = { session, at: await $.clock.now(), notice, pickUntil, hard, isAuto }
  await $.fs.write(`${await folder($)}/.last-loaded.json`, JSON.stringify(loaded)).catch(() => undefined)
}

// At each prompt: the 50/65/70 note, if one is due.
// A /clear ends the chat (session.end, reason clear): the next one starts the range again.
export function clearCompaction() {
  reset()
}

export async function promptNote($: EngineInterface) {
  await sawDrop($)
  return check($).catch(() => undefined)
}

// At the end of each main turn: compact once the handoff is on disk, or ask once more when it is still missing.
export async function afterTurn($: EngineInterface) {
  if (await sawDrop($)) return
  if ((phase === 'offered' || phase === 'nudged') && (await isWritten($))) phase = 'ready'
  if (phase === 'ready' && isAuto) $.clock.after(750, () => void compactAndResume($, 1))
  // The turn ended with the handoff still missing: ask once more, as a prompt of its own.
  if (phase === 'nudged' && isAuto && !hasChased) {
    hasChased = true
    const text = `The resume handoff asked for earlier is still missing. Write it now at ${handoff}, following the outline you were given, then end your turn with the single line "Handoff written." The session is compacted and resumed automatically after that.`
    $.clock.after(750, () => void $.prompt.submit({ text }))
  }
}

export const registerCompaction = (on: On, options: Options) => {
  const percent = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback)
  notice = percent(options.noticePercent, 50)
  pickUntil = percent(options.pickUntilPercent, 65)
  hard = percent(options.hardPercent, 70)
  isAuto = options.autoCompact !== false

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (e.agentId !== undefined || ran.deny !== undefined) return ran
    const note = await afterStep($).catch(() => undefined)
    return note === undefined ? ran : { ...ran, context: [...(ran.context ?? []), note] }
  })

  // A typed /compact. Since Claude Code 2.1.301 the built-in cc-plugin-sec-default hands session.compact past
  // user plugins, so this is where the command is held; session.compact below covers the rest where it still fires.
  on('command.run', { command: 'compact' }, async ($, e, next) => {
    const typed = e.args.trim()
    // A build that leaves origin out fails open: the command is treated as from an unknown source.
    const origin: string | undefined = e.origin?.kind
    const seen = { trigger: `command:${origin ?? 'unknown'}`, instructions: e.args }
    // Without an origin, the marker is the mod's own only while its headless fallback is pending.
    const isOwn = origin === 'plugin' || (origin === undefined && isOwnPending)
    if (isOwn && typed.includes(OWN_COMPACT)) {
      // This mod's own headless fallback, maybe queued until now: the one place it is cleared on success.
      await logCompact($, seen, 'own')
      isOwnPending = false
      return routed(() => next(e))
    }
    const hasHandoff = (phase === 'offered' || phase === 'nudged' || phase === 'ready') && (await isWritten($))
    if (/^now\b/i.test(typed)) {
      // `/compact now` skips waiting for a handoff, but one already on disk is still pointed at.
      await logCompact($, seen, 'now')
      const args = typed.replace(/^now\b[\s:,-]*/i, '')
      return compactTyped($, () => next({ ...e, args }), hasHandoff)
    }
    if (hasHandoff) {
      await logCompact($, seen, 'handoff on disk')
      return compactTyped($, () => next(e), true)
    }
    if (typed === '' && (await justCompacted($))) {
      // See session.compact below: a stray bare /compact right after a compaction is not worth a handoff.
      await logCompact($, seen, 'ignored: just compacted')
      $.ui.log('ignored a bare /compact right after a compaction; the context is well under the notice mark')
      return { text: IGNORED }
    }
    await logCompact($, seen, 'asked for a handoff')
    await askFirst($, leadFor(typed, origin === 'composer'))
    return { text: held() }
  })

  // Any compaction this mod did not start: Claude Code's own, or a typed /compact.
  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || e.trigger === 'precompute') return next(e)
    if (isRouted) {
      await logCompact($, e, 'routed')
      const done = await next(e)
      if (done.messages !== undefined) isRoutedInstalled = true
      return done
    }
    if (isCompacting || isOwnPending || (e.instructions ?? '').includes(OWN_COMPACT)) {
      await logCompact($, e, 'own')
      isOwnPending = false
      return next(e)
    }
    const hasHandoff = (phase === 'offered' || phase === 'nudged' || phase === 'ready') && (await isWritten($))
    let pass = e
    if (e.trigger === 'manual') {
      const typed = (e.instructions ?? '').trim()
      if (/^now\b/i.test(typed)) {
        await logCompact($, e, 'now')
        // `/compact now`: compact at once, whatever follows "now" kept as the instructions.
        const { instructions: _, ...rest } = e
        const kept = typed.replace(/^now\b[\s:,-]*/i, '')
        pass = kept === '' ? rest : { ...rest, instructions: kept }
      } else if (!hasHandoff && typed === '' && (await justCompacted($))) {
        // A bare /compact right after a compaction, with the context nearly empty: one arrived 2s after our
        // own compaction, source unexplained. It is not worth a handoff.
        await logCompact($, e, 'ignored: just compacted')
        $.ui.log('ignored a bare /compact right after a compaction; the context is well under the notice mark')
        return { skip: 'say-it-once: ignored a /compact right after a compaction (the context is nearly empty). Type /compact now to force one.' }
      } else if (!hasHandoff) {
        await logCompact($, e, 'asked for a handoff')
        // This event carries no origin, so the prompt never says the user asked: only command.run can tell.
        await askFirst($, leadFor(typed, false))
        return { skip: `say-it-once: ${held()}` }
      }
    }
    if (hasHandoff) await noteGiven($)
    const done = await next(pass)
    if (done.messages === undefined) return done
    const note = await afterOther($, hasHandoff, e.messages)
    if (note === undefined) return done
    const added: SessionMessage = { role: 'user', text: note, toolUses: [] }
    const first = done.messages[0]
    const at = first !== undefined && first.role === 'user' && first.toolUses.length === 0 ? 1 : 0
    return { ...done, messages: [...done.messages.slice(0, at), added, ...done.messages.slice(at)] }
  })
}
