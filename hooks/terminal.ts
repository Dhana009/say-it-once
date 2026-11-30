import type { EngineInterface } from 'claude-code'

// say-it-once: opens a new Mac terminal window that runs one command (decision 0001: Mac first). Off a Mac it opens
// nothing and hands back the command, for the person to run.

export type Launch = { cwd: string; env: Record<string, string>; argv: string[] }
export type Opened = { isOpened: true; app: string } | { isOpened: false; command: string }

// One shell word, single-quoted.
export const quote = (word: string) => `'${word.replace(/'/g, `'\\''`)}'`

// One AppleScript string literal.
const literal = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

// The shell line the new window runs: into the folder, then the command with its environment.
export const shellLine = ({ cwd, env, argv }: Launch) =>
  [`cd ${quote(cwd)} &&`, ...Object.entries(env).map(([key, value]) => `${key}=${quote(value)}`), ...argv.map(quote)].join(' ')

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
