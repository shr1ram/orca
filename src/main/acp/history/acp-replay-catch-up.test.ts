import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AGENT_JOURNAL_THREAD_SCOPE } from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionJournalIdentity } from '../../../shared/agent-session/journal/agent-session-journal-identity'
import { readTestJournalItems } from '../../native-chat/agent-session-journal/journal-observation.test-support'
import { createTrackedJournalOpener } from '../../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import { journalLifecycleItemMutation } from '../../native-chat/agent-session-journal/writing/journal-lifecycle-mutation'
import { createDeferredStructuredAgentSessionEventSink } from '../../native-chat/agent-session-wire/journal-ingress/structured-agent-session-event-sink'
import { testEventSinkLogging } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-logger.test-fixture'
import { ACP_HANDLE_TRANSPORT } from '../session/acp-structured-agent-definitions'
import { catchUpAcpHistory } from './acp-history-catch-up'
import type { AcpLoadHistoryFrame } from './acp-history-replay'
import { acpReplayPendingIdentity } from './acp-replay-import'

const SESSION = 'session-acp-replay-catch-up'
const PROVIDER_SESSION = 'agent-conversation-1'
const journals = createTrackedJournalOpener({ legacyInputs: true })
const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) {
    await cleanup()
  }
})

// An agent that sends no ACP messageIds.
function chunk(kind: 'user' | 'agent', text: string): AcpLoadHistoryFrame {
  return {
    method: 'session/update',
    params: {
      sessionId: PROVIDER_SESSION,
      update: { sessionUpdate: `${kind}_message_chunk`, content: { type: 'text', text } }
    }
  }
}

describe('catching up a chat whose history could not be read up front', () => {
  it('imports replayed turns without message ids and drops the row promising them', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orca-acp-replay-catch-up-'))
    const journal = await journals.open({
      identity: {
        sessionId: SESSION,
        workspaceId: 'workspace-1',
        hostId: 'local',
        agent: 'custom-acp',
        providerHandle: {
          transport: ACP_HANDLE_TRANSPORT,
          agent: 'custom-acp',
          nativeId: PROVIDER_SESSION
        }
      } satisfies AgentSessionJournalIdentity,
      stateDirectory: root,
      now: () => 1_700_000_000
    })
    const deferred = createDeferredStructuredAgentSessionEventSink(testEventSinkLogging())
    deferred.bind({ journal, fence: 1, publish: () => {} })
    cleanups.push(async () => {
      deferred.close()
      await journals.closeAll()
      await rm(root, { recursive: true, force: true })
    })
    const pending = journalLifecycleItemMutation(
      { turnScope: AGENT_JOURNAL_THREAD_SCOPE },
      acpReplayPendingIdentity('custom-acp', SESSION, PROVIDER_SESSION),
      { kind: 'status', text: 'Earlier messages of this chat appear after your next message.' }
    )
    expect(deferred.sink.appendLifecycleBatch?.('seed-pending', [pending])).toEqual({
      accepted: true
    })
    expect(await deferred.sink.written?.()).toEqual({ ok: true })

    await catchUpAcpHistory({
      sessionId: SESSION,
      agent: 'custom-acp',
      providerSessionId: PROVIDER_SESSION,
      dialect: {},
      identity: 'user-message-id',
      frames: [chunk('user', 'What is in the folder?'), chunk('agent', 'Three notes.')],
      sink: deferred.sink,
      assertCurrent: () => {}
    })

    const items = await readTestJournalItems(journal)
    const texts = items.flatMap((item) =>
      item.body.kind === 'message'
        ? item.body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
        : []
    )
    expect(texts).toEqual(['What is in the folder?', 'Three notes.'])
    expect(items.some((item) => item.body.kind === 'status')).toBe(false)
  })
})
