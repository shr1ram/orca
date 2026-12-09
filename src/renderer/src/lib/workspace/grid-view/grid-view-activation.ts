import { useAppStore } from '@/store'
import {
  activateAndRevealWorkspace,
  activateAndRevealWorkspaceWithOutcome
} from '@/lib/workspace/activation/worktree-activation'
import {
  gridViewNeighbour,
  gridViewWorkspaceIds,
  layoutGridView,
  numberGridViewCells
} from './grid-view-layout'
import {
  enterGridViewFocus,
  getShownWorkspaceIds,
  gridViewStore,
  leaveGridViewFocus,
  removeWorkspaceFromGridView
} from './grid-view-store'
import { gridCellHost } from './grid-view-core-store'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

function activeWorkspaceId(): string | null {
  return useAppStore.getState().activeWorktreeId
}

/** Opens a cell on the host it was added from, so a host twin opens the chosen copy. */
function revealOptions(workspaceId: string): { executionHostId: ExecutionHostId } | undefined {
  const executionHostId = gridCellHost(workspaceId)
  return executionHostId ? { executionHostId } : undefined
}

function activate(workspaceId: string): void {
  if (activeWorkspaceId() !== workspaceId) {
    activateAndRevealWorkspace(workspaceId, revealOptions(workspaceId))
  }
}

/** A press inside a grid cell makes its workspace the active one (keyboard, sidebar, shortcuts). */
export function activateGridCell(workspaceId: string): void {
  const { activeWorktreeId, activeView } = useAppStore.getState()
  if (activeView !== 'terminal' || activeWorktreeId === workspaceId) {
    return
  }
  if (getShownWorkspaceIds(gridViewStore.getState(), activeWorktreeId).includes(workspaceId)) {
    activateAndRevealWorkspace(workspaceId, revealOptions(workspaceId))
  }
}

/** Focus mode on one cell: it shows alone (with the right sidebar) until "Back to view". */
export function focusGridCell(workspaceId: string): void {
  activate(workspaceId)
  enterGridViewFocus(workspaceId)
}

/** ⌥⌘1–9: makes that cell (numbered as in the headers) active, in the grid; false when there is none. */
export function activateGridCellByNumber(cellNumber: number): boolean {
  const numbers = numberGridViewCells(layoutGridView(gridViewStore.getState().columns))
  const workspaceId = [...numbers].find(([, number]) => number === cellNumber)?.[0]
  if (!workspaceId) {
    return false
  }
  leaveGridViewFocus(activeWorkspaceId())
  activate(workspaceId)
  return true
}

/** ⌥⌘0: the active cell alone from the grid; from focus mode, back to the grid. */
export function toggleGridViewFocus(inGrid: boolean): void {
  const active = activeWorkspaceId()
  if (inGrid && active) {
    focusGridCell(active)
  } else {
    backToGridView()
  }
}

/** ⌥⌘arrows: the neighbouring cell becomes active; nothing at an edge. */
export function activateGridNeighbour(direction: 'left' | 'right' | 'up' | 'down'): void {
  const active = activeWorkspaceId()
  const next = active
    ? gridViewNeighbour(gridViewStore.getState().columns, active, direction)
    : null
  if (next) {
    activate(next)
  }
}

/** Opening a workspace from the sidebar while a view exists shows it in focus mode. */
export function focusGridViewForSidebarOpen(): void {
  enterGridViewFocus(activeWorkspaceId())
}

/** Back to the grid on its cell to return to, or the next cell that still opens when that one cannot. */
export function backToGridView(): void {
  const returnTo = leaveGridViewFocus(activeWorkspaceId())
  if (!returnTo) {
    return
  }
  const candidates = [
    returnTo,
    ...gridViewWorkspaceIds(gridViewStore.getState().columns).filter((id) => id !== returnTo)
  ]
  for (const workspaceId of candidates) {
    if (
      !('refused' in activateAndRevealWorkspaceWithOutcome(workspaceId, revealOptions(workspaceId)))
    ) {
      return
    }
    removeWorkspaceFromGridView(workspaceId)
    if (gridViewStore.getState().columns.length === 0) {
      return
    }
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
