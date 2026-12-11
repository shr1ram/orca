import { ipcMain } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { AssistantRecord } from '../../shared/assistants/assistant-types'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import {
  addAssistant,
  removeAssistant,
  type AssistantRuntime,
  type AssistantStore
} from './assistant-pinning'
import {
  assistantChatPinKey,
  listAssistantChats,
  openAssistantChat,
  type AssistantChatsRuntime
} from './assistant-chats'

const ChatsArgs = lazyZodSchema(() =>
  z.object({ id: z.string().min(1), refresh: z.boolean().optional(), more: z.boolean().optional() })
)
const ChatPinArgs = lazyZodSchema(() =>
  z.object({ sessionId: z.string().min(1), workspaceId: z.string().min(1) })
)
const PinChatArgs = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1),
    key: z.string().min(1),
    title: z.string().nullable(),
    pinned: z.boolean(),
    /** The chat's other ids (its Orca session, its agent session): a pin under any of them is it. */
    aliases: z.array(z.string().min(1)).optional()
  })
)
const OpenChatArgs = lazyZodSchema(() =>
  z.object({ id: z.string().min(1), sessionId: z.string().min(1) })
)

function assistantNamed(store: AssistantStore, id: string): AssistantRecord {
  const record = store.getSettings().assistants?.find((entry) => entry.id === id)
  if (!record) {
    throw new Error('assistant_not_found')
  }
  return record
}

/** Pins one of an assistant's chats at the end of its pins, or unpins it, under whichever of its
 *  ids the pin was made. */
export function pinAssistantChat(store: AssistantStore, rawArgs: unknown): void {
  const { id, key, title, pinned, aliases = [] } = PinChatArgs.parse(rawArgs)
  const same = new Set([key, ...aliases])
  const assistants = store.getSettings().assistants ?? []
  if (!assistants.some((entry) => entry.id === id)) {
    throw new Error('assistant_not_found')
  }
  store.updateSettings(
    {
      assistants: assistants.map((entry) => {
        if (entry.id !== id) {
          return entry
        }
        // Replaces a pin made under another of the chat's ids, keeping its place.
        const pins = entry.pinnedChats ?? []
        const at = pins.findIndex((pin) => same.has(pin.key))
        const others = pins.filter((pin) => !same.has(pin.key))
        if (pinned && at !== -1) {
          return { ...entry, pinnedChats: others.toSpliced(at, 0, { key, title }) }
        }
        return { ...entry, pinnedChats: pinned ? [...others, { key, title }] : others }
      })
    },
    { notifyListeners: true }
  )
}

/** Replaces any earlier handler: macOS registers again when it recreates the window. */
function handle(channel: string, listener: (args: unknown) => unknown): void {
  ipcMain.removeHandler(channel)
  ipcMain.handle(channel, (_event, args: unknown) => listener(args))
}

export function registerAssistantHandlers(
  store: AssistantStore,
  runtime: AssistantRuntime & AssistantChatsRuntime
): void {
  handle('assistants:add', (args) => addAssistant(store, runtime, args))
  handle('assistants:remove', (args) => removeAssistant(store, args))
  handle('assistants:chats', (raw) => {
    const args = ChatsArgs.parse(raw)
    return listAssistantChats(runtime, assistantNamed(store, args.id), args, {
      folderPath: (assistant) =>
        store.getFolderWorkspace(assistant.folderWorkspaceId)?.folderPath ?? null
    })
  })
  handle('assistants:pinChat', (raw) => pinAssistantChat(store, raw))
  // The assistant whose folder holds this chat, and the chat's pin, for its tab menu.
  handle('assistants:chatPin', async (raw) => {
    const { sessionId, workspaceId } = ChatPinArgs.parse(raw)
    const assistant = store
      .getSettings()
      .assistants?.find((entry) => folderWorkspaceKey(entry.folderWorkspaceId) === workspaceId)
    const pin = assistant ? await assistantChatPinKey(runtime, assistant, sessionId) : null
    return assistant && pin
      ? {
          id: assistant.id,
          ...pin,
          pinned: (assistant.pinnedChats ?? []).some(
            (entry) => entry.key === pin.key || entry.key === sessionId
          )
        }
      : null
  })
  handle('assistants:openChat', (raw) => {
    const args = OpenChatArgs.parse(raw)
    const pinned = () =>
      store.getSettings().assistants?.some((entry) => entry.id === args.id) === true
    return openAssistantChat(runtime, assistantNamed(store, args.id), args.sessionId, pinned)
  })
}

export { addAssistant, removeAssistant, type AssistantRuntime, type AssistantStore }
