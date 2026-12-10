import type { TuiAgent } from '../agent-launch/catalog/tui-agent'

/** A native-chat agent pinned to the sidebar; its chats live in a folder workspace on a folder the
 *  user chose, kept in the hidden Assistants project group. */
export type AssistantRecord = {
  id: string
  agent: TuiAgent
  folderWorkspaceId: string
}

export type AssistantSettings = {
  /** Pinned assistants, in sidebar order. */
  assistants?: AssistantRecord[]
}

export type AssistantAddArgs = { agent: TuiAgent; folderPath: string }
export type AssistantRemoveArgs = { id: string }

/** One conversation of an assistant: an Orca chat, one its agent lists, or both. */
export type AssistantChatRow = {
  /** The agent's own session id when known, else the Orca chat's. */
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
}

export type AssistantChats = {
  /** Newest first. */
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
