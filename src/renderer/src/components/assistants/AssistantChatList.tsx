import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Pin, PinOff } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AssistantChatRow,
  AssistantChats,
  AssistantRecord
} from '../../../../shared/assistants/assistant-types'
import { openAssistantChatRow, pinAssistantChat } from './assistant-actions'

const PAGE = 5

/** An assistant's pinned chats, then its recent ones five at a time; `changed` bumps after a turn
 *  or a tab change so the list is read again. */
export function AssistantChatList({
  assistant,
  changed
}: {
  assistant: AssistantRecord
  changed: string
}): React.JSX.Element {
  const t = useTranslate()
  const [chats, setChats] = useState<AssistantChats | 'failed' | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [loadingMore, setLoadingMore] = useState(false)
  const reads = useRef(0)

  const read = useCallback(
    (args: { refresh?: boolean; more?: boolean } = {}) => {
      const id = ++reads.current
      return window.api.assistants
        .chats({ id: assistant.id, ...args })
        .then((next) => {
          if (id === reads.current) {
            setChats(next)
          }
        })
        .catch(() => {
          if (id === reads.current) {
            setChats((current) => current ?? 'failed')
          }
        })
    },
    [assistant.id]
  )
  // Orca's chats and the agent's last listing at once, then the agent asked again.
  useEffect(() => {
    void read().then(() => read({ refresh: true }))
  }, [read, changed, assistant.pinnedChats])

  if (chats === null) {
    return (
      <span className="px-2 py-1 text-xs text-muted-foreground">
        {t('assistants.loadingChats', 'Loading chats…')}
      </span>
    )
  }
  if (chats === 'failed') {
    return (
      <button
        type="button"
        className="px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
        onClick={() => void read({ refresh: true })}
      >
        {t('assistants.chatsFailed', "Couldn't load chats. Retry")}
      </button>
    )
  }
  const recent = chats.recent.slice(0, shown)
  const canShowMore = chats.recent.length > shown || chats.hasMore
  const showMore = (): void => {
    if (chats.recent.length >= shown + PAGE || !chats.hasMore) {
      setShown((value) => value + PAGE)
      return
    }
    setLoadingMore(true)
    void read({ more: true }).finally(() => {
      setLoadingMore(false)
      setShown((value) => value + PAGE)
    })
  }
  const row = (chat: AssistantChatRow, pinned: boolean): React.JSX.Element => {
    const title = chat.title ?? chat.lastAsked ?? t('assistants.untitledChat', 'New chat')
    return (
      <div
        key={chat.key}
        className="group/chat flex h-6 min-w-0 items-center rounded-md hover:bg-worktree-sidebar-accent"
      >
        <button
          type="button"
          disabled={chat.missing}
          title={
            chat.missing ? t('assistants.chatGone', 'The agent no longer has this chat') : title
          }
          className={cn(
            'min-w-0 flex-1 truncate px-2 text-left text-xs',
            !chat.open && 'text-muted-foreground',
            chat.missing && 'line-through opacity-60'
          )}
          onClick={() => openAssistantChatRow(assistant, chat)}
        >
          {title}
        </button>
        <button
          type="button"
          aria-label={
            pinned ? t('assistants.unpinChat', 'Unpin chat') : t('assistants.pinChat', 'Pin chat')
          }
          className="mr-1 hidden shrink-0 text-muted-foreground hover:text-foreground group-hover/chat:block focus-visible:block"
          onClick={() => void pinAssistantChat(assistant, chat, !pinned)}
        >
          {pinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
        </button>
      </div>
    )
  }
  const label = (text: string): React.JSX.Element => (
    <span className="px-2 pt-1 text-[11px] font-medium text-muted-foreground">{text}</span>
  )
  return (
    <>
      {chats.pinned.length > 0 ? (
        <>
          {label(t('assistants.pinnedChats', 'Pinned'))}
          {chats.pinned.map((chat) => row(chat, true))}
          {label(t('assistants.recentChats', 'Recent'))}
        </>
      ) : null}
      {recent.length === 0 ? (
        <span className="px-2 py-1 text-xs text-muted-foreground">
          {t('assistants.noChats', 'No chats yet')}
        </span>
      ) : (
        recent.map((chat) => row(chat, false))
      )}
      {canShowMore ? (
        <button
          type="button"
          disabled={loadingMore}
          className="h-6 px-2 text-left text-xs text-muted-foreground hover:text-foreground"
          onClick={showMore}
        >
          {loadingMore
            ? t('assistants.loadingChats', 'Loading chats…')
            : t('assistants.showMoreChats', 'Show more')}
        </button>
      ) : null}
      {chats.listingFailed ? (
        <button
          type="button"
          className="px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
          onClick={() => void read({ refresh: true })}
        >
          {t('assistants.agentChatsFailed', "Couldn't list the agent's chats. Retry")}
        </button>
      ) : null}
    </>
  )
}
