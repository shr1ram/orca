import { expect, it, vi } from 'vitest'

vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspace: () => ({ primaryTabId: null })
}))
vi.mock('@/lib/workspace/activation/sidebar-worktree-activation', () => ({
  resumeEphemeralVmWorkspace: async () => {}
}))

import { useAppStore } from '@/store'
import { gridViewStore } from './grid-view-core-store'
import { commitGridViewSidebarDrop, registerGridViewDropResolver } from './grid-view-sidebar-drag'

it('a first drop with no view puts the dropped workspace beside the active one', () => {
  gridViewStore.setState(
    { columns: [], focused: false, returnWorkspaceId: null, hostByWorkspaceId: {} },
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
