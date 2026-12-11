import { expect, it, vi } from 'vitest'

vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspace: () => ({ primaryTabId: null })
}))
vi.mock('@/lib/workspace/activation/sidebar-worktree-activation', () => ({
  resumeEphemeralVmWorkspace: async () => {}
}))

import { useAppStore } from '@/store'
import { gridViewStore } from './grid-view-core-store'
import {
  commitGridViewSidebarDrop,
  onlyFolderWorkspaceKeyOfProjectGroup,
  onlyWorkspaceIdOfRepoOnHost,
  registerGridViewDropResolver
} from './grid-view-sidebar-drag'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'

it('a first drop with no view puts the dropped workspace beside the active one', () => {
  gridViewStore.setState(
    {
      columns: [],
      focused: false,
      returnWorkspaceId: null,
      hostByWorkspaceId: {},
      laterByWorkspaceId: {}
    },
    true
  )
  useAppStore.setState({ activeWorktreeId: 'active', activeWorkspaceExecutionHostId: 'local' })
  // With no view, the workbench offers the active workspace alone as the layout to drop into.
  registerGridViewDropResolver(() => ({
    target: { columns: [['active']], anchorId: 'active', side: 'right' }
  }))

  expect(commitGridViewSidebarDrop(10, 10, ['dropped'], 'local')).toBe(true)

  expect(gridViewStore.getState().columns).toEqual([['active'], ['dropped']])
  expect(gridViewStore.getState().hostByWorkspaceId).toEqual({ active: 'local', dropped: 'local' })
})

it('counts a project’s workspaces on the header’s own host', () => {
  // One repo listed on this computer and on an SSH host, one workspace on each (rows carry their host).
  const state = {
    worktreesByRepo: {
      r: [
        { id: 'r::/local', hostId: 'local' as const },
        { id: 'r::/remote', hostId: 'ssh:box' as const }
      ]
    }
  }
  expect(onlyWorkspaceIdOfRepoOnHost(state, { id: 'r' })).toBe('r::/local')
  expect(onlyWorkspaceIdOfRepoOnHost(state, { id: 'r', connectionId: 'box' })).toBe('r::/remote')
})

it('counts a folder project’s workspaces on the header’s own host', () => {
  const row = { projectGroupId: 'g', isArchived: false }
  const state = {
    folderWorkspaces: [
      { ...row, id: 'f', executionHostId: 'local' as const },
      { ...row, id: 'f', executionHostId: 'ssh:box' as const }
    ]
  }
  expect(onlyFolderWorkspaceKeyOfProjectGroup(state, 'g', 'ssh:box')).toBe(folderWorkspaceKey('f'))
  // Without a host (a header for every host at once) two workspaces are not "only one".
  expect(onlyFolderWorkspaceKeyOfProjectGroup(state, 'g')).toBeNull()
})

it('counts an unstamped folder workspace on its project group’s host', () => {
  // The row has no host of its own; its project group lives on the SSH host.
  const state = {
    folderWorkspaces: [{ id: 'f', projectGroupId: 'g', isArchived: false }],
    projectGroups: [{ id: 'g', connectionId: 'box' }]
  }
  expect(onlyFolderWorkspaceKeyOfProjectGroup(state, 'g', 'ssh:box')).toBe(folderWorkspaceKey('f'))
  expect(onlyFolderWorkspaceKeyOfProjectGroup(state, 'g', 'local')).toBeNull()
})
