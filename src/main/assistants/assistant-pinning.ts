import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { isNativeChatAgent } from '../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { AssistantRecord } from '../../shared/assistants/assistant-types'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { FolderWorkspaceCreateResult } from '../../shared/folder-workspaces/folder-workspace-create'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { RuntimeGroupFolderCreateInput } from '../runtime/workspaces/creation/runtime-group-folder-setup'
import { agentHostName } from '../../shared/agent-launch/catalog/agent-host-name'
import { assistantsRootFolder, isAssistantsProjectGroup } from './assistants-root'
import { forgetAssistantChatListing } from './assistant-chats'

// Pinning and unpinning, without Electron, so the runtime's RPC methods share it with the IPC handlers.

export type AssistantStore = {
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

export type AssistantRuntime = {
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
