import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useGridViewColumns } from '@/lib/workspace/grid-view/grid-view-store'
import { pruneGridView } from '@/lib/workspace/grid-view/grid-view-core-store'
import { gridViewWorkspaceIds } from '@/lib/workspace/grid-view/grid-view-layout'
import { isWorktreeRetiredByRemoval } from '../../../../../shared/worktree/removal/removal-visibility'

/**
 * Once Orca's first authoritative listing has settled, cells whose workspace it no longer knows (moved,
 * rekeyed by a WSL path change, or removed while Orca was closed) leave the view.
 */
export function useGridViewPruning(): void {
  const columns = useGridViewColumns()
  const missing = useAppStore((state) => {
    if (!state.hasHydratedWorktreePurge) {
      return ''
    }
    return gridViewWorkspaceIds(columns)
      .filter((workspaceId) => {
        const workspace = state.getKnownWorktreeById(workspaceId)
        return !workspace || isWorktreeRetiredByRemoval(workspace)
      })
      .join('\n')
  })
  useEffect(() => {
    if (missing) {
      const gone = new Set(missing.split('\n'))
      pruneGridView((workspaceId) => !gone.has(workspaceId))
    }
  }, [missing])
}
