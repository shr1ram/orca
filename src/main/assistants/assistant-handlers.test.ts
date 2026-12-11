import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn(), removeHandler: vi.fn() } }))

import type { AssistantRecord } from '../../shared/assistants/assistant-types'
import type { FolderWorkspace } from '../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../shared/project/groups/project-group-types'
import type { FolderWorkspaceCreateResult } from '../../shared/folder-workspaces/folder-workspace-create'
import type { RuntimeGroupFolderCreateInput } from '../runtime/workspaces/creation/runtime-group-folder-setup'
import { addAssistant, pinAssistantChat, removeAssistant } from './assistant-handlers'
import { assistantsRootFolder } from './assistants-root'
import { pinAssistantOnce, unpinAssistantMatching } from './assistant-cli-operations'

function harness() {
  let assistants: AssistantRecord[] = []
  const workspaces: FolderWorkspace[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the id and parent are read.
  const group = { id: 'assistants', parentPath: assistantsRootFolder() } as ProjectGroup
  const store = {
    getSettings: () => ({ assistants }),
    updateSettings: (updates: { assistants?: AssistantRecord[] }) => {
      assistants = updates.assistants ?? assistants
    },
    getProjectGroups: () => [group],
    getFolderWorkspaces: () => workspaces,
    getFolderWorkspace: (id: string) => workspaces.find((workspace) => workspace.id === id),
    createProjectGroup: () => group
  }
  const runtime = {
    createFolderWorkspace: vi.fn(
      async (input: RuntimeGroupFolderCreateInput): Promise<FolderWorkspaceCreateResult> => {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only these fields.
        const folderWorkspace = {
          id: `ws-${workspaces.length + 1}`,
          projectGroupId: group.id,
          folderPath: input.folderPath,
          createdWithAgent: input.createdWithAgent
        } as FolderWorkspace
        workspaces.push(folderWorkspace)
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only the workspace.
        return { folderWorkspace } as FolderWorkspaceCreateResult
      }
    )
  }
  return { store, runtime, listed: () => assistants }
}

describe('unpinning an assistant', () => {
  it('keeps its workspace, so pinning it again brings back the same chats', async () => {
    const { store, runtime, listed } = harness()
    const first = await addAssistant(store, runtime, { agent: 'claude', folderPath: '/notes' })
    removeAssistant(store, { id: first.id })
    expect(listed()).toEqual([])

    const again = await addAssistant(store, runtime, { agent: 'claude', folderPath: '/notes' })
    expect(again.folderWorkspaceId).toBe(first.folderWorkspaceId)
    expect(runtime.createFolderWorkspace).toHaveBeenCalledTimes(1)

    // Another agent on the same folder never takes this one's workspace.
    removeAssistant(store, { id: again.id })
    const other = await addAssistant(store, runtime, { agent: 'codex', folderPath: '/notes' })
    expect(other.folderWorkspaceId).not.toBe(first.folderWorkspaceId)
    removeAssistant(store, { id: other.id })
    const back = await addAssistant(store, runtime, { agent: 'claude', folderPath: '/notes' })
    expect(back.folderWorkspaceId).toBe(first.folderWorkspaceId)

    // A second pin of the same pair while the first is pinned gets its own workspace.
    const second = await addAssistant(store, runtime, { agent: 'claude', folderPath: '/notes' })
    expect(second.folderWorkspaceId).not.toBe(first.folderWorkspaceId)
  })
})

describe('pinning an assistant chat', () => {
  it('unpins a chat pinned under its Orca id once the row knows its agent session', async () => {
    const { store, runtime, listed } = harness()
    const { id } = await addAssistant(store, runtime, { agent: 'claude', folderPath: '/notes' })
    pinAssistantChat(store, { id, key: 'other', title: 'Other', pinned: true })
    // Pinned as a draft, before its first turn gave it an agent session.
    pinAssistantChat(store, { id, key: 'orca-1', title: 'Draft', pinned: true })
    pinAssistantChat(store, { id, key: 'last', title: 'Last', pinned: true })
    const aliases = ['orca-1', 'agent-2']

    pinAssistantChat(store, { id, key: 'agent-2', title: 'Named', pinned: true, aliases })
    expect(listed()[0].pinnedChats?.map((pin) => pin.key)).toEqual(['other', 'agent-2', 'last'])

    pinAssistantChat(store, { id, key: 'agent-2', title: 'Named', pinned: false, aliases })
    expect(listed()[0].pinnedChats?.map((pin) => pin.key)).toEqual(['other', 'last'])
  })
})

describe('assistants from the CLI', () => {
  it('pins an agent to a folder once, and unpins it by agent and folder', async () => {
    const { store, runtime, listed } = harness()
    const first = await pinAssistantOnce(store, runtime, { agent: 'claude', folderPath: '/notes' })
    const again = await pinAssistantOnce(store, runtime, {
      agent: 'claude',
      folderPath: '/notes/../notes'
    })
    expect(first).toMatchObject({ created: true, folderPath: '/notes' })
    expect(again).toMatchObject({ created: false, id: first.id })
    expect(listed()).toHaveLength(1)

    expect(
      unpinAssistantMatching(store, { agent: 'claude', folderPath: '/other' }).removed
    ).toEqual([])
    const { removed } = unpinAssistantMatching(store, { agent: 'claude', folderPath: '/notes' })
    expect(removed.map((entry) => entry.id)).toEqual([first.id])
    expect(listed()).toEqual([])
  })
})
