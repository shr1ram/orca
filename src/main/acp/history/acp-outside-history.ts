// Turns an ACP chat's conversation gained in another client of the same agent (a website, another
// app): the agent's `session/list` says whether it changed since Orca last saw it, and a short-lived
// `session/load` replays it for the catch-up a reopened chat runs, with no chat agent running.

import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import { activeProviderContext } from '../../../shared/agent-session/conversation-context/agent-session-provider-context'
import type { AgentSessionConversationView } from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import { BoundedMap } from '../../../shared/collections/bounded-map'
import { createAtRestHistorySink } from '../../native-chat/agent-session-wire/acquisition/structured-agent-session-at-rest-history-sink'
import type { StructuredAgentSessionGoneRun } from '../../native-chat/agent-session-wire/host/structured-agent-session-conversation-open'
import type { StructuredAgentSessionAdapter } from '../../native-chat/agent-session-wire/providers/structured-agent-session-adapter'
import { listAcpAgentSessions, readAcpSessionReplay } from '../discovery/acp-session-listing'
import type { AcpLaunchSpec } from '../launch/acp-launch-contract'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { catchUpAcpHistory } from './acp-history-catch-up'
import type { AcpLoadHistoryFrame } from './acp-history-replay'

/** The agent's clock may run a little ahead of this host's, and it stamps Orca's own turns too. */
const SYNC_SLACK_MS = 10_000

/** When this host last read each chat's conversation from its agent, on this host's clock. */
const syncedAt = new BoundedMap<string, number>({ maxEntries: 1024 })

/** The chat's agent loaded or answered its conversation as of `at`: nothing before is news. */
export function noteAcpHistorySynced(sessionId: string, at = Date.now()): void {
  syncedAt.set(sessionId, Math.max(at, syncedAt.peek(sessionId) ?? 0))
}

/** An agent that replays a conversation on load and whose replay the chat can catch up from;
 *  one that keeps its own transcript files reconciles from those instead. */
export function acpReadsOutsideHistory(
  spec: Pick<AcpLaunchSpec, 'historyCatchUp' | 'transcriptImport' | 'reconcileAtRestHistory'>
): boolean {
  return Boolean(
    spec.historyCatchUp && spec.transcriptImport === null && !spec.reconcileAtRestHistory
  )
}

function unkeyedMessageChunk(frame: AcpLoadHistoryFrame): boolean {
  const params: unknown = frame.params
  const update =
    params && typeof params === 'object' && 'update' in params ? params.update : undefined
  return Boolean(
    update &&
    typeof update === 'object' &&
    'sessionUpdate' in update &&
    typeof update.sessionUpdate === 'string' &&
    update.sessionUpdate.endsWith('_message_chunk') &&
    !('messageId' in update && update.messageId)
  )
}

type OutsideSource = { spec: AcpLaunchSpec; providerSessionId: string }

// Only a chat on this machine: the short-lived process starts here, as the chat's own would.
function outsideSource(record: AgentSessionConversationView): OutsideSource | null {
  const spec = acpLaunchSpecFor(record.provider)
  const head = activeProviderContext(record).head
  if (
    !spec ||
    !acpReadsOutsideHistory(spec) ||
    !head ||
    head.handle.transport !== 'acp' ||
    !head.handle.nativeId ||
    record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
    record.location.wslDistro !== null
  ) {
    return null
  }
  return { spec, providerSessionId: head.handle.nativeId }
}

/** Whether the agent lists the chat's conversation, in the chat's folder `cwd`, as changed since
 *  this host last read it; null when it cannot tell (no listing, or the conversation is not in it). */
export async function acpConversationChangedOutside(
  record: AgentSessionConversationView,
  cwd: string
): Promise<boolean | null> {
  const source = outsideSource(record)
  if (!source) {
    return null
  }
  // The first page: a conversation that just changed lists among the most recent.
  const page = await listAcpAgentSessions(source.spec.agent, { cwd })
  const listed = page?.sessions.find((session) => session.sessionId === source.providerSessionId)
  if (!listed || listed.updatedAt === null) {
    return null
  }
  const seen = syncedAt.peek(record.sessionId)
  return seen === undefined || listed.updatedAt > seen + SYNC_SLACK_MS
}

/** Replays the conversation from a short-lived process and adds the turns the chat never saw,
 *  under the usual "continued outside" notice. */
export async function refreshAcpOutsideHistory(
  input: StructuredAgentSessionGoneRun & { cwd: string }
): Promise<void> {
  const { record, journal, cwd } = input
  const source = outsideSource(record)
  if (!source) {
    return
  }
  const { spec, providerSessionId } = source
  const assertCurrent = () => {
    input.signal?.throwIfAborted()
    input.assertCurrent?.()
  }
  assertCurrent()
  const readAt = Date.now()
  const frames = await readAcpSessionReplay(spec.agent, { cwd, sessionId: providerSessionId })
  assertCurrent()
  if (!frames || !spec.historyCatchUp) {
    return
  }
  if (spec.historyCatchUp === 'user-message-id' && frames.some(unkeyedMessageChunk)) {
    // The chat's own turns are found in a replay by message id; without ids they would come
    // back as copies. Noted as read, so only a later change asks again.
    noteAcpHistorySynced(record.sessionId, readAt)
    throw new Error('replay-without-message-ids')
  }
  await catchUpAcpHistory({
    frames,
    identity: spec.historyCatchUp,
    sink: createAtRestHistorySink(journal, record.currentFence),
    sessionId: record.sessionId,
    agent: spec.agent,
    providerSessionId,
    dialect: spec.dialect,
    assertCurrent,
    ...(input.signal ? { signal: input.signal } : {}),
    logger: input.logger
  })
  noteAcpHistorySynced(record.sessionId, readAt)
}

/** The at-rest history methods an ACP adapter offers: its agent's own reconcile, if it has one,
 *  and outside history when it reads that. */
export function acpAtRestHistoryMethods(
  spec: AcpLaunchSpec
): Partial<
  Pick<
    StructuredAgentSessionAdapter,
    | 'reconcileAtRestHistory'
    | 'forgetAtRestHistory'
    | 'readsOutsideHistory'
    | 'outsideHistoryChanged'
    | 'refreshOutsideHistory'
  >
> {
  const { reconcileAtRestHistory, forgetAtRestHistory } = spec
  return {
    ...(reconcileAtRestHistory ? { reconcileAtRestHistory, forgetAtRestHistory } : {}),
    ...(acpReadsOutsideHistory(spec)
      ? {
          readsOutsideHistory: (record: AgentSessionConversationView) =>
            outsideSource(record) !== null,
          outsideHistoryChanged: acpConversationChangedOutside,
          refreshOutsideHistory: refreshAcpOutsideHistory
        }
      : {})
  }
}

/** A chat's open loads (and catches up from) its conversation as it was when the open began. */
export async function syncedOnOpen<T>(sessionId: string, opening: Promise<T>): Promise<T> {
  const startedAt = Date.now()
  const opened = await opening
  noteAcpHistorySynced(sessionId, startedAt)
  return opened
}
