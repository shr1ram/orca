import type { AssistantChatRow, AssistantChats, AssistantPinnedChat } from './assistant-types'

export type ListedAgentChat = { sessionId: string; title: string | null; updatedAt: number | null }

/** Orca's chats and the ones the agent lists as one list: a chat whose agent session the agent lists
 *  is one row, its pins first in pin order, the rest newest first. */
export function mergeAssistantChats(input: {
  orca: readonly AssistantChatRow[]
  /** Orca chats shown only as the agent row they hold: closed before their first turn. */
  quiet?: readonly AssistantChatRow[]
  listed: readonly ListedAgentChat[]
  pins: readonly AssistantPinnedChat[]
  /** The agent lists its chats, even if its listing failed this time. */
  agentLists: boolean
  hasMore: boolean
  listingFailed: boolean
}): AssistantChats {
  const rows = new Map<string, AssistantChatRow>()
  for (const row of input.orca) {
    rows.set(row.key, row)
  }
  const quiet = new Map((input.quiet ?? []).map((row) => [row.key, row]))
  for (const listed of input.listed) {
    const known = rows.get(listed.sessionId) ?? quiet.get(listed.sessionId)
    if (known) {
      rows.set(listed.sessionId, {
        ...known,
        // The agent's title is the chat's own; Orca's may only be its guess from a first message.
        title: listed.title ?? known.title,
        lastActivityAt: Math.max(known.lastActivityAt, listed.updatedAt ?? 0)
      })
      continue
    }
    rows.set(listed.sessionId, {
      key: listed.sessionId,
      sessionId: null,
      providerSessionId: listed.sessionId,
      title: listed.title,
      lastActivityAt: listed.updatedAt ?? 0,
      lastAsked: null,
      open: false
    })
  }
  const byOrcaId = new Map(
    [...rows.values()].flatMap((row) => (row.sessionId ? [[row.sessionId, row] as const] : []))
  )
  const pinnedKeys = new Set<string>()
  const pinned = input.pins.map((pin): AssistantChatRow => {
    // A chat pinned before its agent session was known keeps its Orca id as the key.
    const row = rows.get(pin.key) ?? byOrcaId.get(pin.key)
    if (row) {
      pinnedKeys.add(row.key)
      return row
    }
    // Only a full listing proves the agent dropped it; until then it may be on a later page.
    const missing = !input.agentLists || (!input.hasMore && !input.listingFailed)
    return {
      key: pin.key,
      sessionId: null,
      providerSessionId: input.agentLists ? pin.key : null,
      title: pin.title,
      lastActivityAt: 0,
      lastAsked: null,
      open: false,
      ...(missing ? { missing: true as const } : {})
    }
  })
  const recent = [...rows.values()]
    .filter((row) => !pinnedKeys.has(row.key))
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
  return {
    pinned,
    recent,
    hasMore: input.hasMore,
    ...(input.listingFailed ? { listingFailed: true as const } : {})
  }
}
