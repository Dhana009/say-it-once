import type { EngineInterface } from 'claude-code'

// say-it-once: opens a new Mac terminal window that runs one command (decision 0001: Mac first). Off a Mac it opens
// nothing and hands back the command, for the person to run.

// waitForPid: the window first waits until that process has ended (/restart waits for the Claude it replaces).
export type Launch = { cwd: string; env: Record<string, string>; argv: string[]; waitForPid?: number }
export type Opened = { isOpened: true; app: string } | { isOpened: false; command: string }

// One shell word, single-quoted.
export const quote = (word: string) => `'${word.replace(/'/g, `'\\''`)}'`

// One AppleScript string literal.
const literal = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

// The shell line the new window runs: into the folder, then the command with its environment.
export const shellLine = ({ cwd, env, argv, waitForPid }: Launch) =>
  [
    `cd ${quote(cwd)} &&`,
    ...(waitForPid === undefined ? [] : [`while kill -0 ${waitForPid} 2>/dev/null; do sleep 0.3; done &&`]),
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

export async function openTerminal($: EngineInterface, launch: Launch): Promise<Opened> {
  const line = shellLine(launch)
  const { platform } = await $.session.info()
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
  return { isOpened: true, app: isIterm ? 'iTerm' : 'Terminal' }
}
