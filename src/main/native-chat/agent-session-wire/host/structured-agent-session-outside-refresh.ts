// Brings an idle chat up to date with turns its conversation gained outside this host, as when the
// agent's own website or app continued it. An idle agent is stopped first: it holds the
// conversation as it last loaded it, and the next message starts it again with the new turns.

import type { StructuredAgentSessionRefreshOutcome } from '../../../../shared/agent-session/view/structured-agent-session-refresh'
import type { StructuredAgentSessionHost } from './structured-agent-session-host'

type RefreshHost = Pick<
  StructuredAgentSessionHost,
  'deps' | 'reads' | 'agentRunning' | 'releaseIdleSession'
>

const inFlight = new Map<string, Promise<StructuredAgentSessionRefreshOutcome>>()

// The folder the chat's agent runs in, as a fork of it would start there.
async function chatFolder(host: RefreshHost, sessionId: string): Promise<string | null> {
  const record = host.deps.store.getConversation(sessionId)
  return record
    ? (record.launchDirectory ??
        (await host.deps.resolveWorkspacePath?.(record.location.workspaceId)) ??
        null)
    : null
}

function adapterOf(host: RefreshHost, sessionId: string) {
  const record = host.deps.store.getConversation(sessionId)
  const adapter = record ? host.deps.agents?.registration(record.provider)?.adapter : undefined
  return record &&
    adapter?.readsOutsideHistory?.(record) &&
    adapter.outsideHistoryChanged &&
    adapter.refreshOutsideHistory
    ? { record, changed: adapter.outsideHistoryChanged.bind(adapter) }
    : null
}

async function busy(host: RefreshHost, sessionId: string): Promise<boolean> {
  if (host.reads.agentStarting(sessionId)) {
    return true
  }
  const work = await host.reads.currentWorkAtRest(sessionId)
  return Boolean(work && (work.working() || work.owesAnySend() || work.hasActionablePrompt()))
}

async function refresh(
  host: RefreshHost,
  sessionId: string,
  mode: 'auto' | 'force'
): Promise<StructuredAgentSessionRefreshOutcome> {
  const source = adapterOf(host, sessionId)
  if (!source) {
    return 'unsupported'
  }
  if (await busy(host, sessionId)) {
    return 'busy'
  }
  const cwd = await chatFolder(host, sessionId).catch(() => null)
  if (!cwd) {
    return 'unsupported'
  }
  if (mode === 'auto' && !(await source.changed(source.record, cwd))) {
    return 'current'
  }
  if (host.agentRunning(sessionId)) {
    await host.releaseIdleSession(sessionId, true)
    // Work it owes, or a send that arrived meanwhile, keeps it.
    if (host.agentRunning(sessionId)) {
      return 'busy'
    }
  }
  return (await host.reads.refreshOutsideHistory(sessionId, cwd)) ? 'refreshed' : 'failed'
}

/** `probe` only says whether the chat can be refreshed; `auto` refreshes only when its agent
 *  lists the conversation as changed; `force` always reads it again. */
export async function refreshStructuredAgentSessionFromAgent(
  host: RefreshHost,
  sessionId: string,
  mode: 'probe' | 'auto' | 'force'
): Promise<StructuredAgentSessionRefreshOutcome> {
  if (mode === 'probe') {
    return adapterOf(host, sessionId) ? 'current' : 'unsupported'
  }
  const running = inFlight.get(sessionId)
  if (running) {
    return running
  }
  const started = refresh(host, sessionId, mode).finally(() => inFlight.delete(sessionId))
  inFlight.set(sessionId, started)
  return started
}
