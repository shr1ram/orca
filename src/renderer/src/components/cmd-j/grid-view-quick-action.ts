import { LayoutGrid } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { closeGridView, hasGridView } from '@/lib/workspace/grid-view/grid-view-store'
import type { CmdJQuickAction } from './quick-actions'

// Temporary way out of the grid view until the cell × and "Close view" shortcut land.
export function getCloseGridViewQuickAction(): CmdJQuickAction {
  return {
    id: 'close-grid-view',
    kind: 'action',
    title: translate('gridView.palette.closeView', 'Close View'),
    description: translate(
      'gridView.palette.closeViewDescription',
      'End the grid view; its workspaces keep running.'
    ),
    icon: LayoutGrid,
    verbKeywords: [
      translate('gridView.palette.verbs.closeGrid', 'close grid'),
      translate('gridView.palette.verbs.closeView', 'close view')
    ],
    isAvailable: () =>
      hasGridView() ? { available: true } : { available: false, reason: 'no-active-group' },
    run: async () => {
      closeGridView()
      return { status: 'ok' }
    }
  }
}
