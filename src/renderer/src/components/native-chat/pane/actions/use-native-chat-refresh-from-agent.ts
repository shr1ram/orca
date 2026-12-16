import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { StructuredAgentSessionRefreshMode } from '../../../../../../shared/agent-session/view/structured-agent-session-refresh'
import {
  onNativeChatRefreshFromAgentRequest,
  refreshStructuredAgentSessionFromAgent
} from '@/runtime/native-chat/refresh/structured-agent-session-refresh-from-agent'

/** How often a shown, idle chat asks its agent whether its conversation changed elsewhere. */
const AUTO_REFRESH_INTERVAL_MS = 45_000
/** Showing a chat, focusing the window and the interval can land together; one check covers them. */
const AUTO_REFRESH_MIN_GAP_MS = 5_000

export type NativeChatRefreshFromAgent = {
  run: () => void
  refreshing: boolean
  disabled: boolean
}

/** Refresh from agent for a chat whose agent can be read outside a turn: on request (header
 *  button, command palette), and, when the setting is on, as the chat is shown or the window
 *  focused and every so often while it stays shown. Never while a turn or send is under way. */
export function useNativeChatRefreshFromAgent(
  {
    target,
    sessionId,
    isVisible
  }: { target: RuntimeClientTarget; sessionId: string; isVisible: boolean },
  chat: { isWorking: boolean; submissions: readonly { dispatchState: string }[] }
): NativeChatRefreshFromAgent | null {
  const busy =
    chat.isWorking || chat.submissions.some((submission) => submission.dispatchState === 'pending')
  const t = useTranslate()
  const auto = useAppStoreKey(
    'settings',
    (settings) => settings?.nativeChatRefreshFromAgent === true
  )
  // Per chat, so another chat's answer never shows; asked again after each turn, since a new
  // chat can refresh only once its agent has opened its conversation.
  const [probed, setProbed] = useState<{ sessionId: string; supported: boolean } | null>(null)
  const supported = probed?.sessionId === sessionId && probed.supported
  const [refreshing, setRefreshing] = useState(false)
  const flight = useRef<Promise<unknown> | null>(null)
  const lastAuto = useRef(0)

  useEffect(() => {
    if (!isVisible || busy) {
      return
    }
    let current = true
    void refreshStructuredAgentSessionFromAgent(target, sessionId, 'probe').then((outcome) => {
      if (current) {
        setProbed({ sessionId, supported: outcome !== 'unsupported' })
      }
    })
    return () => {
      current = false
    }
  }, [target, sessionId, isVisible, busy])

  const refresh = (mode: Exclude<StructuredAgentSessionRefreshMode, 'probe'>): void => {
    const manual = mode === 'force'
    if (
      flight.current ||
      busy ||
      (!manual && Date.now() - lastAuto.current < AUTO_REFRESH_MIN_GAP_MS)
    ) {
      return
    }
    if (!manual) {
      lastAuto.current = Date.now()
    }
    if (manual) {
      setRefreshing(true)
    }
    const started = refreshStructuredAgentSessionFromAgent(target, sessionId, mode)
      .then((outcome) => {
        if (!manual) {
          return
        }
        if (outcome === 'busy') {
          toast.message(
            t(
              'components.native-chat.refreshFromAgent.busy',
              'The chat is working. Refresh it when it is idle.'
            )
          )
        } else if (outcome === 'failed' || outcome === 'unsupported') {
          toast.error(
            t(
              'components.native-chat.refreshFromAgent.failed',
              'Could not read this chat from its agent.'
            )
          )
        }
      })
      .finally(() => {
        flight.current = null
        if (manual) {
          setRefreshing(false)
        }
      })
    flight.current = started
  }
  const onCheck = useEffectEvent(() => refresh('auto'))
  const onRequest = useEffectEvent(() => refresh('force'))

  useEffect(() => {
    if (!supported || !isVisible) {
      return
    }
    return onNativeChatRefreshFromAgentRequest(sessionId, () => onRequest())
  }, [supported, isVisible, sessionId])

  useEffect(() => {
    if (!auto || !supported || !isVisible) {
      return
    }
    const check = () => onCheck()
    // Runs once now, then paused while the window is hidden and slower while it is unfocused.
    const stop = installWindowVisibilityInterval({
      run: check,
      intervalMs: AUTO_REFRESH_INTERVAL_MS,
      slowWhileUnfocused: true
    })
    window.addEventListener('focus', check)
    return () => {
      stop()
      window.removeEventListener('focus', check)
    }
  }, [auto, supported, isVisible])

  return supported
    ? { run: () => refresh('force'), refreshing, disabled: busy || refreshing }
    : null
}
