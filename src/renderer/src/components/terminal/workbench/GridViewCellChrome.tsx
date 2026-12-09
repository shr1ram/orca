import type React from 'react'
import { useOptionalShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { withShortcutHint } from '@/lib/keyboard/with-shortcut-hint'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useWorktreeMap } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import type { GridViewCellRect } from '@/lib/workspace/grid-view/grid-view-layout'
import { LayoutGrid, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  activateGridCell,
  backToGridView,
  focusGridCell,
  removeGridCell
} from '@/lib/workspace/grid-view/grid-view-activation'
import { cn } from '@/lib/class-names'
import { useGridCellHeaderDrag } from './use-grid-cell-header-drag'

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
  mode,
  isActive
}: {
  rect: GridViewCellRect
  path: string
  /** Row by row, left to right; null for a workspace shown in focus mode from outside the view. */
  number: number | null
  /** 'focus': the workspace shows alone and the header offers the way back to the view. */
  mode: 'grid' | 'focus'
  isActive: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const title = useWorkspaceTitle(rect.workspaceId, path)
  const inGrid = mode === 'grid'
  const startHeaderDrag = useGridCellHeaderDrag(rect.workspaceId)
  const highlighted = inGrid && isActive
  const backShortcut = useOptionalShortcutLabel('gridView.toggleFocus')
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
          inGrid && 'cursor-grab',
          highlighted || !inGrid
            ? 'bg-accent font-medium text-foreground'
            : 'bg-background text-muted-foreground'
        )}
        style={{ ...box, height: GRID_VIEW_CELL_HEADER_PX }}
        data-grid-view-cell-header={rect.workspaceId}
        data-current={highlighted ? 'true' : undefined}
        onPointerDown={(event) => {
          activateGridCell(rect.workspaceId)
          if (inGrid) {
            startHeaderDrag(event)
          }
        }}
        onDoubleClick={inGrid ? () => focusGridCell(rect.workspaceId) : undefined}
      >
        {number !== null ? (
          <button
            type="button"
            className={cn(
              'flex h-4 min-w-4 shrink-0 items-center justify-center rounded px-1 text-3xs font-semibold tabular-nums',
              highlighted ? 'bg-grid-view-active text-white' : 'bg-muted text-muted-foreground',
              inGrid && 'hover:bg-grid-view-active hover:text-white'
            )}
            data-grid-view-cell-number={number}
            disabled={!inGrid}
            title={inGrid ? t('gridView.cell.focus', 'Show alone') : undefined}
            onClick={() => focusGridCell(rect.workspaceId)}
          >
            {number}
          </button>
        ) : null}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {inGrid ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t('gridView.cell.remove', 'Remove from view')}
            title={t('gridView.cell.remove', 'Remove from view')}
            onClick={() => removeGridCell(rect.workspaceId)}
            data-grid-view-cell-remove=""
          >
            <X />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="xs"
            onClick={backToGridView}
            title={withShortcutHint(t('gridView.cell.back', 'Back to view'), backShortcut)}
            data-grid-view-back=""
          >
            <LayoutGrid />
            {t('gridView.cell.back', 'Back to view')}
          </Button>
        )}
      </div>
      {highlighted ? (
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
