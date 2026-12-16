import type {
  StructuredAgentSessionRefreshMode,
  StructuredAgentSessionRefreshOutcome
} from '../../../../../shared/agent-session/view/structured-agent-session-refresh'
import { STRUCTURED_AGENT_SESSION_REFRESH_FROM_AGENT_RUNTIME_CAPABILITY } from '../../../../../shared/agent-session/view/structured-agent-session-refresh'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { structuredAgentSessionHostSupports } from '../host-capabilities/structured-agent-session-host-support'

/** Asks the owning host to read the chat's conversation from its agent again; an older host, or
 *  one that cannot be reached, reports `unsupported` or `failed`. */
export async function refreshStructuredAgentSessionFromAgent(
  target: RuntimeClientTarget,
  sessionId: string,
  mode: StructuredAgentSessionRefreshMode
): Promise<StructuredAgentSessionRefreshOutcome> {
  if (
    !(await structuredAgentSessionHostSupports(
      target,
      STRUCTURED_AGENT_SESSION_REFRESH_FROM_AGENT_RUNTIME_CAPABILITY
    ))
  ) {
    return 'unsupported'
  }
  try {
    const result = await callRuntimeRpc<{ outcome: StructuredAgentSessionRefreshOutcome }>(
      target,
      'agentSession.refreshFromAgent',
      { sessionId, mode }
    )
    return result.outcome
  } catch (error) {
    console.warn('[structured-session-refresh] refresh from agent failed', error)
    return 'failed'
  }
}

const REFRESH_REQUEST_EVENT = 'orca:native-chat-refresh-from-agent'

/** The command palette's Refresh from agent, for the chat showing `sessionId`; false when no shown
 *  chat that can refresh took it. */
export function requestNativeChatRefreshFromAgent(sessionId: string): boolean {
  const detail = { sessionId, handled: false }
  window.dispatchEvent(new CustomEvent(REFRESH_REQUEST_EVENT, { detail }))
  return detail.handled
}

export function onNativeChatRefreshFromAgentRequest(
  sessionId: string,
  listener: () => void
): () => void {
  const handle = (event: Event) => {
    const detail: unknown = event instanceof CustomEvent ? event.detail : undefined
    if (
      detail &&
      typeof detail === 'object' &&
      'sessionId' in detail &&
      detail.sessionId === sessionId &&
      'handled' in detail
    ) {
      detail.handled = true
      listener()
    }
  }
  window.addEventListener(REFRESH_REQUEST_EVENT, handle)
  return () => window.removeEventListener(REFRESH_REQUEST_EVENT, handle)
}
