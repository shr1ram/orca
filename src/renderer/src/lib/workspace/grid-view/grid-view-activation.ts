import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { getShownWorkspaceIds, gridViewStore } from './grid-view-store'

/** A press inside a grid cell makes its workspace the active one (keyboard, sidebar, shortcuts). */
export function activateGridCell(workspaceId: string): void {
  const { activeWorktreeId, activeView } = useAppStore.getState()
  if (activeView !== 'terminal' || activeWorktreeId === workspaceId) {
    return
  }
  const shown = getShownWorkspaceIds(gridViewStore.getState().columns, activeWorktreeId)
  if (shown.includes(workspaceId)) {
    activateAndRevealWorkspace(workspaceId)
  }
}
