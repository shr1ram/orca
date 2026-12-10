import { describe, expect, it } from 'vitest'
import { acpReplayJournalItems } from './acp-replay-import'

const chunk = (sessionUpdate: string, text: string, messageId?: string) => ({
  method: 'session/update',
  params: {
    sessionId: 'agent-chat',
    update: { sessionUpdate, content: { type: 'text', text }, ...(messageId ? { messageId } : {}) }
  }
})

function texts(frames: ReturnType<typeof chunk>[]): string[] {
  return acpReplayJournalItems({
    frames,
    sessionId: 'orca-chat',
    agent: 'custom-acp',
    providerSessionId: 'agent-chat',
    dialect: {}
  }).flatMap(({ body }) =>
    body.kind === 'message'
      ? [`${body.role}:${body.blocks.map((b) => ('text' in b ? b.text : '')).join('')}`]
      : []
  )
}

describe('acpReplayJournalItems', () => {
  it('imports each replayed turn once, whether or not the agent names its messages', () => {
    const expected = ['user:first', 'assistant:one', 'user:second', 'assistant:two']
    expect(
      texts([
        chunk('user_message_chunk', 'first'),
        chunk('agent_message_chunk', 'o'),
        chunk('agent_message_chunk', 'ne'),
        chunk('user_message_chunk', 'second'),
        chunk('agent_message_chunk', 'two')
      ])
    ).toEqual(expected)
    expect(
      texts([
        chunk('user_message_chunk', 'first', 'u1'),
        chunk('agent_message_chunk', 'one', 'a1'),
        chunk('user_message_chunk', 'second', 'u2'),
        chunk('agent_message_chunk', 'two', 'a2')
      ])
    ).toEqual(expected)
  })
})
