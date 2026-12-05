import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const usage = (on: On, tokens: number) =>
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 1_000_000, percent: Math.round(tokens / 10_000) }, rateLimits: [] } }))

const bash = (on: On) => {
  on('session.id', () => ({ value: 'sess-1' }))
  on('tool.call', { tool: 'Bash' }, () => ({ result: { stdout: 'ok' } }))
}

// The 50/65/70 range (decision 0002): a notice at 50%, the agent picks a safe point until 65%, a hard stop at 70%.
// Each test names the harm it guards against.
const climb = (on: On) => {
  const s = { tokens: 0 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: s.tokens, window: 1_000_000, percent: Math.round(s.tokens / 10_000) }, rateLimits: [] } }))
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ deny: 'ENOENT' }))
  return s
}
const at = async ($: any, s: { tokens: number }, percent: number) => {
  s.tokens = percent * 10_000
  return (await $.tool.call({ tool: 'Bash', command: 'ls' })).context?.[0] as string | undefined
}

test('below 50% the agent is left alone (harm: noise while there is room)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  expect(await at($, s, 49)).toBeUndefined()
})

test('at 50% the agent is told the fill, the path, the outline and that it picks the moment (harm: a handoff mid-edit)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  const note = await at($, s, 50)
  expect(note).toMatch(/50% full/)
  expect(note).toMatch(/\/h\/\.claude\/say-it-once\/sess-1\.md/)
  expect(note).toMatch(/safe point/)
  expect(note).toMatch(/65%/)
  expect(note).toMatch(/skills\/write-handoff\/SKILL\.md/)
  expect(note).not.toMatch(/hard stop/i)
})

test('between 50% and 65% one short notice per 5% step, none in between (harm: a note on every tool call)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  await at($, s, 50)
  expect(await at($, s, 53)).toBeUndefined()
  const n55 = await at($, s, 55)
  expect(n55).toMatch(/55% full/)
  expect(n55).not.toMatch(/skills\/write-handoff\/SKILL\.md/)
  expect(await at($, s, 57)).toBeUndefined()
  expect(await at($, s, 60)).toMatch(/60% full/)
})

test('at 65% the free choice ends: finish the step, then write it (harm: drifting into the hard stop)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  await at($, s, 50)
  const n65 = await at($, s, 65)
  expect(n65).toMatch(/65% full/)
  expect(n65).toMatch(/free choice has ended/)
})

test('at 70% the hard stop asks for the handoff now, once (harm: Claude Code compacting first)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  await at($, s, 50)
  const n70 = await at($, s, 70)
  expect(n70).toMatch(/70% full/)
  expect(n70).toMatch(/hard stop/i)
  expect(n70).toMatch(/skills\/write-handoff\/SKILL\.md/)
  expect(await at($, s, 72)).toBeUndefined()
})

test('a handoff written in the free range is found and compacted (harm: the agent\'s own choice ignored)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  const s = { tokens: 550_000, isOnDisk: false }
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: s.tokens, window: 1_000_000, percent: 55 }, rateLimits: [] } }))
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => (s.isOnDisk ? { value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } } : { deny: 'ENOENT' }))
  const compactions: (string | undefined)[] = []
  on('session.compact', (_, e) => {
    compactions.push(e.instructions)
    return { messages: [{ role: 'user' as const, text: 'summary', toolUses: [] }] }
  })
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  s.isOnDisk = true
  const found = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(found.context?.[0]).toMatch(/Handoff found/)
  await $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.advance(800)
  expect(compactions).toHaveLength(1)
})

test('the three marks are settings (harm: numbers fixed in code)', { options: { noticePercent: 30, pickUntilPercent: 40, hardPercent: 45 } }, async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  expect(await at($, s, 29)).toBeUndefined()
  expect(await at($, s, 30)).toMatch(/30% full/)
  expect(await at($, s, 40)).toMatch(/free choice has ended/)
  expect(await at($, s, 45)).toMatch(/hard stop/i)
})

test('asks for a handoff once, at a path outside the repo (harm: the same ask on every tool call, or a handoff written into the project)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('fs.stat', () => ({ deny: 'ENOENT' }))
  const first = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(first.context?.[0]).toMatch(/85% full/)
  expect(first.context?.[0]).toMatch(/\/h\/\.claude\/say-it-once\/.+\.md/)
  const second = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(second.context).toBeUndefined()
})

test('a subagent call is left alone (harm: a subagent\'s work counted as the main chat\'s)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 900_000)
  bash(on)
  const ran = await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'sub-1' })
  expect(ran.context).toBeUndefined()
})

test('handoff written, turn ends: compacts, then sends the resume prompt (harm: a handoff written but never used)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  let isOnDisk = false
  on('fs.stat', () => {
    if (!isOnDisk) return { deny: 'ENOENT' }
    return { value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }
  })
  const compactions: (string | undefined)[] = []
  on('session.compact', (_, e) => {
    compactions.push(e.instructions)
    return { messages: [{ role: 'user' as const, text: 'summary', toolUses: [] }] }
  })
  on('turn.complete', () => ({ text: '' }))
  on('ui.log', () => ({ value: undefined }))
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  isOnDisk = true
  const found = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(found.context?.[0]).toMatch(/Handoff found/)

  await $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(compactions).toHaveLength(0)
  await clock.advance(800)
  expect(compactions).toHaveLength(1)
  expect(compactions[0]).toMatch(/\/h\/\.claude\/say-it-once\//)
  expect(prompts).toHaveLength(1)
  expect(prompts[0]).toMatch(/Read your handoff at \/h\/\.claude\/say-it-once\//)
})

test('a compaction with no handoff gets a record of the tool work (harm: the agent resumes blind)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 100_000)
  const summary = { role: 'user' as const, text: 'summary', toolUses: [], handle: 's' }
  on('session.compact', () => ({ messages: [summary] }))
  const done = await $.session.compact({
    trigger: 'auto',
    messages: [
      {
        role: 'assistant',
        text: '',
        toolUses: [
          { tool_use_id: 'a', tool: 'Edit', input: { file_path: '/repo/src/a.ts' } },
          { tool_use_id: 'b', tool: 'Bash', input: { command: 'npm test' } },
        ],
      },
    ],
  })
  expect(done.messages).toHaveLength(2)
  expect(done.messages?.[0]).toEqual(summary)
  expect(done.messages?.[1]?.text).toMatch(/\/repo\/src\/a\.ts/)
  expect(done.messages?.[1]?.text).toMatch(/npm test/)
})

test('a threshold compaction after the handoff points at it (harm: the handoff not read after compaction)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('session.compact', () => ({ messages: [{ role: 'user' as const, text: 'summary', toolUses: [] }] }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const done = await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'go', toolUses: [] }] })
  expect(done.messages?.[1]?.text).toMatch(/resume handoff is at \/h\/\.claude\/say-it-once\//)
})

test('turn ends with the handoff missing: asks once more as a prompt (harm: compacting with no handoff)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('fs.stat', () => ({ deny: 'ENOENT' }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.log', () => ({ value: undefined }))
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const ended = { answer: 'Done.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' as const }
  await $.turn.complete(ended)
  await clock.advance(800)
  expect(prompts).toHaveLength(1)
  expect(prompts[0]).toMatch(/still missing/)
  await $.turn.complete({ ...ended, turnId: 't2' })
  await clock.advance(800)
  expect(prompts).toHaveLength(1)
})

test('work after the handoff: told every ten calls to update it and end the turn (harm: a handoff that misses later work)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const found = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(found.context?.[0]).toMatch(/Handoff found/)
  for (let i = 1; i < 10; i += 1) expect((await $.tool.call({ tool: 'Bash', command: 'ls' })).context).toBeUndefined()
  const tenth = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(tenth.context?.[0]).toMatch(/10 tool calls since writing the handoff/)
})

test('a threshold compaction after later work says the handoff is stale and lists that work (harm: later work forgotten after compaction)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('session.compact', () => ({ messages: [{ role: 'user' as const, text: 'summary', toolUses: [] }] }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'npm run build' })
  const done = await $.session.compact({
    trigger: 'auto',
    messages: [
      {
        role: 'assistant',
        text: '',
        toolUses: [
          { tool_use_id: 'a', tool: 'Bash', input: { command: 'old command' } },
          { tool_use_id: 'b', tool: 'Bash', input: { command: 'npm run build' } },
        ],
      },
    ],
  })
  const note = done.messages?.[1]?.text ?? ''
  expect(note).toMatch(/predates your last 1 tool calls/)
  expect(note).toMatch(/npm run build/)
  expect(note.includes('old command')).toBe(false)
})

const summary = { role: 'user' as const, text: 'summary', toolUses: [] }
const work = [{ role: 'user' as const, text: 'go', toolUses: [] }]

test('a typed /compact with no handoff asks for one, then compacts once it is written (harm: a person\'s /compact losing the context)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  usage(on, 300_000)
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: '' }))
  let isOnDisk = false
  on('fs.stat', () => (isOnDisk ? { value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } } : { deny: 'ENOENT' }))
  const compactions: (string | undefined)[] = []
  on('session.compact', (_, e) => {
    compactions.push(e.instructions)
    return { messages: [summary] }
  })
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })

  const held = await $.session.compact({ trigger: 'manual', messages: work })
  expect(held.skip).toMatch(/\/compact now/)
  expect(compactions).toHaveLength(0)
  await clock.advance(600)
  expect(prompts[0]).toMatch(/A \/compact command arrived for this session\./)
  expect(prompts[0]).toMatch(/cannot tell whether the user typed it/)
  expect(prompts[0]).toMatch(/\/h\/\.claude\/say-it-once\/sess-1\.md/)

  isOnDisk = true
  await $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.advance(800)
  expect(compactions).toHaveLength(1)
  expect(compactions[0]).toMatch(/A resume handoff was just written to/)
  expect(prompts[1]).toMatch(/Read your handoff/)
})

test('/compact now compacts at once and keeps what follows as the instructions (harm: no way to compact at once)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 300_000)
  bash(on)
  const compactions: (string | undefined)[] = []
  on('session.compact', (_, e) => {
    compactions.push(e.instructions)
    return { messages: [summary] }
  })
  const done = await $.session.compact({ trigger: 'manual', instructions: 'now keep the API notes', messages: work })
  expect(done.messages).toBeDefined()
  expect(compactions).toEqual(['keep the API notes'])
  await $.session.compact({ trigger: 'manual', instructions: 'now', messages: work })
  expect(compactions[1]).toBeUndefined()
})

test('a typed /compact after the handoff was written compacts and points at it (harm: the handoff not read after compaction)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('session.compact', () => ({ messages: [summary] }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const done = await $.session.compact({ trigger: 'manual', messages: work })
  expect(done.messages?.[1]?.text).toMatch(/resume handoff is at/)
})

// A threshold compaction, then the fill drops to 6%: the setup for a stray /compact right after it.
const afterCompaction = async ($: any, on: On) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  let tokens = 850_000
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 1_000_000, percent: Math.round(tokens / 10_000) }, rateLimits: [] } }))
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  const compactions: (string | undefined)[] = []
  on('session.compact', (_, e) => {
    compactions.push(e.instructions)
    return { messages: [summary] }
  })
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.session.compact({ trigger: 'manual', messages: work })
  tokens = 60_000
  return { clock, compactions, prompts }
}

test('a bare /compact right after a compaction, with the context nearly empty, is ignored (harm: a stray /compact asking for a needless handoff)', async ($, on) => {
  const { compactions, prompts } = await afterCompaction($, on)
  const stray = await $.session.compact({ trigger: 'manual', messages: work })
  expect(stray.skip).toMatch(/ignored a \/compact right after a compaction/)
  expect(compactions).toHaveLength(1)
  expect(prompts).toHaveLength(0)
})

test('a bare /compact long after a compaction still asks for a handoff (harm: the stray guard swallowing a real /compact)', async ($, on) => {
  const { clock, prompts } = await afterCompaction($, on)
  await clock.advance(16 * 60 * 1000)
  const typed = await $.session.compact({ trigger: 'manual', messages: work })
  expect(typed.skip).toMatch(/Compaction postponed until the handoff is written/)
  await clock.advance(600)
  expect(prompts.some(p => /A \/compact command arrived/.test(p))).toBe(true)
})

test('a /compact with instructions right after a compaction asks for a handoff, without saying the user typed it (harm: claiming the user asked when the mod cannot tell)', async ($, on) => {
  const { clock, prompts } = await afterCompaction($, on)
  const typed = await $.session.compact({ trigger: 'manual', instructions: 'keep the API notes', messages: work })
  expect(typed.skip).toMatch(/Compaction postponed until the handoff is written/)
  await clock.advance(600)
  expect(prompts.some(p => /A \/compact command arrived for this session, with these instructions for it: "keep the API notes"\. The mod cannot tell/.test(p))).toBe(true)
  expect(prompts.some(p => /The user asked/.test(p))).toBe(false)
})

test('/compact now still compacts right after a compaction (harm: no way to force a compaction)', async ($, on) => {
  const { compactions } = await afterCompaction($, on)
  const done = await $.session.compact({ trigger: 'manual', instructions: 'now', messages: work })
  expect(done.messages).toBeDefined()
  expect(compactions).toHaveLength(2)
})

const compactWith = async ($: any, on: On, args: Record<string, unknown>) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('session.compact', () => ({ messages: [summary] }))
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.session.compact({ messages: work, ...args })
  await clock.advance(800)
  return prompts
}

test('a compaction the mod did not start sends no prompt of its own (harm: an unasked prompt that the agent answers)', async ($, on) => {
  const prompts = await compactWith($, on, { trigger: 'manual', instructions: 'now' })
  expect(prompts).toHaveLength(0)
})

// A typed /compact arrives as command.run. Since Claude Code 2.1.301 that is the only event the mod sees for it:
// the built-in cc-plugin-sec-default hands session.compact past user plugins.
const person = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
const sdk = { ...person, origin: { kind: 'sdk' as const } }
const toolWork = [
  { role: 'user' as const, text: 'go', toolUses: [] },
  {
    role: 'assistant' as const,
    text: '',
    toolUses: [
      { tool_use_id: 'a', tool: 'Edit', input: { file_path: '/repo/src/a.ts' } },
      { tool_use_id: 'b', tool: 'Bash', input: { command: 'npm test' } },
    ],
  },
]

// The engine's /compact, as the real one runs it: through session.compact (or past it, as the built-in
// cc-plugin-sec-default makes it in interactive sessions), reporting "Compacted · ..." or "Not compacted · ...".
type TypedOptions = {
  tokens?: number
  isOnDisk?: boolean
  isRefused?: boolean
  isBypassed?: boolean
  isSkippedBelow?: boolean
  coreContext?: string[]
  coreText?: string
  isUnreadable?: boolean
}
const typedSession = ($: any, on: On, opts: TypedOptions = {}) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  const s = { tokens: opts.tokens ?? 300_000, isOnDisk: opts.isOnDisk ?? false, ran: [] as string[], inner: [] as any[], prompts: [] as string[], messages: toolWork as any[] }
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: s.tokens, window: 1_000_000, percent: Math.round(s.tokens / 10_000) }, rateLimits: [] } }))
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: '' }))
  const file = { value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }
  on('fs.stat', () => (s.isOnDisk ? file : { deny: 'ENOENT' }))
  on('session.messages', () => (opts.isUnreadable ? { deny: 'unreadable' } : { value: s.messages }))
  on('session.compact', () => (opts.isSkippedBelow ? { skip: 'a PreCompact hook blocked it' } : { messages: [summary] }))
  const compacted = () => ({ text: opts.coreText ?? 'Compacted · 1,000 → 100 tokens', ...(opts.coreContext === undefined ? {} : { context: opts.coreContext }) })
  on('command.run', { command: 'compact' }, async (_, e) => {
    s.ran.push(e.args)
    if (opts.isRefused) return { text: 'Not compacted · not enough messages to compact' }
    if (opts.isBypassed) {
      // No session.compact reaches the mod, and the summary is as many rows as before.
      s.messages = [summary, { role: 'user' as const, text: 'kept', toolUses: [] }]
      return compacted()
    }
    const inner = await $.session.compact({ trigger: 'manual', instructions: e.args === '' ? undefined : e.args, messages: s.messages })
    s.inner.push(inner)
    if (inner.skip !== undefined) return { text: `Not compacted · ${inner.skip}` }
    s.messages = inner.messages
    return compacted()
  })
  on('prompt.submit', (_, e) => {
    s.prompts.push(e.text)
    return { text: e.text }
  })
  return { clock, s }
}

test('a /compact typed at the prompt with no handoff is postponed, asked for, then compacted (harm: a person\'s /compact losing the context)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  const held = await $.command.run({ command: 'compact', args: '', ...person })
  expect(held.text).toMatch(/Compaction postponed until the handoff is written/)
  expect(held.text).toMatch(/\/compact now/)
  expect(s.ran).toHaveLength(0)
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/The user asked to compact this session\./)
  expect(/cannot tell/.test(s.prompts[0] ?? '')).toBe(false)
  expect(s.prompts[0]).toMatch(/\/h\/\.claude\/say-it-once\/sess-1\.md/)

  s.isOnDisk = true
  await $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.advance(800)
  expect(s.prompts[1]).toMatch(/Read your handoff/)
})

test('a bare /compact from the SDK is postponed too, without saying the user typed it (harm: claiming the user asked when the mod cannot tell)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  const held = await $.command.run({ command: 'compact', args: '', ...sdk })
  expect(held.text).toMatch(/postponed/)
  expect(s.ran).toHaveLength(0)
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/A \/compact command arrived for this session\./)
  expect(s.prompts[0]).toMatch(/cannot tell whether the user typed it/)
  expect(s.prompts[0]).toMatch(/looks spurious/)
})

test('a typed /compact with instructions is postponed and the instructions passed on as the user\'s (harm: the person\'s instructions lost)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  const held = await $.command.run({ command: 'compact', args: 'keep the API notes', ...person })
  expect(held.text).toMatch(/postponed/)
  expect(s.ran).toHaveLength(0)
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/The user asked to compact this session, with these instructions for it: "keep the API notes"/)
})

test('a /compact with instructions from the SDK passes them on, hedged (harm: instructions lost, or wrongly said to be the user\'s)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  await $.command.run({ command: 'compact', args: 'keep the API notes', ...sdk })
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/A \/compact command arrived for this session, with these instructions for it: "keep the API notes"\. The mod cannot tell/)
  expect(/looks spurious/.test(s.prompts[0] ?? '')).toBe(false)
})

test('a typed /compact now compacts once, with what follows "now" as the instructions and a record of the tool work (harm: compacting twice, or losing the instructions)', async ($, on) => {
  const { s } = typedSession($, on)
  const done = await $.command.run({ command: 'compact', args: 'now keep the API notes', ...person })
  expect(s.ran).toEqual(['keep the API notes'])
  // session.compact fires inside the command: it must not decide the same compaction again.
  expect(s.inner[0]?.skip).toBeUndefined()
  expect(s.inner[0]?.messages).toEqual([summary])
  expect(done.text).toMatch(/^Compacted/)
  expect(done.context).toHaveLength(1)
  expect(done.context?.[0]).toMatch(/before a handoff was written/)
  expect(done.context?.[0]).toMatch(/\/repo\/src\/a\.ts/)
  expect(done.context?.[0]).toMatch(/npm test/)
})

test('a bare typed /compact now passes no instructions (harm: the word "now" sent as instructions)', async ($, on) => {
  const { s } = typedSession($, on)
  await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(s.ran).toEqual([''])
})

test('a typed /compact with the handoff on disk compacts and points at it (harm: the handoff not read after compaction)', async ($, on) => {
  const { s } = typedSession($, on, { tokens: 850_000, isOnDisk: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const done = await $.command.run({ command: 'compact', args: '', ...person })
  expect(s.ran).toEqual([''])
  expect(s.inner[0]?.skip).toBeUndefined()
  expect(done.context?.[0]).toMatch(/resume handoff is at \/h\/\.claude\/say-it-once\//)
})

// A typed compaction with the handoff on disk, then the fill drops to 6%: the setup for a stray /compact.
const afterTyped = async ($: any, on: On) => {
  const session = typedSession($, on, { tokens: 850_000, isOnDisk: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.command.run({ command: 'compact', args: '', ...person })
  session.s.tokens = 60_000
  session.s.isOnDisk = false
  return session
}

test('a bare typed /compact right after a compaction, with the context nearly empty, is ignored (harm: a stray /compact asking for a needless handoff)', async ($, on) => {
  const { clock, s } = await afterTyped($, on)
  const stray = await $.command.run({ command: 'compact', args: '', ...person })
  expect(stray.text).toMatch(/Ignored a \/compact right after a compaction/)
  expect(s.ran).toHaveLength(1)
  await clock.advance(600)
  expect(s.prompts).toHaveLength(0)
})

test('a bare typed /compact long after a compaction is postponed again (harm: the stray guard swallowing a real /compact)', async ($, on) => {
  const { clock, s } = await afterTyped($, on)
  await clock.advance(16 * 60 * 1000)
  const typed = await $.command.run({ command: 'compact', args: '', ...person })
  expect(typed.text).toMatch(/postponed/)
  expect(s.ran).toHaveLength(1)
})

test('right after a compaction, a typed /compact with instructions is postponed and /compact now compacts (harm: instructions or a forced compaction swallowed by the stray guard)', async ($, on) => {
  const { s } = await afterTyped($, on)
  const typed = await $.command.run({ command: 'compact', args: 'keep the API notes', ...person })
  expect(typed.text).toMatch(/postponed/)
  await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(s.ran).toHaveLength(2)
})

// What compactAndResume sends through the command in a headless seat (the mocks cannot make $.session.compact
// reject, so the fallback itself is checked in a real session).
test('the mod\'s own /compact, as its headless fallback sends it, goes straight through (harm: the mod blocking its own compaction)', async ($, on) => {
  const { s } = typedSession($, on, { tokens: 850_000, isOnDisk: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  const args = 'A resume handoff was just written to /h/.claude/say-it-once/sess-1.md. Keep that path in the summary.'
  const done = await $.command.run({ command: 'compact', args, ...person, origin: { kind: 'plugin' as const, name: 'handoff' } })
  expect(s.ran).toEqual([args])
  expect(s.inner[0]?.skip).toBeUndefined()
  expect(s.inner[0]?.messages).toEqual([summary])
  expect(done.context).toBeUndefined()
})

test('a typed /compact now that does not compact leaves no note (harm: a note about a compaction that did not happen)', async ($, on) => {
  const { s } = typedSession($, on, { isRefused: true })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(s.ran).toEqual([''])
  expect(done.context).toBeUndefined()
})

test('a typed /compact now sends no prompt of its own (harm: an unasked prompt that the agent answers)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  await $.command.run({ command: 'compact', args: 'now', ...person })
  await clock.advance(800)
  expect(s.prompts).toHaveLength(0)
})

test('a typed /compact now with the handoff on disk still points at it, and says what it does not cover (harm: later work forgotten after compaction)', async ($, on) => {
  const { s } = typedSession($, on, { tokens: 850_000, isOnDisk: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(s.ran).toEqual([''])
  expect(done.context?.[0]).toMatch(/resume handoff is at \/h\/\.claude\/say-it-once\//)
  expect(done.context?.[0]).toMatch(/predates your last 1 tool calls/)
})

test('a compaction past session.compact, with as many rows as before, still leaves the note and arms the stray guard (harm: a compaction missed when Claude Code bypasses the mod)', async ($, on) => {
  const { s } = typedSession($, on, { isBypassed: true })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(done.context?.[0]).toMatch(/before a handoff was written/)
  s.tokens = 60_000
  const stray = await $.command.run({ command: 'compact', args: '', ...person })
  expect(stray.text).toMatch(/Ignored a \/compact right after a compaction/)
})

test('a typed /compact now that a hook further down skips leaves no note (harm: a note about a compaction that did not happen)', async ($, on) => {
  const { s } = typedSession($, on, { isSkippedBelow: true })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(s.inner[0]?.skip).toMatch(/PreCompact/)
  expect(done.text).toMatch(/^Not compacted/)
  expect(done.context).toBeUndefined()
})

test('the command\'s own context is kept ahead of the note (harm: another plugin\'s context dropped)', async ($, on) => {
  typedSession($, on, { coreContext: ['core note'] })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(done.context).toHaveLength(2)
  expect(done.context?.[0]).toBe('core note')
  expect(done.context?.[1]).toMatch(/before a handoff was written/)
})

test('after the mod\'s own /compact, a typed one is the person\'s again, and the marker typed by hand is not the mod\'s (harm: a person\'s /compact taken for the mod\'s own)', async ($, on) => {
  const { s } = typedSession($, on)
  const args = 'A resume handoff was just written to /h/.claude/say-it-once/sess-1.md. Keep that path in the summary.'
  await $.command.run({ command: 'compact', args, ...person, origin: { kind: 'plugin' as const, name: 'handoff' } })
  expect(s.ran).toHaveLength(1)
  const typed = await $.command.run({ command: 'compact', args: '', ...person })
  expect(typed.text).toMatch(/postponed/)
  const forged = await $.command.run({ command: 'compact', args, ...person })
  expect(forged.text).toMatch(/postponed/)
  expect(s.ran).toHaveLength(1)
})

test('a subagent\'s or a precompute compaction passes through untouched (harm: the main chat\'s state changed by a subagent)', async ($, on) => {
  const { clock, s } = typedSession($, on, { tokens: 850_000 })
  const pre = await $.session.compact({ trigger: 'precompute', messages: work })
  expect(pre.messages).toEqual([summary])
  const sub = await $.session.compact({ trigger: 'manual', agentId: 'sub-1', messages: work })
  expect(sub.messages).toEqual([summary])
  await clock.advance(800)
  expect(s.prompts).toHaveLength(0)
})

test('a routed compaction counts by session.compact\'s result alone, and the next refused one does not (harm: a refused compaction counted as done)', async ($, on) => {
  const opts: TypedOptions = { coreText: '' }
  const { s } = typedSession($, on, opts)
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(done.context?.[0]).toMatch(/before a handoff was written/)
  opts.isRefused = true
  s.tokens = 60_000
  const refused = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(refused.context).toBeUndefined()
})

test('a typed /compact now whose transcript cannot be read still compacts and arms the stray guard (harm: an unreadable transcript blocking compaction)', async ($, on) => {
  const { s } = typedSession($, on, { isUnreadable: true, isBypassed: true })
  const done = await $.command.run({ command: 'compact', args: 'now', ...person })
  expect(done.text).toMatch(/^Compacted/)
  expect(done.context).toBeUndefined()
  s.tokens = 60_000
  const stray = await $.command.run({ command: 'compact', args: '', ...person })
  expect(stray.text).toMatch(/Ignored a \/compact right after a compaction/)
})

test('with autoCompact off, a held /compact tells the user to type it again (harm: a /compact held forever)', { options: { autoCompact: false } }, async ($, on) => {
  const { clock, s } = typedSession($, on)
  const held = await $.command.run({ command: 'compact', args: '', ...person })
  expect(held.text).toMatch(/type \/compact again once it is ready/)
  expect(/by itself/.test(held.text ?? '')).toBe(false)
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/tell the user it is ready so they can compact, then wait/)
})

test('a /compact from a build that leaves out origin is held, without saying the user typed it (harm: claiming the user asked when the mod cannot tell)', async ($, on) => {
  const { clock, s } = typedSession($, on)
  const held = await $.command.run({ command: 'compact', args: '', presentation: person.presentation } as any)
  expect(held.text).toMatch(/Compaction postponed/)
  expect(s.ran).toHaveLength(0)
  await clock.advance(600)
  expect(s.prompts[0]).toMatch(/cannot tell whether the user typed it/)
})

// The other half, a marker with no origin while the mod's headless fallback is pending, needs $.session.compact to
// reject as headless, which the mocks cannot do: the bottom hook's error names its event.
test('a marker with no origin is not the mod\'s own while no fallback of its is pending (harm: a hand-typed marker skipping the handoff)', async ($, on) => {
  const { s } = typedSession($, on)
  const args = 'A resume handoff was just written to /h/.claude/say-it-once/sess-1.md. Keep that path in the summary.'
  const held = await $.command.run({ command: 'compact', args, presentation: person.presentation } as any)
  expect(held.text).toMatch(/Compaction postponed/)
  expect(s.ran).toHaveLength(0)
})


// Piece 2b, the mods check: the mod marks each session alive, so hooks/mod-check.sh stays quiet.
test('the mod marks its session alive at start (harm: a false "mod did not load" warning)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  on('session.id', () => ({ value: 'sess-1' }))
  const written: string[] = []
  on('fs.write', (_, e) => {
    written.push(e.path)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/repo', surface: null, isInteractive: false })
  expect(written).toContain('/h/.claude/say-it-once/run/sess-1.alive')
})

// Fixes from the fresh review (2026-11-30).

// Real-session fixes (2026-12-01): Claude Code's security mod passes SessionStart, UserPromptSubmit and prompt.compose
// over user mods, so those jobs are plain hooks (tests/test_after_start.sh) that read the marks the mod writes.
const marksOf = (on: On) => {
  const written: string[] = []
  on('fs.write', (_, e) => {
    written.push(e.path)
    return { value: undefined }
  })
  return written
}

test('the mod marks the start of its run, for the safety net (harm: yesterday\'s handoff pointed at after a restart)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  on('session.id', () => ({ value: 'sess-1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: undefined }) as any)
  const written = marksOf(on)
  await $.session.start({ cwd: '/repo', surface: null, isInteractive: true })
  expect(written).toContain('/h/.claude/say-it-once/run/sess-1.started')
})

test('the mod marks its own compaction and its note, so the safety net adds no second pointer (harm: the same note twice)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  usage(on, 850_000)
  bash(on)
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('ui.log', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const order: string[] = []
  on('fs.write', (_, e) => {
    order.push(e.path)
    return { value: undefined }
  })
  on('session.compact', () => {
    order.push('compact')
    return { messages: [summary] }
  })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await $.turn.complete({ answer: 'Handoff written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.advance(800)
  const noted = order.indexOf('/h/.claude/say-it-once/run/sess-1.noted')
  expect(noted).toBeGreaterThanOrEqual(0)
  expect(noted).toBeLessThan(order.indexOf('compact'))
  expect(order).toContain('/h/.claude/say-it-once/run/sess-1.compacted')
})

test('a chat emptied by a compaction the mod did not see starts the range again, with no second compaction (harm: compacting twice, or notices skipped)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  const clock = mock.clock(on, { now: 5000 })
  const s = { tokens: 550_000 }
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: s.tokens, window: 1_000_000, percent: Math.round(s.tokens / 10_000) }, rateLimits: [] } }))
  bash(on)
  on('ui.log', () => ({ value: undefined }))
  on('fs.stat', () => ({ value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } }))
  on('fs.write', () => ({ value: undefined }))
  const compactions: string[] = []
  on('session.compact', () => {
    compactions.push('c')
    return { messages: [summary] }
  })
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  s.tokens = 50_000
  await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  await clock.advance(800)
  expect(compactions).toHaveLength(0)
  s.tokens = 500_000
  const again = await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(again.context?.[0]).toMatch(/skills\/write-handoff\/SKILL\.md/)
})

test('a /clear starts the range again (harm: steps skipped after /clear)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const s = climb(on)
  on('fs.write', () => ({ value: undefined }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await at($, s, 50)
  await at($, s, 60)
  await $.session.end({ reason: 'clear', sessionId: 'sess-1' } as any)
  expect(await at($, s, 50)).toMatch(/skills\/write-handoff\/SKILL\.md/)
})

test('a /clear leaves the "cleared" mark for the mods check (harm: a false "mod did not load" after /clear)', async ($, on) => {
  mock.env(on, { HOME: '/h' })
  mock.clock(on, { now: 5000 })
  const written = marksOf(on)
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.session.end({ reason: 'clear', sessionId: 'sess-1' } as any)
  expect(written).toContain('/h/.claude/say-it-once/run/cleared')
})
