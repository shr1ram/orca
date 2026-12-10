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
const base = {
  orca: [orcaChat],
  listed,
  pins: [],
  agentLists: true,
  hasMore: false,
  listingFailed: false
}

describe('mergeAssistantChats', () => {
  it('shows a chat the agent lists and Orca opened once, newest first, pins first in pin order', () => {
    const merged = mergeAssistantChats({
      ...base,
      pins: [
        { key: 'agent-3', title: 'Third' },
        { key: 'orca-1', title: 'hello' }
      ]
    })
    expect(merged.pinned.map((row) => [row.key, row.sessionId, row.title])).toEqual([
      ['agent-3', null, 'Third'],
      ['agent-2', 'orca-1', 'Second']
    ])
    expect(merged.recent.map((row) => row.key)).toEqual(['agent-1'])
  })

  it('marks a pin gone only once the agent listed everything', () => {
    const pins = [{ key: 'agent-9', title: 'Old' }]
    const partial = mergeAssistantChats({ ...base, pins, hasMore: true })
    expect(partial.pinned[0]).toMatchObject({ providerSessionId: 'agent-9', title: 'Old' })
    expect(partial.pinned[0].missing).toBeUndefined()
    expect(mergeAssistantChats({ ...base, pins, listingFailed: true }).pinned[0].missing).toBe(
      undefined
    )
    expect(mergeAssistantChats({ ...base, pins }).pinned[0].missing).toBe(true)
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
