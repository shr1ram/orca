import { createStore } from 'zustand/vanilla'
import { gridViewWorkspaceIds, type GridViewColumns } from './grid-view-layout'

// No app-store import: the store's own slices (attention) read what the grid shows.

// Desktop window state only: never synced to paired clients.
export type GridViewState = {
  columns: GridViewColumns
  /** Focus mode: the active workspace shows alone, with a way back to the view. */
  focused: boolean
  /** The cell to return to when focus mode left the grid for a workspace outside it. */
  returnWorkspaceId: string | null
}

const EMPTY: GridViewColumns = []
export const CLOSED: GridViewState = { columns: EMPTY, focused: false, returnWorkspaceId: null }

export const gridViewStore = createStore<GridViewState>(() => CLOSED)

export function inGrid(columns: GridViewColumns, workspaceId: string | null): boolean {
  return workspaceId !== null && columns.some((column) => column.includes(workspaceId))
}

/** The grid shows while not in focus mode and its workspaces include the active one. */
export function shownGridColumns(
  state: GridViewState,
  activeWorkspaceId: string | null
): GridViewColumns | null {
  return !state.focused && inGrid(state.columns, activeWorkspaceId) ? state.columns : null
}

/** Workspaces on screen in the terminal workbench ("shown"); only the active one owns input. */
export function getShownWorkspaceIds(
  state: GridViewState,
  activeWorkspaceId: string | null
): readonly string[] {
  const grid = shownGridColumns(state, activeWorkspaceId)
  return grid ? gridViewWorkspaceIds(grid) : activeWorkspaceId ? [activeWorkspaceId] : EMPTY_IDS
}

const EMPTY_IDS: readonly string[] = []
