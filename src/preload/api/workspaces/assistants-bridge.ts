import { ipcRenderer } from 'electron'
import type {
  AssistantAddArgs,
  AssistantChats,
  AssistantChatsArgs,
  AssistantRecord,
  AssistantRemoveArgs
} from '../../../shared/assistants/assistant-types'

export type AssistantsApi = {
  add: (args: AssistantAddArgs) => Promise<AssistantRecord>
  remove: (args: AssistantRemoveArgs) => Promise<void>
  chats: (args: AssistantChatsArgs) => Promise<AssistantChats>
  openChat: (args: { id: string; sessionId: string }) => Promise<void>
  pinChat: (args: {
    id: string
    key: string
    title: string | null
    pinned: boolean
    aliases?: string[]
  }) => Promise<void>
  /** The assistant holding a chat in `workspaceId`, with the chat's pin; null for other chats. */
  chatPin: (args: {
    sessionId: string
    workspaceId: string
  }) => Promise<{ id: string; key: string; title: string | null; pinned: boolean } | null>
}

export const assistantsApi: AssistantsApi = {
  add: (args) => ipcRenderer.invoke('assistants:add', args),
  remove: (args) => ipcRenderer.invoke('assistants:remove', args),
  chats: (args) => ipcRenderer.invoke('assistants:chats', args),
  openChat: (args) => ipcRenderer.invoke('assistants:openChat', args),
  pinChat: (args) => ipcRenderer.invoke('assistants:pinChat', args),
  chatPin: (args) => ipcRenderer.invoke('assistants:chatPin', args)
}
