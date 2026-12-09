import { useMemo } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { useAppStore } from '@/store'
import { addToGridView, gridViewWorkspaceIds, type GridViewColumns } from './grid-view-layout'

// Desktop window state only: never persisted to the runtime or synced to paired clients.
type GridViewState = { columns: GridViewColumns }

const EMPTY: GridViewColumns = []
export const gridViewStore = createStore<GridViewState>(() => ({ columns: EMPTY }))

function isWebClient(): boolean {
  return (globalThis as { __ORCA_WEB_CLIENT__?: boolean }).__ORCA_WEB_CLIENT__ === true
}

export function canUseGridView(): boolean {
  return !isWebClient()
}

/** Starts the view with the active workspace beside the added one; false when the view is full. */
export function addWorkspaceToGridView(
  workspaceId: string,
  activeWorkspaceId: string | null
): boolean {
  let columns = gridViewStore.getState().columns
  if (columns.length === 0 && activeWorkspaceId && activeWorkspaceId !== workspaceId) {
    columns = [[activeWorkspaceId]]
  }
  const next = addToGridView(columns, workspaceId)
  if (!next) {
    return false
  }
  gridViewStore.setState({ columns: next })
  return true
}

export function setGridViewColumns(columns: GridViewColumns): void {
  gridViewStore.setState({ columns })
}

export function closeGridView(): void {
  gridViewStore.setState({ columns: EMPTY })
}

export function hasGridView(): boolean {
  return gridViewStore.getState().columns.length > 0
}

/** The grid shows while its workspaces include the active one; otherwise only the active one shows. */
export function shownGridColumns(
  columns: GridViewColumns,
  activeWorkspaceId: string | null
): GridViewColumns | null {
  return activeWorkspaceId && columns.some((column) => column.includes(activeWorkspaceId))
    ? columns
    : null
}

/** Workspaces on screen in the terminal workbench ("shown"); only the active one owns input. */
export function getShownWorkspaceIds(
  columns: GridViewColumns,
  activeWorkspaceId: string | null
): readonly string[] {
  const grid = shownGridColumns(columns, activeWorkspaceId)
  return grid ? gridViewWorkspaceIds(grid) : activeWorkspaceId ? [activeWorkspaceId] : EMPTY_IDS
}

const EMPTY_IDS: readonly string[] = []

export function useGridViewColumns(): GridViewColumns {
  return useStore(gridViewStore, (state) => state.columns)
}

export function useShownGridColumns(): GridViewColumns | null {
  const columns = useGridViewColumns()
  const activeWorkspaceId = useAppStore((state) => state.activeWorktreeId)
  return shownGridColumns(columns, activeWorkspaceId)
}

export function useIsGridViewShown(): boolean {
  const activeView = useAppStore((state) => state.activeView)
  return useShownGridColumns() !== null && activeView === 'terminal'
}

export function useShownWorkspaceIds(activeWorkspaceId: string | null): ReadonlySet<string> {
  const columns = useGridViewColumns()
  return useMemo(
    () => new Set(getShownWorkspaceIds(columns, activeWorkspaceId)),
    [columns, activeWorkspaceId]
  )
}
