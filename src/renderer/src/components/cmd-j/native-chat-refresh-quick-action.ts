import { RefreshCw } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { AppState } from '@/store/types'
import { requestNativeChatRefreshFromAgent } from '@/runtime/native-chat/refresh/structured-agent-session-refresh-from-agent'
import type { CmdJQuickAction } from './quick-actions'
import type { CmdJQuickActionContext } from './quick-action-context'

/** The chat session of the active group's active tab, when that tab is a chat. */
export function resolveActiveChatSessionId(
  state: Pick<AppState, 'activeView' | 'groupsByWorktree' | 'unifiedTabsByWorktree'>,
  worktreeId: string | null,
  groupId: string | null
): string | null {
  if (state.activeView !== 'terminal' || !worktreeId || !groupId) {
    return null
  }
  const group = (state.groupsByWorktree?.[worktreeId] ?? []).find((entry) => entry.id === groupId)
  const tab = (state.unifiedTabsByWorktree?.[worktreeId] ?? []).find(
    (entry) => entry.id === group?.activeTabId && entry.groupId === groupId
  )
  return tab?.contentType === 'agent-session' ? tab.entityId : null
}

function availability(ctx: CmdJQuickActionContext) {
  return ctx.activeChatSessionId
    ? ({ available: true } as const)
    : ({ available: false, reason: 'no-active-chat' } as const)
}

export function getNativeChatRefreshQuickAction(): CmdJQuickAction {
  const title = translate('components.native-chat.refreshFromAgent.label', 'Refresh from agent')
  return {
    id: 'refresh-chat-from-agent',
    kind: 'action',
    title,
    description: translate(
      'components.native-chat.refreshFromAgent.paletteDescription',
      'Read the active chat from its agent again, adding turns made outside Orca.'
    ),
    icon: RefreshCw,
    verbKeywords: [
      title,
      translate('components.native-chat.refreshFromAgent.verbs.refreshChat', 'refresh chat'),
      translate('components.native-chat.refreshFromAgent.verbs.reloadChat', 'reload chat'),
      translate('components.native-chat.refreshFromAgent.verbs.syncChat', 'sync chat')
    ],
    isAvailable: availability,
    run: async (ctx) => {
      const sessionId = ctx.activeChatSessionId
      return sessionId && requestNativeChatRefreshFromAgent(sessionId)
        ? { status: 'ok' }
        : { status: 'unavailable', reason: 'no-active-chat' }
    }
  }
}
