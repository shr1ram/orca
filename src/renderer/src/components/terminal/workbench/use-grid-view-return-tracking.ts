import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store'
import { enterGridViewFocus, gridViewStore } from '@/lib/workspace/grid-view/grid-view-store'
import { inGrid } from '@/lib/workspace/grid-view/grid-view-core-store'

/**
 * Leaving the grid for a workspace outside it by any route (⌘J, ⌘1–9, a notification) shows that one
 * alone with Back to view returning to the cell left, as a sidebar open does.
 */
export function useGridViewReturnTracking(): void {
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const previousRef = useRef(activeWorktreeId)
  useEffect(() => {
    const previous = previousRef.current
    previousRef.current = activeWorktreeId
    const { columns } = gridViewStore.getState()
    if (
      previous !== activeWorktreeId &&
      inGrid(columns, previous) &&
      !inGrid(columns, activeWorktreeId)
    ) {
      enterGridViewFocus(previous)
    }
  }, [activeWorktreeId])
}
