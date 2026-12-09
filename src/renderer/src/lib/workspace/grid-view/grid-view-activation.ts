import { useAppStore } from '@/store'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { gridViewWorkspaceIds, layoutGridView, numberGridViewCells } from './grid-view-layout'
import {
  enterGridViewFocus,
  getShownWorkspaceIds,
  gridViewStore,
  leaveGridViewFocus,
  removeWorkspaceFromGridView
} from './grid-view-store'

function activeWorkspaceId(): string | null {
  return useAppStore.getState().activeWorktreeId
}

function activate(workspaceId: string): void {
  if (activeWorkspaceId() !== workspaceId) {
    activateAndRevealWorkspace(workspaceId)
  }
}

/** A press inside a grid cell makes its workspace the active one (keyboard, sidebar, shortcuts). */
export function activateGridCell(workspaceId: string): void {
  const { activeWorktreeId, activeView } = useAppStore.getState()
  if (activeView !== 'terminal' || activeWorktreeId === workspaceId) {
    return
  }
  if (getShownWorkspaceIds(gridViewStore.getState(), activeWorktreeId).includes(workspaceId)) {
    activateAndRevealWorkspace(workspaceId)
  }
}

/** Focus mode on one cell: it shows alone (with the right sidebar) until "Back to view". */
export function focusGridCell(workspaceId: string): void {
  activate(workspaceId)
  enterGridViewFocus(workspaceId)
}

/** ⌥⌘1–9: cell numbers as shown in the headers; false when there is no such cell. */
export function focusGridCellByNumber(cellNumber: number): boolean {
  const numbers = numberGridViewCells(layoutGridView(gridViewStore.getState().columns))
  const workspaceId = [...numbers].find(([, number]) => number === cellNumber)?.[0]
  if (!workspaceId) {
    return false
  }
  focusGridCell(workspaceId)
  return true
}

/** Opening a workspace from the sidebar while a view exists shows it in focus mode. */
export function focusGridViewForSidebarOpen(): void {
  enterGridViewFocus(activeWorkspaceId())
}

export function backToGridView(): void {
  const returnTo = leaveGridViewFocus(activeWorkspaceId())
  if (returnTo) {
    activate(returnTo)
  }
}

/** × on a cell: the workspace leaves the view but keeps running. */
export function removeGridCell(workspaceId: string): void {
  if (activeWorkspaceId() === workspaceId) {
    const next = gridViewWorkspaceIds(gridViewStore.getState().columns).find(
      (id) => id !== workspaceId
    )
    if (next) {
      activate(next)
    }
  }
  removeWorkspaceFromGridView(workspaceId)
}
