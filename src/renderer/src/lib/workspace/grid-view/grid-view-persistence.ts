import {
  GRID_VIEW_MAX_CELLS_PER_COLUMN,
  GRID_VIEW_MAX_COLUMNS,
  type GridViewColumns
} from './grid-view-layout'

export type GridViewSnapshot = {
  columns: GridViewColumns
  focused: boolean
  returnWorkspaceId: string | null
}

// This window's own storage: the grid is desktop-only and never reaches the runtime or paired clients.
export const GRID_VIEW_STORAGE_KEY = 'orca.gridView.v1'

export function serializeGridView(snapshot: GridViewSnapshot): string {
  return JSON.stringify({
    columns: snapshot.columns,
    focused: snapshot.focused,
    returnWorkspaceId: snapshot.returnWorkspaceId
  })
}

/** A saved view, cut back to the limits with duplicates and empty columns dropped; null if unusable. */
export function parseGridView(raw: string | null): GridViewSnapshot | null {
  if (!raw) {
    return null
  }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || !('columns' in value)) {
    return null
  }
  const record: { columns?: unknown; focused?: unknown; returnWorkspaceId?: unknown } = value
  if (!Array.isArray(record.columns)) {
    return null
  }
  const seen = new Set<string>()
  const columns: string[][] = []
  for (const column of record.columns) {
    if (!Array.isArray(column) || columns.length === GRID_VIEW_MAX_COLUMNS) {
      continue
    }
    const cells: string[] = []
    for (const id of column) {
      if (typeof id === 'string' && id && !seen.has(id)) {
        if (cells.length < GRID_VIEW_MAX_CELLS_PER_COLUMN) {
          seen.add(id)
          cells.push(id)
        }
      }
    }
    if (cells.length > 0) {
      columns.push(cells)
    }
  }
  if (seen.size < 2) {
    return null
  }
  const returnWorkspaceId =
    typeof record.returnWorkspaceId === 'string' && seen.has(record.returnWorkspaceId)
      ? record.returnWorkspaceId
      : null
  return { columns, focused: record.focused === true, returnWorkspaceId }
}

export function readSavedGridView(): GridViewSnapshot | null {
  try {
    return parseGridView(globalThis.localStorage?.getItem(GRID_VIEW_STORAGE_KEY) ?? null)
  } catch {
    return null
  }
}

export function saveGridView(snapshot: GridViewSnapshot): void {
  try {
    if (snapshot.columns.length === 0) {
      globalThis.localStorage?.removeItem(GRID_VIEW_STORAGE_KEY)
    } else {
      globalThis.localStorage?.setItem(GRID_VIEW_STORAGE_KEY, serializeGridView(snapshot))
    }
  } catch {
    // Storage full or unavailable: the view still works for this session.
  }
}
