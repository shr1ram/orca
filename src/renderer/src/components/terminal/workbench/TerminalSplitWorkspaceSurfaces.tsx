import { useMemo } from 'react'
import { useAnyBrowserGuestNeedsPaint } from '../../browser-pane/host-guest/retention/browser-guest-paint-retention'
import { NativeChatSurfaceHost } from '../../native-chat/pane/routing/NativeChatSurfaceHost'
import { WorktreeSplitSurface } from './TerminalWorktreeSplitSurface'
import { selectParkedEquivalentMountTabIds } from '../workspace-mounting/startup-terminal-tab-hold'
import { hasPendingBackgroundMounts } from '../workspace-mounting/activation-deferred-tab-admission'
import type { TerminalController } from './use-terminal-controller'
import { GridViewCellChrome, gridViewCellBodyStyle } from './GridViewCellChrome'
import { canUseGridView, useShownGridColumns } from '@/lib/workspace/grid-view/grid-view-store'
import { GridViewDropLayer } from './GridViewDropLayer'
import {
  layoutGridView,
  numberGridViewCells,
  type GridViewCellRect,
  type GridViewColumns
} from '@/lib/workspace/grid-view/grid-view-layout'
import { activateGridCell } from '@/lib/workspace/grid-view/grid-view-activation'

/** Cell rectangles for workspaces with a surface; style objects keep identity while the layout holds. */
function useGridCells(
  columns: GridViewColumns | null,
  surfaceIds: ReadonlySet<string>
): {
  columns: GridViewColumns
  rects: GridViewCellRect[]
  bodyStyleById: Map<string, React.CSSProperties>
  numberById: Map<string, number>
} {
  return useMemo(() => {
    const visibleColumns = (columns ?? [])
      .map((column) => column.filter((id) => surfaceIds.has(id)))
      .filter((column) => column.length > 0)
    const rects = layoutGridView(visibleColumns)
    return {
      columns: visibleColumns,
      rects,
      bodyStyleById: new Map(rects.map((rect) => [rect.workspaceId, gridViewCellBodyStyle(rect)])),
      numberById: numberGridViewCells(rects)
    }
  }, [columns, surfaceIds])
}

export function TerminalSplitWorkspaceSurfaces({
  controller
}: {
  controller: TerminalController
}): React.JSX.Element | null {
  const {
    activationDeferredMountTabIdsByWorktreeRef,
    activeGroupIdByWorktree,
    activeView,
    activityTerminalPortals,
    anyMountedWorktreeHasLayout,
    backgroundMountTabIdsByWorktreeRef,
    effectiveActiveLayout,
    effectiveParkedTerminalWorktreeIds,
    forceParkedTerminalWorktreeIds,
    getEffectiveLayoutForWorktree,
    prewarmLeasesRef,
    measurableBackgroundWorktreeIdsRef,
    mountedWorktreeIdsRef,
    renderedActiveWorktreeId,
    shownWorktreeIds,
    startupTerminalTabHold,
    workspaceSurfaceIdSet,
    workspaceSurfaces
  } = controller
  const shownGridColumns = useShownGridColumns()
  const cells = useGridCells(
    activeView === 'terminal' ? shownGridColumns : null,
    workspaceSurfaceIdSet
  )
  // Every browser guest has this and TerminalSurface as ancestors; both must allow compositing for remote control to receive frames.
  const retainBrowserGuestPaint = useAnyBrowserGuestNeedsPaint(!effectiveActiveLayout)
  if (!anyMountedWorktreeHasLayout) {
    return null
  }
  const chatsShown = activeView === 'terminal' && Boolean(effectiveActiveLayout)
  const activeChatWorktreeId = chatsShown ? renderedActiveWorktreeId : null
  return (
    <div
      className={`relative flex flex-1 min-w-0 min-h-0 overflow-hidden${
        effectiveActiveLayout
          ? ''
          : retainBrowserGuestPaint
            ? ' opacity-0 pointer-events-none'
            : ' hidden'
      }`}
    >
      {workspaceSurfaces
        .filter((workspace) => mountedWorktreeIdsRef.current.has(workspace.id))
        .map((workspace) => {
          const layout = getEffectiveLayoutForWorktree(workspace.id)
          if (!layout) {
            return null
          }
          const isVisible = activeView === 'terminal' && shownWorktreeIds.has(workspace.id)
          const cellStyle = cells.bodyStyleById.get(workspace.id)
          const shouldMeasureHiddenWorktree =
            !isVisible && measurableBackgroundWorktreeIdsRef.current.has(workspace.id)
          const shouldColdParkTerminalPanes =
            !isVisible &&
            !shouldMeasureHiddenWorktree &&
            effectiveParkedTerminalWorktreeIds.has(workspace.id)
          return (
            <WorktreeSplitSurface
              key={`tab-groups-${workspace.id}`}
              worktreeId={workspace.id}
              worktreePath={workspace.path}
              layout={layout}
              focusedGroupId={activeGroupIdByWorktree[workspace.id]}
              isVisible={isVisible}
              cellStyle={cellStyle}
              onCellPointerDown={cellStyle ? activateGridCell : undefined}
              shouldMeasureHiddenWorktree={shouldMeasureHiddenWorktree}
              prewarmStage={
                shouldMeasureHiddenWorktree
                  ? (prewarmLeasesRef.current.get(workspace.id) ?? null)
                  : null
              }
              shouldColdParkTerminalPanes={shouldColdParkTerminalPanes}
              isForceParked={forceParkedTerminalWorktreeIds.has(workspace.id)}
              activityTerminalPortals={activityTerminalPortals}
              backgroundMountTabIds={
                backgroundMountTabIdsByWorktreeRef.current.get(workspace.id) ?? null
              }
              hasPendingBackgroundMounts={hasPendingBackgroundMounts(
                backgroundMountTabIdsByWorktreeRef.current.get(workspace.id) ?? null
              )}
              activationDeferredMountTabIds={selectParkedEquivalentMountTabIds(
                activationDeferredMountTabIdsByWorktreeRef.current.get(workspace.id),
                startupTerminalTabHold,
                workspace.id
              )}
            />
          )
        })}
      {cells.rects.map((rect) => (
        <GridViewCellChrome
          key={`grid-cell-${rect.workspaceId}`}
          rect={rect}
          path={workspaceSurfaces.find((surface) => surface.id === rect.workspaceId)?.path ?? ''}
          number={cells.numberById.get(rect.workspaceId) ?? 0}
          isActive={rect.workspaceId === renderedActiveWorktreeId}
        />
      ))}
      {chatsShown && renderedActiveWorktreeId && canUseGridView() ? (
        <GridViewDropLayer
          columns={cells.rects.length > 0 ? cells.columns : [[renderedActiveWorktreeId]]}
          rects={
            cells.rects.length > 0 ? cells.rects : layoutGridView([[renderedActiveWorktreeId]])
          }
        />
      ) : null}
      <NativeChatSurfaceHost
        activeWorktreeId={activeChatWorktreeId}
        shownWorktreeIds={chatsShown ? shownWorktreeIds : null}
        isTerminalViewActive={activeView === 'terminal'}
      />
    </div>
  )
}
