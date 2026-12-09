/** Columns of workspace ids, left to right; each column's cells top to bottom. */
export type GridViewColumns = readonly (readonly string[])[]

export const GRID_VIEW_MAX_COLUMNS = 4
export const GRID_VIEW_MAX_CELLS_PER_COLUMN = 3

export type GridViewCellRect = {
  workspaceId: string
  /** Fractions of the grid area, 0..1. */
  left: number
  top: number
  width: number
  height: number
}

export function gridViewWorkspaceIds(columns: GridViewColumns): string[] {
  return columns.flat()
}

/** Adds a new column while there is room, else fills the first column with a free cell; null when full. */
export function addToGridView(
  columns: GridViewColumns,
  workspaceId: string
): GridViewColumns | null {
  if (columns.some((column) => column.includes(workspaceId))) {
    return columns
  }
  if (columns.length < GRID_VIEW_MAX_COLUMNS) {
    return [...columns, [workspaceId]]
  }
  const index = columns.findIndex((column) => column.length < GRID_VIEW_MAX_CELLS_PER_COLUMN)
  if (index === -1) {
    return null
  }
  return columns.map((column, i) => (i === index ? [...column, workspaceId] : column))
}

/** Equal-width columns; equal-height cells within each column. */
export function layoutGridView(columns: GridViewColumns): GridViewCellRect[] {
  const width = 1 / columns.length
  return columns.flatMap((column, columnIndex) =>
    column.map((workspaceId, cellIndex) => ({
      workspaceId,
      left: columnIndex * width,
      top: cellIndex / column.length,
      width,
      height: 1 / column.length
    }))
  )
}
