import type { EngineInterface } from 'claude-code'

// say-it-once: where its files live, ~/.claude/say-it-once/ (handoffs, briefs, session records, inboxes, marks).
export async function folder($: EngineInterface) {
  return `${(await $.env.get('HOME')) ?? '~'}/.claude/say-it-once`
}
