import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { pruneGridView } from '@/lib/workspace/grid-view/grid-view-core-store'
import { isWorktreeRetiredByRemoval } from '../../../../../shared/worktree/removal/removal-visibility'

// Once per window: later, a cell missing from the catalog may only be on a host that went offline.
let reconciledAfterHydration = false

/**
 * When Orca's first complete, authoritative listing settles (every repo and host answered), cells it
 * does not know (moved, rekeyed by a WSL path change, removed while Orca was closed) leave the view.
 * Offline or slow hosts, an unstarted WSL or a hydrating profile hold that listing back, so their cells
 * stay; after it, only explicit removals (the terminal-state purge) drop cells.
 */
export function useGridViewPruning(): void {
  const hydrated = useAppStoreKey('hasHydratedWorktreePurge')
  useEffect(() => {
    if (!hydrated || reconciledAfterHydration) {
      return
    }
    reconciledAfterHydration = true
    const state = useAppStore.getState()
    pruneGridView((workspaceId) => {
      const workspace = state.getKnownWorktreeById(workspaceId)
      return workspace !== undefined && !isWorktreeRetiredByRemoval(workspace)
    })
  }, [hydrated])
}
