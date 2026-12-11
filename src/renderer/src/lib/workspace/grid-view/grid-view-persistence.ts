import {
  GRID_VIEW_MAX_CELLS_PER_COLUMN,
  GRID_VIEW_MAX_COLUMNS,
  gridViewWorkspaceIds,
  type GridViewColumns
} from './grid-view-layout'
import {
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'

export type GridViewSnapshot = {
  columns: GridViewColumns
  focused: boolean
  returnWorkspaceId: string | null
  hostByWorkspaceId: Readonly<Record<string, ExecutionHostId>>
  /** Cells tagged "come back later". */
  laterByWorkspaceId: Readonly<Record<string, true>>
}

// Legacy localStorage key, migrated to the main-process file once (see loadSavedGridView).
export const GRID_VIEW_STORAGE_KEY = 'orca.gridView.v1'

export function serializeGridView(snapshot: GridViewSnapshot): string {
  return JSON.stringify({
    columns: snapshot.columns,
    focused: snapshot.focused,
    returnWorkspaceId: snapshot.returnWorkspaceId,
    hostByWorkspaceId: snapshot.hostByWorkspaceId,
    later: Object.keys(snapshot.laterByWorkspaceId)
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
  const record: {
    columns?: unknown
    focused?: unknown
    returnWorkspaceId?: unknown
    hostByWorkspaceId?: unknown
    later?: unknown
  } = value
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
  const hostByWorkspaceId: Record<string, ExecutionHostId> = {}
  if (typeof record.hostByWorkspaceId === 'object' && record.hostByWorkspaceId !== null) {
    for (const [id, host] of Object.entries(record.hostByWorkspaceId)) {
      const hostId = typeof host === 'string' ? normalizeExecutionHostId(host) : null
      if (hostId && seen.has(id)) {
        hostByWorkspaceId[id] = hostId
      }
    }
  }
  const laterByWorkspaceId: Record<string, true> = {}
  if (Array.isArray(record.later)) {
    for (const id of record.later) {
      if (typeof id === 'string' && seen.has(id)) {
        laterByWorkspaceId[id] = true
      }
    }
  }
  return {
    columns,
    focused: record.focused === true,
    returnWorkspaceId,
    hostByWorkspaceId,
    laterByWorkspaceId
  }
}

function gridViewStateApi(): NonNullable<typeof window.api.gridViewState> | null {
  return (typeof window === 'undefined' ? undefined : window.api?.gridViewState) ?? null
}

function forgetLegacyGridView(): void {
  try {
    globalThis.localStorage?.removeItem(GRID_VIEW_STORAGE_KEY)
  } catch {
    // Storage unavailable: nothing to forget.
  }
}

/** Earlier builds kept the view in localStorage, which a force-quit can lose; read it once to move it. */
function readLegacyGridView(): GridViewSnapshot | null {
  try {
    return parseGridView(globalThis.localStorage?.getItem(GRID_VIEW_STORAGE_KEY) ?? null)
  } catch {
    return null
  }
}

/** The view this profile saved, through the desktop's main process; null off desktop. */
export async function loadSavedGridView(): Promise<GridViewSnapshot | null> {
  const api = gridViewStateApi()
  return api ? parseGridView(await api.read().catch(() => null)) : null
}

/**
 * Earlier builds kept one grid for every profile (a file at the data root, before that localStorage).
 * A profile without its own takes one only when every cell is one of its workspaces, so another
 * profile's grid stays for that profile. The source is removed only once main has this profile's copy
 * on disk, both in main's write chain, which quit waits for.
 */
export async function adoptLegacyGridView(
  isOwnWorkspace: (workspaceId: string) => boolean
): Promise<GridViewSnapshot | null> {
  const api = gridViewStateApi()
  if (!api) {
    return null
  }
  const sources = [
    {
      snapshot: parseGridView(await api.readLegacy().catch(() => null)),
      forget: () => api.forgetLegacy().catch(() => false)
    },
    { snapshot: readLegacyGridView(), forget: async () => forgetLegacyGridView() }
  ]
  for (const { snapshot, forget } of sources) {
    if (snapshot && gridViewWorkspaceIds(snapshot.columns).every(isOwnWorkspace)) {
      if (!(await api.write(serializeGridView(snapshot)).catch(() => false))) {
        return null
      }
      await forget()
      return snapshot
    }
  }
  return null
}

export function saveGridView(snapshot: GridViewSnapshot): void {
  void gridViewStateApi()
    ?.write(snapshot.columns.length > 0 ? serializeGridView(snapshot) : null)
    .catch(() => false)
}
