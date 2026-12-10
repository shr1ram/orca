import type { TuiAgent } from '../agent-launch/catalog/tui-agent'

/** A native-chat agent pinned to the sidebar; its chats live in a folder workspace on a folder the
 *  user chose, kept in the hidden Assistants project group. */
export type AssistantRecord = {
  id: string
  agent: TuiAgent
  folderWorkspaceId: string
  /** Chats kept at the top of its list, in pin order. */
  pinnedChats?: AssistantPinnedChat[]
}

/** A pinned chat by its row key, with the title it had, shown when the agent no longer lists it. */
export type AssistantPinnedChat = { key: string; title: string | null }

export type AssistantSettings = {
  /** Pinned assistants, in sidebar order. */
  assistants?: AssistantRecord[]
}

export type AssistantAddArgs = { agent: TuiAgent; folderPath: string }
export type AssistantRemoveArgs = { id: string }

/** One conversation of an assistant: an Orca chat, one its agent lists, or both. */
export type AssistantChatRow = {
  /** The agent's own session id when known, else the Orca chat's; pins use it. */
  key: string
  /** The Orca chat, by its live session after any /clear; null until Orca opens it. */
  sessionId: string | null
  /** The agent's session id, which reopens a chat Orca has not opened (ACP `session/load`). */
  providerSessionId: string | null
  title: string | null
  lastActivityAt: number
  lastAsked: string | null
  /** Has a tab now; a closed one reopens through `assistants:openChat`. */
  open: boolean
  /** Pinned, but neither Orca nor the agent has it any more. */
  missing?: true
}

export type AssistantChats = {
  pinned: AssistantChatRow[]
  /** Unpinned, newest first. */
  recent: AssistantChatRow[]
  /** The agent has more of its chats to list. */
  hasMore: boolean
  /** The agent could not list its chats this time; Orca's own are still shown. */
  listingFailed?: true
}

export type AssistantChatsArgs = {
  id: string
  /** Ask the agent again instead of using its listing from moments ago. */
  refresh?: boolean
  /** Ask the agent for its next page. */
  more?: boolean
}
