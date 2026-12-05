import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { handoffName } from './handoff'

// /handoff writes a handoff by the handoff skill, for a fresh session (decision 0010). Each test names its harm.

type World = { prompts: string[]; logs: string[]; files: Record<string, { size: number; mtimeMs: number }>; clock: any }
const world = (on: On, title?: string) => {
  const w: World = { prompts: [], logs: [], files: {}, clock: undefined }
  mock.env(on, { HOME: '/h' })
  w.clock = mock.clock(on, { now: new Date(2026, 11, 6, 15, 40).getTime() })
  on('session.id', () => ({ value: 'abcdef12-3456' }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/chat.jsonl', platform: 'macos' } as any }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: undefined }) as any)
  on('fs.read', (_, e) => (title !== undefined && e.path === '/h/.claude/say-it-once/run/abcdef12-3456.title' ? { value: title } : { deny: 'ENOENT' }))
  on('fs.write', () => ({ value: undefined }))
  on('fs.stat', (_, e) => (e.path in w.files ? { value: { kind: 'file' as const, size: w.files[e.path]!.size, mtimeMs: w.files[e.path]!.mtimeMs, isLink: false } } : { deny: 'ENOENT' }))
  on('prompt.submit', (_, e) => {
    w.prompts.push(e.text)
    return { text: e.text }
  })
  on('ui.log', (_, e) => {
    w.logs.push(e.text)
    return { value: undefined }
  })
  on('turn.complete', () => ({ text: '' }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 10_000, window: 1_000_000, percent: 1 }, rateLimits: [] } }))
  return w
}
const person = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
const handoff = ($: any, args = '') => $.command.run({ command: 'handoff', args, ...person })
const turnEnds = ($: any) => $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
const PATH = '/h/.claude/say-it-once/handoffs/2026-12-06-1540-say-it-once-lead.md'

test('the file is named by date, time and the session name, so the person can find it (harm: handoffs nobody can tell apart)', () => {
  expect(handoffName(new Date(2026, 11, 6, 15, 40).getTime(), 'say-it-once › 1 Hub tests')).toBe('2026-12-06-1540-say-it-once-1-hub-tests.md')
  expect(handoffName(new Date(2026, 0, 2, 3, 4).getTime(), '')).toBe('2026-01-02-0304-session.md')
})

test('/handoff asks the agent to follow the handoff skill and write at the named path, without compacting (harm: a thin note, or the chat compacted)', async ($, on) => {
  const w = world(on, 'say-it-once-lead')
  const done = await handoff($)
  expect(done.text).toMatch(/Writing the handoff/)
  await w.clock.advance(600)
  expect(w.prompts).toHaveLength(1)
  expect(w.prompts[0]).toMatch(/skills\/write-handoff\/SKILL\.md/)
  expect(w.prompts[0]).toContain(PATH)
  expect(w.prompts[0]).toMatch(/Do not compact/)
  expect(w.prompts[0]).toMatch(/whole chat so far is saved at \/t\/chat\.jsonl/)
  expect(w.prompts[0]).toMatch(/show the whole draft part by part, list what you are unsure of as numbered questions, ask what is wrong, missing or to drop, change it and ask again until they say it is right, and write the file only after that/)
})

test('a focus the person gives reaches the agent (harm: the next session starts on the wrong thing)', async ($, on) => {
  const w = world(on, 'say-it-once-lead')
  await handoff($, 'finish the hub tests')
  await w.clock.advance(600)
  expect(w.prompts[0]).toMatch(/focus for the next session: finish the hub tests/)
})

test('a session with no name is named by its id (harm: a file called just the date)', async ($, on) => {
  const w = world(on)
  await handoff($)
  await w.clock.advance(600)
  expect(w.prompts[0]).toContain('/h/.claude/say-it-once/handoffs/2026-12-06-1540-abcdef12.md')
})

test('once written, the person gets the path and the line to paste into a new session (harm: hunting for the file, or explaining again)', async ($, on) => {
  const w = world(on, 'say-it-once-lead')
  await handoff($)
  await w.clock.advance(600)
  w.files[PATH] = { size: 4000, mtimeMs: new Date(2026, 11, 6, 15, 41).getTime() }
  await turnEnds($)
  expect(w.logs.find(l => /Handoff saved/.test(l))).toContain(PATH)
  expect(w.logs.find(l => /In a new session/.test(l))).toMatch(/In a new session, paste: Read the handoff at .* in full, tell me in three lines what you understood, and wait for my okay\./)
})

test('while the draft is talked over, nothing is reported; once written, the path comes (harm: "not written" during the talk, or no path after it)', async ($, on) => {
  const w = world(on, 'say-it-once-lead')
  await handoff($)
  await w.clock.advance(600)
  await turnEnds($)
  expect(w.logs.some(l => /handoff/i.test(l))).toBe(false)
  w.files[PATH] = { size: 4000, mtimeMs: new Date(2026, 11, 6, 15, 45).getTime() }
  await turnEnds($)
  expect(w.logs.filter(l => /Handoff saved/.test(l))).toHaveLength(1)
  await turnEnds($)
  expect(w.logs.filter(l => /Handoff saved/.test(l))).toHaveLength(1)
})

test('a turn with no /handoff asked says nothing about handoffs (harm: noise on every turn)', async ($, on) => {
  const w = world(on, 'say-it-once-lead')
  await turnEnds($)
  expect(w.logs.some(l => /handoff/i.test(l))).toBe(false)
})
