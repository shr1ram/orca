import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { AgentType } from '../../../shared/agent-status/contracts/agent-status-types'
import type { JournalReplacementItem } from '../../native-chat/agent-session-journal/context-epochs/journal-epoch-replacement'
import { createLegacyProviderTimelineIdentityScheme } from '../../native-chat/agent-session-timeline/provider-timeline-identity'
import type { AcpDialect } from '../acp-dialects/acp-dialect'
import {
  acpHistoryTurns,
  type AcpIdentifiedHistoryTurn,
  type AcpLoadHistoryFrame
} from './acp-history-replay'
import { translateHistoryTurn } from './acp-history-translation'

const MessageFrame = lazyZodSchema(() =>
  z.looseObject({
    update: z.looseObject({ sessionUpdate: z.string(), messageId: z.string().nullish() })
  })
)

/** Gives each replayed message an id when the agent sends none, so its turns can be told apart;
 *  agents that send ACP `messageId`s keep theirs. */
export function withReplayMessageIds(
  frames: readonly AcpLoadHistoryFrame[]
): AcpLoadHistoryFrame[] {
  let message = 0
  let previous: unknown
  return frames.map((frame) => {
    const parsed = MessageFrame.safeParse(frame.params)
    const kind = parsed.success ? parsed.data.update.sessionUpdate : undefined
    if (!parsed.success || !kind?.endsWith('_message_chunk')) {
      previous = kind
      return frame
    }
    if (kind !== previous) {
      message += 1
    }
    previous = kind
    const { update } = parsed.data
    if (update.messageId) {
      return frame
    }
    return {
      ...frame,
      params: { ...parsed.data, update: { ...update, messageId: `replayed-${message}` } }
    }
  })
}

/** The conversation `providerSessionId` replayed, as the journal rows a chat opens with. Rows
 *  imported this way belong to no generation, like any imported history. */
export function acpReplayJournalItems(input: {
  frames: readonly AcpLoadHistoryFrame[]
  sessionId: string
  agent: AgentType
  providerSessionId: string
  dialect: AcpDialect
}): JournalReplacementItem[] {
  const scope = { ...input, identity: 'user-message-id' as const }
  return acpHistoryTurns(withReplayMessageIds(input.frames), 'user-message-id')
    .filter((turn): turn is AcpIdentifiedHistoryTurn => turn.turn !== null)
    .flatMap((turn) => translateHistoryTurn(scope, turn))
    .map(({ identity, body, observedAt, linkage }) => ({
      identity,
      body,
      ...(observedAt === undefined ? {} : { observedAt }),
      ...linkage,
      ownerFence: 0
    }))
}

/** A row saying the earlier messages arrive with the agent, for a chat that opens without them. */
export function acpReplayPendingItem(
  agent: AgentType,
  sessionId: string,
  providerSessionId: string,
  text: string
): JournalReplacementItem {
  return {
    identity: acpReplayPendingIdentity(agent, sessionId, providerSessionId),
    body: { kind: 'status', text },
    ownerFence: 0
  }
}

/** The pending row's identity, which a later catch-up removes once the history arrives. */
export function acpReplayPendingIdentity(
  agent: AgentType,
  sessionId: string,
  providerSessionId: string
): JournalReplacementItem['identity'] {
  return createLegacyProviderTimelineIdentityScheme({ agent, sessionId }).item({
    namespace: providerSessionId,
    key: { source: 'provider', value: 'replay-pending' },
    family: 'item',
    thread: providerSessionId
  })
}
