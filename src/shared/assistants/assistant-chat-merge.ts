import type { AssistantChatRow, AssistantChats } from './assistant-types'

export type ListedAgentChat = { sessionId: string; title: string | null; updatedAt: number | null }

/** Orca's chats and the ones the agent lists as one list, newest first: a chat whose agent session
 *  the agent lists is one row. */
export function mergeAssistantChats(input: {
  orca: readonly AssistantChatRow[]
  /** Orca chats shown only as the agent row they hold: closed before their first turn. */
  quiet?: readonly AssistantChatRow[]
  listed: readonly ListedAgentChat[]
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
  const recent = [...rows.values()].sort((a, b) => b.lastActivityAt - a.lastActivityAt)
  return {
    recent,
    hasMore: input.hasMore,
    ...(input.listingFailed ? { listingFailed: true as const } : {})
  }
}
