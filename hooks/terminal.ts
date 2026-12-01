import type { EngineInterface } from 'claude-code'

// say-it-once: opens a new terminal that runs one command: a tab in Orca when this session runs in one on macOS or Linux
// (decision 0007), else a Mac Terminal or iTerm window (decision 0001: Mac first). Elsewhere it opens nothing and hands
// back the command, for the person to run. The command is POSIX shell (bash, zsh).

// waitForPid: the new terminal first waits until that process has ended (/restart waits for the Claude it replaces).
// replacesThisTab: then, in Orca, it closes the terminal this session ran in, so the chat comes back in one place.
// title: the new Orca tab's name.
export type Launch = { cwd: string; env: Record<string, string>; argv: string[]; waitForPid?: number; replacesThisTab?: boolean; title?: string }
export type Opened = { isOpened: true; place: string } | { isOpened: false; command: string }

// The modes `claude --permission-mode` takes (Claude Code 2.1.333). The setting permissionMode picks the one new sessions
// start in (decision 0008); a value outside them, or none, is auto.
const MODES = ['auto', 'bypassPermissions', 'acceptEdits', 'manual', 'plan', 'dontAsk']
export const modeArgs = (value: unknown) => ['--permission-mode', typeof value === 'string' && MODES.includes(value) ? value : 'auto']

// One shell word, single-quoted.
export const quote = (word: string) => `'${word.replace(/'/g, `'\\''`)}'`

// One AppleScript string literal.
const literal = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

// The shell line the new window runs: into the folder, then the command with its environment.
// closeFirst: a command run once the wait is over, whose failure stops nothing (closing the old Orca tab).
export const shellLine = ({ cwd, env, argv, waitForPid }: Launch, closeFirst?: string[]) =>
  [
    `cd ${quote(cwd)} &&`,
    ...(waitForPid === undefined ? [] : [`while kill -0 ${waitForPid} 2>/dev/null; do sleep 0.3; done &&`]),
    ...(closeFirst === undefined ? [] : [`{ ${closeFirst.map(quote).join(' ')} >/dev/null 2>&1; true; } &&`]),
    ...Object.entries(env).map(([key, value]) => `${key}=${quote(value)}`), ...argv.map(quote),
  ].join(' ')

// A new terminal window starts with the login shell's environment, not this session's: carry over how this Claude is
// set up, so the new session runs the same way: which setup (CLAUDE_CONFIG_DIR), which plugin folders, and the switches
// a chat must keep to be resumed (Code Mode: "this session can be resumed only with Code Mode on"). What Claude writes for
// this one process (CLAUDE_CODE_SESSION_ID, CLAUDE_PID, CLAUDE_EFFORT and the like) stays behind. $.env.get takes literal names only.
export async function carriedEnv($: EngineInterface) {
  const values: [string, string | undefined][] = [
    ['CLAUDE_CONFIG_DIR', await $.env.get('CLAUDE_CONFIG_DIR')],
    ['CLAUDE_CODE_PLUGIN_DIRS', await $.env.get('CLAUDE_CODE_PLUGIN_DIRS')],
    ['CLAUDE_CODE_EXPERIMENTAL_CODE_MODE', await $.env.get('CLAUDE_CODE_EXPERIMENTAL_CODE_MODE')],
    ['CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS', await $.env.get('CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS')],
    ['CLAUDE_AUTOCOMPACT_PCT_OVERRIDE', await $.env.get('CLAUDE_AUTOCOMPACT_PCT_OVERRIDE')],
    ['CLAUDE_CODE_EFFORT_LEVEL', await $.env.get('CLAUDE_CODE_EFFORT_LEVEL')],
  ]
  return Object.fromEntries(values.filter((pair): pair is [string, string] => pair[1] !== undefined && pair[1] !== ''))
}

const isSet = (value: string | undefined): value is string => value !== undefined && value !== ''

// In Orca: a new tab in the same workspace, through Orca's own command line. Undefined when that did not work.
// --keep-open: a tab opened from an Orca worker would otherwise close with the worker. The old terminal is closed only
// when its id can be trusted: under tmux or screen the variable may name the tab the server started in, not this one.
async function openOrcaTab($: EngineInterface, launch: Launch, platform: string | undefined): Promise<Opened | undefined> {
  const handle = await $.env.get('ORCA_TERMINAL_HANDLE')
  if (!isSet(handle) || (platform !== 'macos' && platform !== 'linux')) return undefined
  const named = await $.env.get('ORCA_CLI_COMMAND')
  const orca = isSet(named) ? named : 'orca'
  const isMultiplexed = isSet(await $.env.get('TMUX')) || isSet(await $.env.get('STY'))
  const closeOld = launch.replacesThisTab === true && !isMultiplexed ? [orca, 'terminal', 'close', '--terminal', handle] : undefined
  const title = launch.title === undefined ? [] : ['--title', launch.title]
  const create = [orca, 'terminal', 'create', ...title, '--command', shellLine(launch, closeOld), '--focus', '--keep-open', '--json']
  const ran = await $.process.run(create).catch(() => undefined)
  if (ran === undefined || ran.exitCode !== 0) return undefined
  // Orca may keep a terminal in the background when its window cannot show the tab: say so rather than "a new tab".
  const made = (() => {
    try {
      return JSON.parse(ran.stdout)?.result?.terminal
    } catch {
      return undefined
    }
  })()
  const isShown = made?.tabId !== undefined && made?.warning === undefined
  return { isOpened: true, place: isShown ? 'Orca tab' : 'Orca terminal, kept in the background (Orca could not show it as a tab)' }
}

export async function openTerminal($: EngineInterface, launch: Launch): Promise<Opened> {
  const { platform } = await $.session.info()
  const inOrca = await openOrcaTab($, launch, platform)
  if (inOrca !== undefined) return inOrca
  const line = shellLine(launch)
  if (platform !== 'macos') return { isOpened: false, command: line }
  const isIterm = (await $.env.get('TERM_PROGRAM')) === 'iTerm.app'
  const script = isIterm
    ? [
        'tell application "iTerm"',
        '  set w to (create window with default profile)',
        `  tell current session of w to write text ${literal(line)}`,
        'end tell',
      ]
    : ['tell application "Terminal"', '  activate', `  do script ${literal(line)}`, 'end tell']
  const ran = await $.process.run(['osascript', ...script.flatMap(row => ['-e', row])]).catch(() => undefined)
  if (ran === undefined || ran.exitCode !== 0) return { isOpened: false, command: line }
  return { isOpened: true, place: isIterm ? 'iTerm window' : 'Terminal window' }
}
