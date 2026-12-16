import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'
import { translateSearchKeyword } from '../search/settings-search-keywords'

// Split out of chat-behavior-search.ts, which is at its line limit.
export const getChatRefreshFromAgentSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry & { targetSectionId: string; description: string } => ({
    targetSectionId: 'chat-refresh-from-agent',
    title: translate(
      'components.settings.nativeChat.refreshFromAgentTitle',
      'Bring in turns made outside Orca'
    ),
    description: translate(
      'components.settings.nativeChat.refreshFromAgentCopy',
      "While an idle chat is shown, Orca asks its agent every 45 seconds whether the conversation went on elsewhere, such as on the agent's website, and adds the new turns. Only for agents that list and reopen their conversations. Refresh from agent in the chat's header does this on request."
    ),
    keywords: [
      ...translateSearchKeyword(
        'components.settings.nativeChat.refreshFromAgentSearchSync',
        'sync'
      ),
      ...translateSearchKeyword(
        'components.settings.nativeChat.refreshFromAgentSearchRefresh',
        'refresh'
      )
    ]
  })
)
