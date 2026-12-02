import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { fakeHub } from './hub'

// say-it-once with and without plugboard's hub (decision 0009). Each test names the harm it guards against.

const person = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }

function world(on: On, opts: { exitFails?: boolean } = {}) {
  const clock = mock.clock(on, { now: 5000 })
  const toasts: string[] = []
  const logs: string[] = []
  mock.env(on, { HOME: '/h' })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 'chat-1234' }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/chat.jsonl', platform: 'macos' } as any }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 10_000, window: 1_000_000, percent: 1 }, rateLimits: [] } }))
  on('command.register', () => ({ value: undefined }) as any)
  on('fs.read', (_, e) => (e.path.endsWith('plugin.json') ? { value: JSON.stringify({ name: 'say-it-once', version: '9.9.9' }) } : { deny: 'ENOENT' }))
  on('fs.write', () => ({ value: undefined }))
  on('fs.stat', () => ({ deny: 'ENOENT' }))
  on('process.run', (_, e) => ({ value: { exitCode: 0, stdout: e.argv[0] === 'sh' ? '4242\n' : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.run', { command: 'exit' }, () => {
    if (opts.exitFails === true) throw new Error('refused')
    return { text: '' }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  return { clock, toasts, logs }
}
const start = ($: any) => $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
const settle = async () => {
  for (let i = 0; i < 1_000; i += 1) await Promise.resolve()
}

test('with the hub, say-it-once says hello with its version once start has returned (harm: missing from the panel, or its settings not shown)', async ($, on) => {
  const hub = fakeHub(on)
  const w = world(on)
  await start($)
  expect(hub.hellos).toHaveLength(0)
  await w.clock.advance(1_500)
  await settle()
  expect(hub.hellos.map(h => h.version)).toEqual(['9.9.9'])
})

test('without the hub, start works and nothing extra shows (harm: say-it-once broken, or a toast, when plugboard is not installed)', async ($, on) => {
  const w = world(on)
  await start($)
  await w.clock.advance(1_500)
  await settle()
  expect(w.toasts).toEqual([])
})

test('with the hub, a restart that could not close the session reaches the hub as a warning (harm: the person away never learns the restart is stuck)', async ($, on) => {
  const hub = fakeHub(on)
  const w = world(on, { exitFails: true })
  await start($)
  await $.command.run({ command: 'restart', args: '', ...person })
  await w.clock.advance(600)
  await settle()
  expect(hub.notified.map(n => n.level)).toEqual(['warning'])
  expect(hub.notified[0]?.title).toMatch(/restart is waiting/)
  expect(w.logs.some(l => /type \/exit/.test(l))).toBe(true)
})

test('without the hub, the same failure stays a transcript line and adds no toast (harm: the message shown twice)', async ($, on) => {
  const w = world(on, { exitFails: true })
  await start($)
  await $.command.run({ command: 'restart', args: '', ...person })
  await w.clock.advance(600)
  await settle()
  expect(w.logs.some(l => /type \/exit/.test(l))).toBe(true)
  expect(w.toasts).toEqual([])
})
