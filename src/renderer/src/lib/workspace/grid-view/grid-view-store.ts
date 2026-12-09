import { useMemo } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  addToGridView,
  gridViewWorkspaceIds,
  removeFromGridView,
  type GridViewColumns
} from './grid-view-layout'
import { loadSavedGridView, saveGridView } from './grid-view-persistence'
import type { GridViewScreen } from '../../../../../shared/keybindings/grid-view-shortcuts'

// Desktop window state only: never synced to paired clients.
export type GridViewState = {
  columns: GridViewColumns
  /** Focus mode: the active workspace shows alone, with a way back to the view. */
  focused: boolean
  /** The cell to return to when focus mode left the grid for a workspace outside it. */
  returnWorkspaceId: string | null
}

const EMPTY: GridViewColumns = []
const CLOSED: GridViewState = { columns: EMPTY, focused: false, returnWorkspaceId: null }

function isWebClient(): boolean {
  return (globalThis as { __ORCA_WEB_CLIENT__?: boolean }).__ORCA_WEB_CLIENT__ === true
}

function isGridViewSettingOn(): boolean {
  return useAppStore.getState().settings?.experimentalGridView !== false
}

/** Desktop only, behind Settings → Experimental → Grid view. */
export function canUseGridView(): boolean {
  return !isWebClient() && isGridViewSettingOn()
}

export function useCanUseGridView(): boolean {
  const settingOn = useAppStore((state) => state.settings?.experimentalGridView !== false)
  return !isWebClient() && settingOn
}

// The view a restart left open comes back; cells whose workspace is gone are skipped when drawn.
export const gridViewStore = createStore<GridViewState>(() => CLOSED)

// The view a restart (or crash) left open comes back from the main-process file; cells whose
// workspace is gone are skipped when drawn. Nothing is saved until that load settles.
const SAVE_DEBOUNCE_MS = 100
let hydrated = false
let saveTimer: ReturnType<typeof setTimeout> | null = null
gridViewStore.subscribe(() => {
  if (!hydrated) {
    return
  }
  if (saveTimer) {
    clearTimeout(saveTimer)
  }
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveGridView(gridViewStore.getState())
  }, SAVE_DEBOUNCE_MS)
})
if (!isWebClient()) {
  void loadSavedGridView().then((saved) => {
    // A view built before the load answered wins over the saved one.
    if (saved && gridViewStore.getState() === CLOSED) {
      gridViewStore.setState(saved)
    }
    hydrated = true
    if (gridViewStore.getState() !== CLOSED || saved) {
      saveGridView(gridViewStore.getState())
    }
  })
}

function inGrid(columns: GridViewColumns, workspaceId: string | null): boolean {
  return workspaceId !== null && columns.some((column) => column.includes(workspaceId))
}

/** Starts the view with the active workspace beside the added one; false when the view is full. */
export function addWorkspaceToGridView(
  workspaceId: string,
  activeWorkspaceId: string | null
): boolean {
  if (!canUseGridView()) {
    return false
  }
  let columns = gridViewStore.getState().columns
  if (columns.length === 0 && activeWorkspaceId && activeWorkspaceId !== workspaceId) {
    columns = [[activeWorkspaceId]]
  }
  const next = addToGridView(columns, workspaceId)
  if (!next) {
    return false
  }
  setGridViewColumns(next)
  return true
}

export function setGridViewColumns(columns: GridViewColumns): void {
  gridViewStore.setState({ columns, focused: false })
}

/** Removes a cell; a view left with one cell ends, since one cell is just the normal layout. */
export function removeWorkspaceFromGridView(workspaceId: string): void {
  const columns = removeFromGridView(gridViewStore.getState().columns, workspaceId)
  if (gridViewWorkspaceIds(columns).length < 2) {
    closeGridView()
    return
  }
  gridViewStore.setState({ columns })
}

export function closeGridView(): void {
  gridViewStore.setState(CLOSED)
}

export function hasGridView(): boolean {
  return gridViewStore.getState().columns.length > 0
}

/** Shows the active workspace alone; remembers the grid cell to go back to. */
export function enterGridViewFocus(activeWorkspaceId: string | null): void {
  const state = gridViewStore.getState()
  if (state.columns.length === 0) {
    return
  }
  gridViewStore.setState({
    focused: true,
    returnWorkspaceId: inGrid(state.columns, activeWorkspaceId)
      ? activeWorkspaceId
      : state.returnWorkspaceId
  })
}

/** Leaves focus mode; returns the workspace to activate when the active one is not in the view. */
export function leaveGridViewFocus(activeWorkspaceId: string | null): string | null {
  const state = gridViewStore.getState()
  gridViewStore.setState({ focused: false })
  if (inGrid(state.columns, activeWorkspaceId)) {
    return null
  }
  return inGrid(state.columns, state.returnWorkspaceId)
    ? state.returnWorkspaceId
    : (state.columns[0]?.[0] ?? null)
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

function selectGridViewState(state: GridViewState): GridViewState {
  return state
}

/** The store holds only grid state, and every setState replaces it, so the whole object is the snapshot. */
export function useGridViewState(): GridViewState {
  return useStore(gridViewStore, selectGridViewState)
}

export function useGridViewColumns(): GridViewColumns {
  return useStore(gridViewStore, (state) => state.columns)
}

export function useShownGridColumns(): GridViewColumns | null {
  const state = useGridViewState()
  const activeWorkspaceId = useAppStoreKey('activeWorktreeId')
  return shownGridColumns(state, activeWorkspaceId)
}

/** The grid on screen, one of its cells alone (focus mode, or another view open), or no grid. */
export function gridViewScreen(
  state: GridViewState,
  activeWorkspaceId: string | null,
  activeView: string
): GridViewScreen {
  if (state.columns.length === 0) {
    return 'none'
  }
  return activeView === 'terminal' && shownGridColumns(state, activeWorkspaceId) ? 'grid' : 'focus'
}

export function useGridViewScreen(): GridViewScreen {
  const state = useGridViewState()
  const activeWorkspaceId = useAppStore((app) => app.activeWorktreeId)
  const activeView = useAppStore((app) => app.activeView)
  return gridViewScreen(state, activeWorkspaceId, activeView)
}

export function useIsGridViewShown(): boolean {
  const activeView = useAppStoreKey('activeView')
  return useShownGridColumns() !== null && activeView === 'terminal'
}

export function useShownWorkspaceIds(activeWorkspaceId: string | null): ReadonlySet<string> {
  const state = useGridViewState()
  return useMemo(
    () => new Set(getShownWorkspaceIds(state, activeWorkspaceId)),
    [state, activeWorkspaceId]
  )
}
