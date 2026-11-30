import type { EngineInterface } from 'claude-code'
import { folder } from './paths'

// say-it-once: the marks the plain hooks read, in ~/.claude/say-it-once/run/. Claude Code's security mod passes some
// events over user mods, so plain hooks do those jobs and read these marks to know what the mod did:
// <session>.alive (the mod loaded: mod-check.sh), <session>.started, .noted and .compacted (the safety net in
// after-start.sh), and cleared (a /clear just gave the session a new id: mod-check.sh). Best effort: a mark that cannot
// be written costs only a false warning or a pointer given twice.
export async function mark($: EngineInterface, name: string) {
  await $.fs.write(`${await folder($)}/run/${name}`, String(await $.clock.now())).catch(() => undefined)
}

export async function markAlive($: EngineInterface, session: string) {
  await mark($, `${session}.alive`)
}
