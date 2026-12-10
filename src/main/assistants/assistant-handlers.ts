import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { ipcMain } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { isNativeChatAgent } from '../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { AssistantRecord } from '../../shared/assistants/assistant-types'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { FolderWorkspaceCreateResult } from '../../shared/folder-workspaces/folder-workspace-create'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { RuntimeGroupFolderCreateInput } from '../runtime/workspaces/creation/runtime-group-folder-setup'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { agentHostName } from '../../shared/agent-launch/catalog/agent-host-name'
import { assistantsRootFolder, isAssistantsProjectGroup } from './assistants-root'
import {
  assistantChatPinKey,
  forgetAssistantChatListing,
  listAssistantChats,
  openAssistantChat,
  type AssistantChatsRuntime
} from './assistant-chats'

type AssistantStore = {
  getSettings(): Pick<GlobalSettings, 'assistants'>
  updateSettings(updates: Partial<GlobalSettings>, options?: { notifyListeners?: boolean }): unknown
  getProjectGroups(): ProjectGroup[]
  getFolderWorkspaces(): FolderWorkspace[]
  getFolderWorkspace(id: string): { folderPath: string } | undefined
  createProjectGroup(input: {
    name: string
    parentPath?: string | null
    createdFrom?: ProjectGroup['createdFrom']
  }): ProjectGroup
}

type AssistantRuntime = {
  createFolderWorkspace(input: RuntimeGroupFolderCreateInput): Promise<FolderWorkspaceCreateResult>
}

const AddArgs = lazyZodSchema(() =>
  z.object({
    agent: z.string().refine(isNativeChatAgent),
    // Kept as picked: a folder's name may start or end with a space.
    folderPath: z.string().refine((path) => path.trim().length > 0)
  })
)
const RemoveArgs = lazyZodSchema(() => z.object({ id: z.string().min(1) }))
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

function assistantsGroup(store: AssistantStore): ProjectGroup {
  const root = assistantsRootFolder()
  return (
    store.getProjectGroups().find((group) => isAssistantsProjectGroup(group, root)) ??
    store.createProjectGroup({ name: 'Assistants', parentPath: root, createdFrom: 'manual' })
  )
}

/** Pins an agent: a folder workspace on the user's folder, opened as that agent's chats. */
export async function addAssistant(
  store: AssistantStore,
  runtime: AssistantRuntime,
  rawArgs: unknown
): Promise<AssistantRecord> {
  const parsed = AddArgs.safeParse(rawArgs)
  if (!parsed.success || !isNativeChatAgent(parsed.data.agent)) {
    throw new Error('invalid_assistant_add_args')
  }
  const { agent, folderPath } = parsed.data
  const group = assistantsGroup(store)
  const pinned = new Set((store.getSettings().assistants ?? []).map((a) => a.folderWorkspaceId))
  // Pinning again what was unpinned brings back its workspace, and with it its chats.
  const unpinned = store
    .getFolderWorkspaces()
    .filter(
      (workspace) =>
        workspace.projectGroupId === group.id &&
        workspace.folderPath === folderPath &&
        !pinned.has(workspace.id)
    )
  // Only pins make workspaces in this group; one that names no agent is taken when none names this one.
  const kept =
    unpinned.find((workspace) => workspace.createdWithAgent === agent) ??
    unpinned.find((workspace) => workspace.createdWithAgent === undefined)
  const folderWorkspace =
    kept ?? (await createAssistantWorkspace(runtime, group, agent, folderPath)).folderWorkspace
  const record: AssistantRecord = { id: randomUUID(), agent, folderWorkspaceId: folderWorkspace.id }
  const assistants = [...(store.getSettings().assistants ?? []), record]
  store.updateSettings({ assistants }, { notifyListeners: true })
  return record
}

function createAssistantWorkspace(
  runtime: AssistantRuntime,
  group: ProjectGroup,
  agent: AssistantRecord['agent'],
  folderPath: string
): Promise<FolderWorkspaceCreateResult> {
  return runtime.createFolderWorkspace({
    projectGroupId: group.id,
    // Named after the user's folder, which the chat's folder chip shows.
    name: basename(folderPath) || agentHostName(agent),
    folderPath,
    createdWithAgent: agent,
    agentLaunchMode: 'structured',
    creatorProvenance: { kind: 'host' }
  })
}

/** Unpins an assistant. Its workspace and chats stay (hidden with the Assistants group), so pinning
 *  the same agent to the same folder again brings them back; running chats keep running. */
export function removeAssistant(store: AssistantStore, rawArgs: unknown): void {
  const parsed = RemoveArgs.safeParse(rawArgs)
  if (!parsed.success) {
    throw new Error('invalid_assistant_remove_args')
  }
  const current = store.getSettings().assistants ?? []
  forgetAssistantChatListing(parsed.data.id)
  store.updateSettings(
    { assistants: current.filter((entry) => entry.id !== parsed.data.id) },
    { notifyListeners: true }
  )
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
