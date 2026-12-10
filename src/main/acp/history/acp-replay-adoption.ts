import type { AgentSessionProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type { AgentSessionAttachParams } from '../../native-chat/agent-session-wire/acquisition/structured-agent-session-attach'
import { readAcpSessionReplay } from '../discovery/acp-session-listing'
import { acpAgentReplaysOnLoad, acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { acpReplayJournalItems, acpReplayPendingItem } from './acp-replay-import'

const REPLAY_WAIT_MS = 15_000

/** Takes over an ACP conversation by its session id alone. Its history is read up front from a
 *  short-lived `session/load`; when that is slow, fails or replays nothing, the chat still opens,
 *  saying its earlier messages arrive with the agent's next load. */
export async function prepareAcpReplayAdoption(
  definition: {
    handleTransport: AgentSessionProviderHandle['transport']
    agent: AgentSessionProviderHandle['agent']
  },
  create: { envelope: { sessionId: string }; resumeFrom?: { providerSessionId: string } },
  cwd: string,
  readReplay: typeof readAcpSessionReplay = readAcpSessionReplay
): Promise<NonNullable<AgentSessionAttachParams['adopt']>> {
  const input = {
    definition,
    cwd,
    sessionId: create.envelope.sessionId,
    providerSessionId: create.resumeFrom?.providerSessionId ?? ''
  }
  const spec = acpLaunchSpecFor(definition.agent)
  if (!spec) {
    throw new Error(`${definition.agent} is not an ACP agent`)
  }
  const { agent, dialect } = spec
  let items: NonNullable<AgentSessionAttachParams['adopt']>['replayedItems'] = []
  try {
    let timer: ReturnType<typeof setTimeout> | undefined
    const frames = await Promise.race([
      readReplay(agent, {
        cwd: input.cwd,
        sessionId: input.providerSessionId
      }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), REPLAY_WAIT_MS)
      })
    ]).finally(() => clearTimeout(timer))
    items = frames
      ? acpReplayJournalItems({
          frames,
          sessionId: input.sessionId,
          agent,
          providerSessionId: input.providerSessionId,
          dialect
        })
      : []
  } catch (error) {
    console.warn('[acp-replay] could not read the conversation before opening it:', error)
  }
  return {
    providerHandle: {
      transport: input.definition.handleTransport,
      agent: input.definition.agent,
      nativeId: input.providerSessionId
    },
    replaysOnLoad: true,
    replayedItems: items.length
      ? items
      : [
          acpReplayPendingItem(
            agent,
            input.sessionId,
            input.providerSessionId,
            // Host-written like other journal status rows, in English.
            'Earlier messages of this chat appear after your next message.'
          )
        ]
  }
}

/** The chat create's `adopt` for an ACP conversation taken over by its session id; none otherwise. */
export async function acpReplayAdoptFields(
  definition: Parameters<typeof prepareAcpReplayAdoption>[0],
  create: Parameters<typeof prepareAcpReplayAdoption>[1],
  cwd: string,
  hasTranscriptImport: boolean
): Promise<Pick<AgentSessionAttachParams, 'adopt'>> {
  return create.resumeFrom && !hasTranscriptImport && acpAgentReplaysOnLoad(definition.agent)
    ? { adopt: await prepareAcpReplayAdoption(definition, create, cwd) }
    : {}
}
