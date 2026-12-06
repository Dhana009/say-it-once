import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { exchanges } from './side-sessions'

// Piece 3: /side <topic> opens a named side session in a new terminal that already knows this chat
// (decisions 0003 and 0005). Each test names the harm it guards against.

const say = (role: 'user' | 'assistant', text: string, extra: Record<string, unknown> = {}) => ({ role, text, toolUses: [], ...extra }) as any
const chat = (count: number) =>
  Array.from({ length: count }, (_, i) => [say('user', `question ${i + 1}`), say('assistant', `answer ${i + 1}`)]).flat()

test('an exchange is the person\'s message and the whole reply, tool steps included (harm: a reply cut in half)', () => {
  const messages = [
    say('user', 'fix the bug'),
    say('assistant', 'looking', { toolUses: [{ tool_use_id: 'a', tool: 'Edit', input: { file_path: '/repo/a.ts' } }] }),
    say('user', '', { toolResults: [{ tool_use_id: 'a', text: 'ok', isError: false }] }),
    say('assistant', 'fixed it'),
  ]
  const text = exchanges(messages, 10)
  expect(text).toMatch(/fix the bug/)
  expect(text).toMatch(/looking[\s\S]*Edit \/repo\/a\.ts[\s\S]*fixed it/)
  expect(text.match(/### Exchange/g)).toHaveLength(1)
})

test('only the last N exchanges are kept, word for word (harm: a brief too long to read, or missing the latest)', () => {
  const text = exchanges(chat(12), 10)
  expect(text).not.toMatch(/question 2\b/)
  expect(text).toMatch(/question 3\b[\s\S]*answer 12\b/)
  expect(text.match(/### Exchange/g)).toHaveLength(10)
})

type World = { prompts: string[]; contexts: (readonly string[] | undefined)[]; written: Record<string, string>; runs: string[][]; platform: string; clock: any; id: string }
let lastWorld: World | undefined
const world = (on: On, opts: { title?: string; env?: Record<string, string>; platform?: string; files?: Record<string, string>; id?: string } = {}) => {
  const w: World = { prompts: [], contexts: [], written: { ...(opts.files ?? {}) }, runs: [], platform: opts.platform ?? 'macos', clock: undefined, id: opts.id ?? 'root-1234567' }
  mock.env(on, { HOME: '/h', ...(opts.env ?? {}) })
  w.clock = mock.clock(on, { now: 5000 })
  on('session.id', () => ({ value: w.id }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/root.jsonl', platform: w.platform } as any }))
  on('session.messages', () => ({ value: chat(12) }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: undefined }) as any)
  on('fs.write', (_, e) => {
    w.written[e.path] = e.text
    return { value: undefined }
  })
  on('fs.read', (_, e) => (e.path in w.written ? { value: w.written[e.path] as string } : { deny: 'ENOENT' }))
  on('process.run', (_, e) => {
    w.runs.push([...e.argv])
    const stdout = e.argv[0] === 'orca' ? JSON.stringify({ ok: true, result: { terminal: { handle: 'term_side', tabId: 'tab-2' } } }) : ''
    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('prompt.submit', (_, e) => {
    w.prompts.push(e.text)
    w.contexts.push(e.context)
    return { text: e.text }
  })
  lastWorld = w
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 100_000, window: 1_000_000, percent: 10 }, rateLimits: [] } }))
  return w
}
const person = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
// note-title.sh saves the session's /rename title; the mod reads it at /side.
const named = async (_$: any, title: string) => {
  lastWorld!.written[`/h/.claude/say-it-once/run/${lastWorld!.id}.title`] = title
}
const side = ($: any, args: string) => $.command.run({ command: 'side', args, ...person })

test('/side with no topic says how to use it (harm: an unnamed side session)', async ($, on) => {
  world(on)
  const done = await side($, '')
  expect(done.text).toMatch(/\/side <topic>/)
})

test('/side in a session with no name names it from the first message and goes on (harm: being stopped to /rename first)', async ($, on) => {
  const w = world(on)
  const done = await side($, 'thresholds')
  expect(done.text).toMatch(/now "question 1"/)
  expect(done.text).toMatch(/question 1 › 1 thresholds/)
  expect(w.runs).toHaveLength(1)
  expect(JSON.parse(w.written['/h/.claude/say-it-once/sessions/root-1234567.json'] ?? '{}').name).toBe('question 1')
})

test('/side sees a /rename made just before it, from the transcript (harm: restarting the session to use a new name)', async ($, on) => {
  const w = world(on, { files: { '/t/root.jsonl': '{"type":"custom-title","customTitle":"old","sessionId":"x"}\n{"type":"custom-title","customTitle":"plan \\"b\\"","sessionId":"x"}\n' } })
  await named($, 'stale')
  const done = await side($, 'thresholds')
  expect(done.text).toMatch(/plan "b" › 1 thresholds/)
  expect(done.text).not.toMatch(/no name/)
  expect(w.runs).toHaveLength(1)
})

test('/side opens a Terminal window running claude -n "<root> › 1 <topic>" with the brief (harm: explaining again)', async ($, on) => {
  const w = world(on)
  await named($, 'plugin')
  const done = await side($, 'thresholds')
  expect(done.text).toMatch(/plugin › 1 thresholds/)
  const brief = w.written['/h/.claude/say-it-once/briefs/root-123-1.md']
  expect(brief).toMatch(/\/t\/root\.jsonl/)
  expect(brief).toMatch(/question 12/)
  expect(brief).not.toMatch(/question 2\b/)
  expect(w.runs).toHaveLength(1)
  const script = w.runs[0]!.join(' ')
  expect(w.runs[0]![0]).toBe('osascript')
  expect(script).toMatch(/Terminal/)
  expect(script).toMatch(/claude' '-n' 'plugin › 1 thresholds'/)
  expect(script).toMatch(/SAY_IT_ONCE_PARENT='root-1234567'/)
  expect(script).toMatch(/cd '\/repo'/)
})

test('/side leaves the root untouched: no prompt sent to its agent (harm: disturbing the main chat)', async ($, on) => {
  const w = world(on)
  await named($, 'plugin')
  await side($, 'thresholds')
  expect(w.prompts).toHaveLength(0)
})

test('a second /side is numbered 2 (harm: two side sessions with one name)', async ($, on) => {
  const w = world(on)
  await named($, 'plugin')
  await side($, 'thresholds')
  const done = await side($, 'naming')
  expect(done.text).toMatch(/plugin › 2 naming/)
  expect(w.runs[1]!.join(' ')).toMatch(/plugin › 2 naming/)
})

test('iTerm is used when the person runs iTerm (harm: a window in an app they do not use)', async ($, on) => {
  const w = world(on, { env: { TERM_PROGRAM: 'iTerm.app' } })
  await named($, 'plugin')
  await side($, 'thresholds')
  expect(w.runs[0]!.join(' ')).toMatch(/iTerm/)
})

test('off a Mac, /side prints the command to run (harm: nothing happens on Linux)', async ($, on) => {
  const w = world(on, { platform: 'linux' })
  await named($, 'plugin')
  const done = await side($, 'thresholds')
  expect(w.runs).toHaveLength(0)
  expect(done.text).toMatch(/claude' '-n' 'plugin › 1 thresholds'/)
})

test('a side session knows its name and parent, and its own /side nests (harm: a tree that loses its root)', async ($, on) => {
  const w = world(on, { id: 'side-7654321', env: { SAY_IT_ONCE_PARENT: 'root-1234567', SAY_IT_ONCE_NAME: 'plugin › 1 thresholds' } })
  await $.session.start({ cwd: '/repo', surface: null, isInteractive: true })
  const record = JSON.parse(w.written['/h/.claude/say-it-once/sessions/side-7654321.json'] ?? '{}')
  expect(record.parent).toBe('root-1234567')
  const done = await side($, 'numbers')
  expect(done.text).toMatch(/plugin › 1 thresholds › 1 numbers/)
})

// Piece 4: /report-back, only when the person types it (decision 0004). Each test names the harm it guards against.
const inSide = (on: On, extra: { files?: Record<string, string> } = {}) =>
  world(on, {
    id: 'side-7654321',
    files: {
      '/h/.claude/say-it-once/sessions/side-7654321.json': JSON.stringify({ name: 'plugin › 1 thresholds', parent: 'root-1234567' }),
      '/h/.claude/say-it-once/sessions/root-1234567.json': JSON.stringify({ name: 'plugin', opened: 1 }),
      ...(extra.files ?? {}),
    },
  })
const reportBack = ($: any) => $.command.run({ command: 'report-back', args: '', ...person })

test('/report-back outside a side session says it has nowhere to go (harm: a report lost in nowhere)', async ($, on) => {
  const w = world(on)
  const done = await reportBack($)
  expect(done.text).toMatch(/side session opened with \/side/)
  expect(w.prompts).toHaveLength(0)
})

test('/report-back asks the agent for questions, answers and decisions in the user\'s words, at the root\'s inbox (harm: a summary that loses the user\'s words)', async ($, on) => {
  const w = inSide(on)
  const clock = w.clock
  const done = await reportBack($)
  expect(done.text).toMatch(/Writing the report for "plugin"/)
  await clock.advance(600)
  expect(w.prompts).toHaveLength(1)
  expect(w.prompts[0]).toMatch(/\/h\/\.claude\/say-it-once\/inbox\/root-1234567\/side-7654321\.md/)
  expect(w.prompts[0]).toMatch(/in their own words/)
  expect(w.prompts[0]).toMatch(/# Report from "plugin › 1 thresholds"/)
})

test('after the turn, the person is told the report reached the root, or that it was not written (harm: not knowing whether it went)', async ($, on) => {
  const w = inSide(on)
  const clock = w.clock
  let isOnDisk = false
  on('fs.stat', () => (isOnDisk ? { value: { kind: 'file' as const, size: 900, mtimeMs: 6000, isLink: false } } : { deny: 'ENOENT' }))
  const logs: string[] = []
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  on('turn.complete', () => ({ text: '' }))
  await reportBack($)
  await clock.advance(600)
  isOnDisk = true
  await $.turn.complete({ answer: 'Report written.', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(logs.some(l => /Report sent to "plugin"/.test(l))).toBe(true)
  await reportBack($)
  isOnDisk = false
  await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer' })
  expect(logs.some(l => /was not written/.test(l))).toBe(true)
  expect(w.prompts.length).toBeGreaterThan(0)
})

test('the root\'s next message carries a waiting report, once (harm: a report never read, or read twice)', async ($, on) => {
  const box = '/h/.claude/say-it-once/inbox/root-1234567'
  const w = world(on, { files: { [`${box}/side-7654321.md`]: '# Report from "plugin › 1 thresholds"\n1. Questions: ...' } })
  on('fs.list', (_, e) => ({ value: e.path === box ? [{ name: 'side-7654321.md', kind: 'file' as const, size: 50, mtimeMs: 6000, isLink: false }] : [] }))
  const contexts = w.contexts
  await $.prompt.submit({ text: 'next question' } as any)
  await $.prompt.submit({ text: 'another one' } as any)
  expect(contexts[0]?.join('\n')).toMatch(/reported back[\s\S]*Report from "plugin › 1 thresholds"/)
  expect(contexts[1]).toBeUndefined()
  expect(JSON.parse(w.written[`${box}/delivered.json`] ?? '[]')).toEqual(['side-7654321.md@6000'])
})

test('a side session closed without /report-back leaves the root\'s prompts alone (harm: reports nobody asked for)', async ($, on) => {
  const w = world(on)
  on('fs.list', () => ({ value: [] }))
  await $.prompt.submit({ text: 'next question' } as any)
  expect(w.contexts[0]).toBeUndefined()
})

// Fixes from the fresh review (2026-11-30). Each test names the harm it guards against.
const box = '/h/.claude/say-it-once/inbox/root-1234567'
const listing = (on: On, entries: () => { name: string; mtimeMs: number }[]) =>
  on('fs.list', (_, e) => ({ value: e.path === box ? entries().map(x => ({ ...x, kind: 'file' as const, size: 50, isLink: false })) : [] }))

test('a second report from the same side session arrives too (harm: the later report silently lost)', async ($, on) => {
  const w = world(on, { files: { [`${box}/side-7654321.md`]: '# Report from "s"\nfirst' } })
  let mtime = 6000
  listing(on, () => [{ name: 'side-7654321.md', mtimeMs: mtime }])
  await $.prompt.submit({ text: 'one' } as any)
  w.written[`${box}/side-7654321.md`] = '# Report from "s"\nsecond'
  mtime = 9000
  await $.prompt.submit({ text: 'two' } as any)
  expect(w.contexts[0]?.join('\n')).toMatch(/first/)
  expect(w.contexts[1]?.join('\n')).toMatch(/second/)
})

test('a report still empty when read is delivered later, not marked done (harm: a half-written report lost)', async ($, on) => {
  const w = world(on, { files: { [`${box}/side-7654321.md`]: '' } })
  let mtime = 6000
  listing(on, () => [{ name: 'side-7654321.md', mtimeMs: mtime }])
  await $.prompt.submit({ text: 'one' } as any)
  expect(w.contexts[0]).toBeUndefined()
  w.written[`${box}/side-7654321.md`] = '# Report from "s"\nnow written'
  mtime = 7000
  await $.prompt.submit({ text: 'two' } as any)
  expect(w.contexts[1]?.join('\n')).toMatch(/now written/)
})

test('a typed slash command carries no report, and the report waits for a real message (harm: a report that never reaches the model)', async ($, on) => {
  const w = world(on, { files: { [`${box}/side-7654321.md`]: '# Report from "s"\nwaiting' } })
  listing(on, () => [{ name: 'side-7654321.md', mtimeMs: 6000 }])
  await $.prompt.submit({ text: '/side x', command: { name: 'side', args: 'x' } } as any)
  expect(w.contexts[0]).toBeUndefined()
  await $.prompt.submit({ text: 'hello' } as any)
  expect(w.contexts[1]?.join('\n')).toMatch(/waiting/)
})

test('a /rename after the first /side names the next side session (harm: side sessions under an old name)', async ($, on) => {
  world(on)
  await named($, 'plugin')
  await side($, 'a')
  await named($, 'compaction-plugin')
  const done = await side($, 'b')
  expect(done.text).toMatch(/compaction-plugin › 2 b/)
})

test('after /clear the session keeps its name, its count and its waiting reports (harm: the tree broken by /clear)', async ($, on) => {
  const w = world(on, { files: { [`${box}/side-7654321.md`]: '# Report from "s"\nfrom before the clear' } })
  listing(on, () => [{ name: 'side-7654321.md', mtimeMs: 6000 }])
  await $.session.start({ cwd: '/repo', surface: null, isInteractive: true })
  await named($, 'plugin')
  await side($, 'a')
  w.id = 'root-new99999'
  await $.prompt.submit({ text: 'after the clear' } as any)
  delete w.written['/h/.claude/say-it-once/run/root-new99999.title']
  const done = await side($, 'b')
  expect(done.text).toMatch(/plugin › 2 b/)
  // The first message after the clear carries the report from the old id's inbox.
  expect(w.contexts.map(c => c?.join('\n') ?? '').join('\n')).toMatch(/from before the clear/)
})

test('the brief names the root\'s last handoff when there is one (harm: the side session misses the root\'s state)', async ($, on) => {
  const w = world(on)
  on('fs.stat', (_, e) => (e.path === '/h/.claude/say-it-once/root-1234567.md' ? { value: { kind: 'file' as const, size: 4000, mtimeMs: 6000, isLink: false } } : { deny: 'ENOENT' }))
  await named($, 'plugin')
  await side($, 'a')
  expect(w.written['/h/.claude/say-it-once/briefs/root-123-1.md']).toMatch(/\/h\/\.claude\/say-it-once\/root-1234567\.md/)
})

test('one huge exchange is cut to the cap (harm: a brief too big to read)', () => {
  const huge = [say('user', 'q'), say('assistant', 'x'.repeat(200_000))]
  expect(exchanges(huge, 10, 60_000).length).toBeLessThanOrEqual(60_200)
})

test('the side session runs on the same Claude setup and plugin folders as its root (harm: a side session logged out, or without say-it-once)', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CONFIG_DIR: '/p/home', CLAUDE_CODE_PLUGIN_DIRS: '/p/plugins' } })
  await named($, 'plugin')
  await side($, 'a')
  const script = w.runs[0]!.join(' ')
  expect(script).toMatch(/CLAUDE_CONFIG_DIR='\/p\/home'/)
  expect(script).toMatch(/CLAUDE_CODE_PLUGIN_DIRS='\/p\/plugins'/)
})

test('in Orca, /side opens a named Orca tab and leaves the root\'s tab open (harm: /side closing the main chat)', async ($, on) => {
  const w = world(on, { env: { ORCA_TERMINAL_HANDLE: 'term_root' } })
  await named($, 'plugin')
  const done = await side($, 'thresholds')
  const run = w.runs.find(r => r[0] === 'orca')!
  expect(run.slice(0, 3)).toEqual(['orca', 'terminal', 'create'])
  expect(run[run.indexOf('--title') + 1]).toBe('plugin › 1 thresholds')
  expect(run[run.indexOf('--command') + 1]).not.toMatch(/terminal' 'close/)
  expect(w.runs.some(r => r[0] === 'osascript')).toBe(false)
  expect(done.text).toMatch(/new Orca tab/)
})

test('a side session starts in the mode the person set, auto by default (harm: permission prompts, or the setting ignored)', { options: { permissionMode: 'bypassPermissions' } }, async ($, on) => {
  const w = world(on)
  await named($, 'plugin')
  await side($, 'thresholds')
  expect(w.runs[0]!.join(' ')).toMatch(/'-n' 'plugin › 1 thresholds' '--permission-mode' 'bypassPermissions' 'Read your side-session brief/)
})

test('a side session starts in auto mode when nothing is set (harm: permission prompts in every side session)', async ($, on) => {
  const w = world(on)
  await named($, 'plugin')
  await side($, 'thresholds')
  expect(w.runs[0]!.join(' ')).toMatch(/'--permission-mode' 'auto'/)
})
