import { LayoutGrid } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { addToGridView } from '@/lib/workspace/grid-view/grid-view-layout'
import {
  addWorkspaceToGridView,
  useCanUseGridView,
  useGridViewColumns
} from '@/lib/workspace/grid-view/grid-view-store'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** Adds the workspace to the grid view and makes it active, which also mounts its surface. */
export function AddToGridViewMenuItem({
  worktreeId,
  disabled
}: {
  worktreeId: string
  disabled: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const columns = useGridViewColumns()
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const available = useCanUseGridView()
  if (!available) {
    return null
  }
  const inView = columns.some((column) => column.includes(worktreeId))
  const full = !inView && addToGridView(columns, worktreeId) === null
  return (
    <DropdownMenuItem
      onSelect={() => {
        if (addWorkspaceToGridView(worktreeId, activeWorktreeId)) {
          activateAndRevealWorkspace(worktreeId)
        }
      }}
      disabled={disabled || inView || full}
    >
      <LayoutGrid className="size-3.5" />
      {full
        ? t('gridView.menu.viewFull', 'View Is Full')
        : t('gridView.menu.addToView', 'Add to View')}
    </DropdownMenuItem>
  )
}
