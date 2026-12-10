import React, { useEffect, useState } from 'react'
import { Pin, PinOff } from 'lucide-react'
import { toast } from 'sonner'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'

type ChatPin = { id: string; key: string; title: string | null; pinned: boolean }

/** Pins or unpins a chat in its assistant's sidebar list; nothing for a chat no assistant holds. */
export function AssistantChatPinMenuItem({
  workspaceId,
  sessionId
}: {
  workspaceId: string
  sessionId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const [pin, setPin] = useState<ChatPin | null>(null)
  useEffect(() => {
    let current = true
    void window.api.assistants
      .chatPin({ sessionId, workspaceId })
      .then((found) => current && setPin(found))
      .catch(() => {})
    return () => {
      current = false
    }
  }, [sessionId, workspaceId])
  if (!pin) {
    return null
  }
  const toggle = (): void => {
    void window.api.assistants
      .pinChat({
        id: pin.id,
        key: pin.key,
        title: pin.title,
        pinned: !pin.pinned,
        aliases: [sessionId]
      })
      .catch((error: unknown) => {
        toast.error(t('assistants.actionFailed', 'Assistant action failed'), {
          description: error instanceof Error ? error.message : String(error)
        })
      })
  }
  return (
    <ContextMenuItem onSelect={toggle}>
      {pin.pinned ? (
        <PinOff className="size-3.5 shrink-0" />
      ) : (
        <Pin className="size-3.5 shrink-0" />
      )}
      {pin.pinned
        ? t('assistants.unpinChatFromAssistant', 'Unpin from assistant')
        : t('assistants.pinChatToAssistant', 'Pin to assistant')}
    </ContextMenuItem>
  )
}
