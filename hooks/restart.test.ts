import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { shellLine } from './terminal'

// /restart closes this session and resumes the same chat in a new terminal window (decision 0006).
// Each test names the harm it guards against.

type World = { runs: string[][]; exits: number; logs: string[]; clock: any }
const world = (on: On, opts: { env?: Record<string, string>; platform?: string; ppid?: string; osascriptFails?: boolean; orcaFails?: boolean; orcaHidden?: boolean; exitFails?: boolean } = {}) => {
  const w: World = { runs: [], exits: 0, logs: [], clock: undefined }
  mock.env(on, { HOME: '/h', ...(opts.env ?? {}) })
  w.clock = mock.clock(on, { now: 5000 })
  on('session.id', () => ({ value: 'chat-1234' }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('session.info', () => ({ value: { transcriptPath: '/t/chat.jsonl', platform: opts.platform ?? 'macos' } as any }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: undefined }) as any)
  on('process.run', (_, e) => {
    w.runs.push([...e.argv])
    const isPid = e.argv[0] === 'sh'
    const failed = (e.argv[0] === 'osascript' && opts.osascriptFails === true) || (e.argv[0] === 'orca' && opts.orcaFails === true)
    return { value: { exitCode: failed ? 1 : 0, stdout: isPid ? (opts.ppid ?? '4242') + '\n' : e.argv[0] === 'orca' ? JSON.stringify({ ok: true, result: { terminal: opts.orcaHidden === true ? { handle: 'term_new', warning: 'background' } : { handle: 'term_new', tabId: 'tab-1' } } }) : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('command.run', { command: 'exit' }, () => {
    w.exits += 1
    if (opts.exitFails === true) throw new Error('refused')
    return { text: '' }
  })
  on('ui.log', (_, e) => {
    w.logs.push(e.text)
    return { value: undefined }
  })
  return w
}
const person = { origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 80 } }
const restart = ($: any) => $.command.run({ command: 'restart', args: '', ...person })
const opened = (w: World) => w.runs.filter(r => r[0] === 'osascript').map(r => r.join(' '))
const orcaRuns = (w: World) => w.runs.filter(r => r[0] === 'orca')
const inOrca = { ORCA_TERMINAL_HANDLE: 'term_old' }

test('the new window resumes this exact chat by its id (harm: hunting for the session id by hand)', async ($, on) => {
  const w = world(on)
  await restart($)
  expect(opened(w)).toHaveLength(1)
  expect(opened(w)[0]).toMatch(/'claude' '--resume' 'chat-1234'/)
  expect(opened(w)[0]).toMatch(/cd '\/repo'/)
})

test('the new window waits until this Claude has closed before resuming (harm: two Claudes writing one chat)', async ($, on) => {
  const w = world(on, { ppid: '4242' })
  await restart($)
  expect(opened(w)[0]).toMatch(/while kill -0 4242 2>\/dev\/null; do sleep 0\.3; done && .*'claude' '--resume'/)
})

test('the new window runs the same Claude setup and plugins (harm: a window that starts logged out)', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CONFIG_DIR: '/profile', CLAUDE_CODE_PLUGIN_DIRS: '/mods' } })
  await restart($)
  expect(opened(w)[0]).toMatch(/CLAUDE_CONFIG_DIR='\/profile'/)
  expect(opened(w)[0]).toMatch(/CLAUDE_CODE_PLUGIN_DIRS='\/mods'/)
})

test('Code Mode, agent teams, the auto-compact override and the effort level are carried (harm: "can be resumed only with Code Mode on", or a chat back on other settings)', async ($, on) => {
  const w = world(on, { env: { CLAUDE_CODE_EXPERIMENTAL_CODE_MODE: '1', CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1', CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: '75', CLAUDE_CODE_EFFORT_LEVEL: 'high' } })
  await restart($)
  expect(opened(w)[0]).toMatch(/CLAUDE_CODE_EXPERIMENTAL_CODE_MODE='1'/)
  expect(opened(w)[0]).toMatch(/CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS='1'/)
  expect(opened(w)[0]).toMatch(/CLAUDE_AUTOCOMPACT_PCT_OVERRIDE='75'/)
  expect(opened(w)[0]).toMatch(/CLAUDE_CODE_EFFORT_LEVEL='high'/)
})

test('a second /restart opens no second window (harm: two Claudes resuming one chat)', async ($, on) => {
  const w = world(on, { exitFails: true })
  await restart($)
  await w.clock.advance(600)
  const again = await restart($)
  expect(opened(w)).toHaveLength(1)
  expect(again.text).toMatch(/already set up/)
})

test('once the window is open, this session closes itself (harm: the person still has to type /exit)', async ($, on) => {
  const w = world(on)
  const done = await restart($)
  expect(done.text).toMatch(/Restarting/)
  expect(w.exits).toBe(0)
  await w.clock.advance(600)
  expect(w.exits).toBe(1)
})

test('when the window did not open, this session stays open and shows the command (harm: closing with no way back)', async ($, on) => {
  const w = world(on, { osascriptFails: true })
  const done = await restart($)
  await w.clock.advance(600)
  expect(w.exits).toBe(0)
  expect(done.text).toMatch(/claude' '--resume' 'chat-1234'/)
})

test('off a Mac, nothing closes and the command is shown to run by hand (harm: closing with no way back)', async ($, on) => {
  const w = world(on, { platform: 'linux' })
  const done = await restart($)
  await w.clock.advance(600)
  expect(w.exits).toBe(0)
  expect(opened(w)).toHaveLength(0)
  expect(done.text).toMatch(/--resume' 'chat-1234'/)
})

test('when this Claude\'s process cannot be found, nothing opens or closes (harm: a window resuming while this one still runs)', async ($, on) => {
  const w = world(on, { ppid: 'oops' })
  const done = await restart($)
  await w.clock.advance(600)
  expect(opened(w)).toHaveLength(0)
  expect(w.exits).toBe(0)
  expect(done.text).toMatch(/claude --resume chat-1234/)
})

test('when closing is refused, the person is told to type /exit (harm: a silent half-restart)', async ($, on) => {
  const w = world(on, { exitFails: true })
  await restart($)
  await w.clock.advance(600)
  expect(w.logs.some(l => /\/exit/.test(l))).toBe(true)
})

test('the wait comes after the cd and before the command (harm: resuming in the wrong folder or too early)', () => {
  const line = shellLine({ cwd: '/a b', env: { K: 'v' }, argv: ['claude', '--resume', 'x'], waitForPid: 7 })
  expect(line).toBe("cd '/a b' && while kill -0 7 2>/dev/null; do sleep 0.3; done && K='v' 'claude' '--resume' 'x'")
})

test('in Orca, the chat comes back in a new Orca tab, not a Terminal window (harm: leaving the app the person works in)', async ($, on) => {
  const w = world(on, { env: inOrca })
  const done = await restart($)
  expect(opened(w)).toHaveLength(0)
  expect(orcaRuns(w)).toHaveLength(1)
  expect(orcaRuns(w)[0]!.slice(0, 3)).toEqual(['orca', 'terminal', 'create'])
  expect(done.text).toMatch(/new Orca tab/)
})

test('in Orca, the new tab waits for this Claude, closes the old tab, then resumes the chat (harm: two tabs, or two Claudes on one chat)', async ($, on) => {
  const w = world(on, { env: inOrca, ppid: '4242' })
  await restart($)
  const run = orcaRuns(w)[0]!
  const line = run[run.indexOf('--command') + 1]!
  expect(line).toMatch(/while kill -0 4242 2>\/dev\/null; do sleep 0\.3; done && \{ 'orca' 'terminal' 'close' '--terminal' 'term_old' >\/dev\/null 2>&1; true; \} && .*'claude' '--resume' 'chat-1234'/)
})

test('when Orca refuses, a Terminal window opens instead, without Orca\'s close (harm: no way back, or a broken line)', async ($, on) => {
  const w = world(on, { env: inOrca, orcaFails: true })
  const done = await restart($)
  expect(opened(w)).toHaveLength(1)
  expect(opened(w)[0]).not.toMatch(/terminal' 'close/)
  expect(done.text).toMatch(/new Terminal window/)
  await w.clock.advance(600)
  expect(w.exits).toBe(1)
})

test('outside Orca, Orca is never called (harm: an error on a Mac without Orca)', async ($, on) => {
  const w = world(on)
  await restart($)
  expect(orcaRuns(w)).toHaveLength(0)
  expect(opened(w)).toHaveLength(1)
})

test('in Orca, this session still closes itself once the tab is open (harm: two Claudes, or a manual /exit)', async ($, on) => {
  const w = world(on, { env: inOrca })
  await restart($)
  await w.clock.advance(600)
  expect(w.exits).toBe(1)
})

test('Orca\'s own launcher is used to open the tab and to close the old one (harm: "orca" missing from PATH)', async ($, on) => {
  const w = world(on, { env: { ...inOrca, ORCA_CLI_COMMAND: '/Apps/Orca/bin/orca' } })
  await restart($)
  const run = w.runs.find(r => r[0] === '/Apps/Orca/bin/orca')!
  expect(run.slice(1, 3)).toEqual(['terminal', 'create'])
  expect(run[run.indexOf('--command') + 1]).toMatch(/'\/Apps\/Orca\/bin\/orca' 'terminal' 'close'/)
})

test('the new Orca tab stays open when an Orca worker closes (harm: the chat open nowhere)', async ($, on) => {
  const w = world(on, { env: inOrca })
  await restart($)
  expect(orcaRuns(w)[0]).toContain('--keep-open')
})

test('under tmux or screen, the old Orca terminal is not closed (harm: closing another tab and what runs in it)', async ($, on) => {
  const w = world(on, { env: { ...inOrca, TMUX: '/tmp/tmux-1/default,1,0' } })
  await restart($)
  const run = orcaRuns(w)[0]!
  expect(run[run.indexOf('--command') + 1]).not.toMatch(/terminal' 'close/)
})

test('Orca on Windows is not used: its shell cannot run the line (harm: a syntax error after this session closed)', async ($, on) => {
  const w = world(on, { env: inOrca, platform: 'windows' })
  const done = await restart($)
  await w.clock.advance(600)
  expect(orcaRuns(w)).toHaveLength(0)
  expect(w.exits).toBe(0)
  expect(done.text).toMatch(/--resume' 'chat-1234'/)
})

test('a terminal Orca keeps in the background is reported as such, with the way back (harm: told "a new tab" that nobody can see)', async ($, on) => {
  const w = world(on, { env: inOrca, orcaHidden: true })
  const done = await restart($)
  expect(done.text).toMatch(/background/)
  expect(done.text).toMatch(/claude --resume chat-1234/)
})

test('a restarted session starts in auto mode by default (harm: permission prompts in every restarted chat)', async ($, on) => {
  const w = world(on)
  await restart($)
  expect(opened(w)[0]).toMatch(/'claude' '--resume' 'chat-1234' '--permission-mode' 'auto'/)
})

test('a restarted session starts in the mode the person set, such as bypassPermissions (harm: the setting ignored)', { options: { permissionMode: 'bypassPermissions' } }, async ($, on) => {
  const w = world(on)
  await restart($)
  expect(opened(w)[0]).toMatch(/'--permission-mode' 'bypassPermissions'/)
})
