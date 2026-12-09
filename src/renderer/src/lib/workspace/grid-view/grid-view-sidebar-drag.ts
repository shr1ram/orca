import { createStore } from 'zustand/vanilla'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { insertIntoGridView, type GridViewColumns, type GridViewDropSide } from './grid-view-layout'
import { setGridViewColumns } from './grid-view-store'

// Bridge from the sidebar's pointer drag (not HTML5 drag) to the grid's drop layer.
type SidebarDragPointer = { x: number; y: number } | null

export type GridViewDropTarget = {
  /** The layout the drop applies to: the shown grid, or the active workspace alone. */
  columns: GridViewColumns
  anchorId: string
  side: GridViewDropSide
}

/** Null when the point is outside the grid; a null target means over the grid but not droppable there. */
type DropResolver = (x: number, y: number) => { target: GridViewDropTarget | null } | null

const sidebarDragStore = createStore<{ pointer: SidebarDragPointer }>(() => ({ pointer: null }))
let resolveDrop: DropResolver | null = null

export function subscribeGridViewSidebarDrag(
  listener: (pointer: SidebarDragPointer) => void
): () => void {
  return sidebarDragStore.subscribe((state) => listener(state.pointer))
}

export function registerGridViewDropResolver(resolver: DropResolver): () => void {
  resolveDrop = resolver
  return () => {
    if (resolveDrop === resolver) {
      resolveDrop = null
    }
  }
}

/** A lone workspace has nothing to reorder in the sidebar, but can still be dragged into the grid. */
export function hasGridViewDropTarget(): boolean {
  return resolveDrop !== null
}

export function trackGridViewSidebarDrag(x: number, y: number): void {
  sidebarDragStore.setState({ pointer: { x, y } })
}

export function endGridViewSidebarDrag(): void {
  sidebarDragStore.setState({ pointer: null })
}

/** True when the release landed on the grid, which then owns the drop (even a refused one). */
export function commitGridViewSidebarDrop(
  x: number,
  y: number,
  workspaceIds: readonly string[]
): boolean {
  const hit = resolveDrop?.(x, y) ?? null
  endGridViewSidebarDrag()
  if (!hit) {
    return false
  }
  const [workspaceId] = workspaceIds
  const next =
    hit.target && workspaceId
      ? insertIntoGridView(hit.target.columns, workspaceId, hit.target.anchorId, hit.target.side)
      : null
  if (next && workspaceId) {
    setGridViewColumns(next)
    activateAndRevealWorkspace(workspaceId)
  }
  return true
}
