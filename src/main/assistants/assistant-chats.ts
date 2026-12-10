import type {
  AssistantChatRow,
  AssistantChats,
  AssistantChatsArgs,
  AssistantRecord
} from '../../shared/assistants/assistant-types'
import {
  mergeAssistantChats,
  type ListedAgentChat
} from '../../shared/assistants/assistant-chat-merge'
import { activeProviderContext } from '../../shared/agent-session/conversation-context/agent-session-provider-context'
import {
  listAcpAgentSessionPages,
  type AcpListedSessionPage
} from '../acp/discovery/acp-session-listing'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { isOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  clearedInto,
  readAgentSessionRecordStore
} from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { createCanonicalOrcaSessionResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'

export type AssistantChatsRuntime = Pick<
  OrcaRuntimeService,
  | 'ensureStructuredAgentSessionHost'
  | 'publishStructuredAgentSessionTab'
  | 'chatTabPersonOf'
  | 'prepareStructuredAgentSessionRevealWorkspace'
>

/** The chats in an assistant's folder workspace, open or closed; a closed one that never got a turn
 *  or a name is left out. */
export async function listOrcaAssistantChats(
  runtime: AssistantChatsRuntime,
  assistant: AssistantRecord,
  /** Collects the closed chats left out that hold an agent session: opened from the agent's list,
   *  say, and closed before a turn. They claim that agent row instead of it being offered again. */
  quiet?: AssistantChatRow[]
): Promise<AssistantChatRow[]> {
  // The records live in the chat host, which opens lazily.
  // A chat host that can't start is an error the row can retry, not an empty history.
  await runtime.ensureStructuredAgentSessionHost()
  const store = readAgentSessionRecordStore()
  if (!store) {
    throw new Error('assistant_chats_unavailable')
  }
  const workspaceId = folderWorkspaceKey(assistant.folderWorkspaceId)
  const rootOf = createCanonicalOrcaSessionResolver(store)
  const visible = new Set(store.listVisibleSessionIds?.() ?? [])
  const rows = new Map<string, AssistantChatRow>()
  for (const record of store.listRecords()) {
    if (
      record.location.workspaceId !== workspaceId ||
      !isOrcaSessionId(record.sessionId) ||
      clearedInto(record) !== null
    ) {
      continue
    }
    const open = visible.has(record.sessionId)
    const providerSessionId = activeProviderContext(record).head?.handle.nativeId ?? null
    const unused = !open && !record.lastTurn && !record.conversationName
    if (unused && !(quiet && providerSessionId)) {
      continue
    }
    // Listed once per /clear lineage, under the live session a click should reveal.
    const lineage = rootOf(record.sessionId)
    const row: AssistantChatRow = {
      key: providerSessionId ?? record.sessionId,
      sessionId: record.sessionId,
      providerSessionId,
      title: record.conversationName ?? null,
      lastActivityAt: record.lastTurn?.at ?? record.updatedAt,
      lastAsked: record.lastTurn?.prompt ?? null,
      open
    }
    if (unused) {
      quiet?.push(row)
      continue
    }
    const kept = rows.get(lineage)
    if (!kept || kept.lastActivityAt < row.lastActivityAt) {
      rows.set(lineage, row)
    }
  }
  return [...rows.values()].sort((a, b) => b.lastActivityAt - a.lastActivityAt)
}

/** Gives one of the assistant's chats its tab back, reopening it (ACP `session/load` or
 *  `session/resume`) when its agent is no longer running. Publishes under the same workspace
 *  authority as `agentSession.reveal`, and only while the assistant is still pinned. */
export async function openAssistantChat(
  runtime: AssistantChatsRuntime,
  assistant: AssistantRecord,
  sessionId: string,
  stillPinned: () => boolean
): Promise<void> {
  await runtime.ensureStructuredAgentSessionHost()
  const host = getStructuredAgentSessionHost()
  // The view the list reads, so a listed chat whose record is read-only still reveals.
  const listed = host?.deps.store.getConversation(sessionId)
  if (!host || listed?.location.workspaceId !== folderWorkspaceKey(assistant.folderWorkspaceId)) {
    throw new Error('assistant_chat_not_found')
  }
  const revealed = await host.revealSession(sessionId)
  const chatPerson = runtime.chatTabPersonOf(revealed.sessionId)
  const record = host.deps.store.getConversation(revealed.sessionId)
  if (chatPerson === 'no-one' || !record || record.location.workspaceId !== revealed.workspaceId) {
    throw new Error('assistant_chat_not_found')
  }
  const workspace = await runtime.prepareStructuredAgentSessionRevealWorkspace(record.location)
  let saving = Promise.resolve()
  try {
    const location = JSON.stringify(record.location)
    // Unpinned, moved or closed while the chat was reopening: it gets no tab.
    const current = () =>
      workspace.current() &&
      stillPinned() &&
      getStructuredAgentSessionHost() === host &&
      JSON.stringify(host.deps.store.getConversation(revealed.sessionId)?.location) === location
    const check = () => {
      workspace.check()
      if (!current()) {
        throw new Error('assistant_chat_not_found')
      }
    }
    check()
    await runtime.publishStructuredAgentSessionTab({
      person: chatPerson,
      workspaceAuthority: {
        check,
        current,
        committed: () => {},
        saving: (work) => {
          saving = work
        }
      },
      workspaceId: revealed.workspaceId,
      sessionId: revealed.sessionId,
      agent: revealed.agent,
      activate: true
    })
  } finally {
    void saving.finally(() => workspace.release())
  }
}

const LISTING_FRESH_MS = 30_000
const LISTING_WAIT_MS = 10_000

type AgentListing = {
  /** null: the agent does not list its chats. */
  pages: AcpListedSessionPage[] | null
  fetchedAt: number
  failed: boolean
}

// Per assistant, the pages its agent listed lately, and the listing under way.
const listings = new Map<string, AgentListing>()
const inFlight = new Map<string, Promise<AgentListing | null>>()

export type AssistantChatListingDeps = {
  folderPath: (assistant: AssistantRecord) => string | null
  listSessions?: typeof listAcpAgentSessionPages
}

function readListing(
  assistant: AssistantRecord,
  args: AssistantChatsArgs,
  deps: AssistantChatListingDeps
): Promise<AgentListing | null> {
  // One agent process at a time per assistant: a second reader shares the first one's answer.
  const pending = inFlight.get(assistant.id)
  if (pending) {
    return pending
  }
  const read = askListing(assistant, args, deps).finally(() => inFlight.delete(assistant.id))
  inFlight.set(assistant.id, read)
  return read
}

async function askListing(
  assistant: AssistantRecord,
  args: AssistantChatsArgs,
  deps: AssistantChatListingDeps
): Promise<AgentListing | null> {
  const cached = listings.get(assistant.id)
  const fresh = cached && Date.now() - cached.fetchedAt < LISTING_FRESH_MS
  const nextCursor = cached?.pages?.at(-1)?.nextCursor ?? null
  const wantsMore = args.more === true && nextCursor !== null
  if (!wantsMore && (fresh || !args.refresh)) {
    return cached ?? null
  }
  const cwd = deps.folderPath(assistant)
  if (!cwd) {
    return cached ?? null
  }
  const list = deps.listSessions ?? listAcpAgentSessionPages
  try {
    // A refresh reads again as many pages as were shown, so their cursors chain; the process is
    // closed at the deadline, so a silent agent never leaves one running between retries.
    const kept = cached?.pages ?? []
    const read = await list(assistant.agent, {
      cwd,
      ...(wantsMore ? { cursor: nextCursor } : { count: Math.max(1, kept.length) }),
      deadlineMs: LISTING_WAIT_MS
    })
    const pages = read === null ? null : wantsMore ? [...kept, ...read] : read
    const next = { pages, fetchedAt: Date.now(), failed: false }
    listings.set(assistant.id, next)
    return next
  } catch {
    // Orca's own chats still show; the row offers a retry.
    const failed = { pages: cached?.pages ?? [], fetchedAt: cached?.fetchedAt ?? 0, failed: true }
    listings.set(assistant.id, failed)
    return failed
  }
}

/** Orca's chats with the ones its agent lists, when it lists them. Without `refresh`, answers
 *  from what the agent listed lately, so the sidebar never waits on a slow agent. */
export async function listAssistantChats(
  runtime: AssistantChatsRuntime,
  assistant: AssistantRecord,
  args: AssistantChatsArgs,
  deps: AssistantChatListingDeps
): Promise<AssistantChats> {
  const quiet: AssistantChatRow[] = []
  const [orca, listing] = await Promise.all([
    listOrcaAssistantChats(runtime, assistant, quiet),
    readListing(assistant, args, deps)
  ])
  const listed: ListedAgentChat[] = listing?.pages?.flatMap((page) => page.sessions) ?? []
  return mergeAssistantChats({
    orca,
    quiet,
    listed,
    pins: assistant.pinnedChats ?? [],
    // Not asked yet: a pin may still be listed, so none shows as gone.
    agentLists: listing === null || listing.pages !== null,
    hasMore: listing === null || listing.pages?.at(-1)?.nextCursor != null,
    listingFailed: listing?.failed === true
  })
}

export function forgetAssistantChatListing(assistantId: string): void {
  listings.delete(assistantId)
  inFlight.delete(assistantId)
}

/** The pin key and title of one of an assistant's Orca chats, for pinning it from its tab. */
export async function assistantChatPinKey(
  runtime: AssistantChatsRuntime,
  assistant: AssistantRecord,
  sessionId: string
): Promise<{ key: string; title: string | null } | null> {
  const rows = await listOrcaAssistantChats(runtime, assistant)
  const row = rows.find((entry) => entry.sessionId === sessionId)
  return row ? { key: row.key, title: row.title ?? row.lastAsked } : null
}
