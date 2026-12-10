import { describe, expect, it } from 'vitest'
import { mergeAssistantChats } from './assistant-chat-merge'
import type { AssistantChatRow } from './assistant-types'

const orcaChat: AssistantChatRow = {
  key: 'agent-2',
  sessionId: 'orca-1',
  providerSessionId: 'agent-2',
  title: null,
  lastActivityAt: 50,
  lastAsked: 'hello',
  open: true
}
const listed = [
  { sessionId: 'agent-1', title: 'First', updatedAt: 300 },
  { sessionId: 'agent-2', title: 'Second', updatedAt: 200 },
  { sessionId: 'agent-3', title: 'Third', updatedAt: 100 }
]
const base = { orca: [orcaChat], listed, hasMore: false, listingFailed: false }

describe('mergeAssistantChats', () => {
  it('shows a chat the agent lists and Orca opened once, under the agent title, newest first', () => {
    const merged = mergeAssistantChats(base)
    expect(merged.recent.map((row) => [row.key, row.sessionId, row.title])).toEqual([
      ['agent-1', null, 'First'],
      ['agent-2', 'orca-1', 'Second'],
      ['agent-3', null, 'Third']
    ])
  })

  it('opens an agent chat Orca already took over, even one closed before its first turn', () => {
    const adopted: AssistantChatRow = {
      ...orcaChat,
      key: 'agent-3',
      sessionId: 'orca-2',
      providerSessionId: 'agent-3',
      lastAsked: null,
      open: false
    }
    const merged = mergeAssistantChats({ ...base, quiet: [adopted] })
    expect(merged.recent.find((row) => row.key === 'agent-3')?.sessionId).toBe('orca-2')
    // Quiet chats no agent lists stay out.
    const alone = mergeAssistantChats({ ...base, listed: [], quiet: [adopted] })
    expect(alone.recent.map((row) => row.key)).toEqual(['agent-2'])
  })
})
