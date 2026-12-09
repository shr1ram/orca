import type React from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeMap } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import type { GridViewCellRect } from '@/lib/workspace/grid-view/grid-view-layout'
import { activateGridCell } from '@/lib/workspace/grid-view/grid-view-activation'
import { cn } from '@/lib/class-names'

export const GRID_VIEW_CELL_HEADER_PX = 28

function percent(fraction: number): string {
  return `${fraction * 100}%`
}

/** The workspace surface sits below its cell header. */
export function gridViewCellBodyStyle(rect: GridViewCellRect): React.CSSProperties {
  return {
    left: percent(rect.left),
    width: percent(rect.width),
    top: `calc(${percent(rect.top)} + ${GRID_VIEW_CELL_HEADER_PX}px)`,
    height: `calc(${percent(rect.height)} - ${GRID_VIEW_CELL_HEADER_PX}px)`
  }
}

function useWorkspaceTitle(workspaceId: string, path: string): string {
  const worktree = useWorktreeMap().get(workspaceId)
  const repoName = useAppStoreKey(
    'repos',
    (repos) => repos.find((repo) => repo.id === worktree?.repoId)?.displayName
  )
  if (!worktree) {
    return path.split(/[\\/]/).findLast(Boolean) ?? path
  }
  const name = worktree.displayName.trim() || worktree.branch.replace(/^refs\/heads\//, '')
  return [repoName, name].filter(Boolean).join(' · ')
}

export function GridViewCellChrome({
  rect,
  path,
  number,
  isActive
}: {
  rect: GridViewCellRect
  path: string
  /** Row by row, left to right. */
  number: number
  isActive: boolean
}): React.JSX.Element {
  const title = useWorkspaceTitle(rect.workspaceId, path)
  const box: React.CSSProperties = {
    left: percent(rect.left),
    width: percent(rect.width),
    top: percent(rect.top),
    height: percent(rect.height)
  }
  return (
    <>
      <div
        className={cn(
          'absolute flex items-center gap-1.5 border-b border-l border-border px-2 text-xs select-none',
          isActive ? 'bg-accent font-medium text-foreground' : 'bg-background text-muted-foreground'
        )}
        style={{ ...box, height: GRID_VIEW_CELL_HEADER_PX }}
        data-grid-view-cell-header={rect.workspaceId}
        data-current={isActive ? 'true' : undefined}
        onPointerDown={() => activateGridCell(rect.workspaceId)}
      >
        <span
          className={cn(
            'flex h-4 min-w-4 shrink-0 items-center justify-center rounded px-1 text-3xs font-semibold tabular-nums',
            isActive ? 'bg-grid-view-active text-white' : 'bg-muted text-muted-foreground'
          )}
          data-grid-view-cell-number={number}
        >
          {number}
        </span>
        <span className="min-w-0 truncate">{title}</span>
      </div>
      {isActive ? (
        // Above retained panes (z-10) so the selection halo isn't covered by cell content.
        <div
          className="pointer-events-none absolute z-20 ring-2 ring-inset ring-grid-view-active"
          style={box}
          aria-hidden
        />
      ) : null}
    </>
  )
}
