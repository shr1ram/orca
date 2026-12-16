// Which saved account a child launched on, for an agent whose saved accounts swap one login inside
// one home, so the home alone can't tell them apart.

import type { StructuredAgentSessionGoneRun } from '../host/structured-agent-session-conversation-open'
import type { StructuredAgentSessionAdapterPermission } from './structured-agent-session-adapter-permission'
import type { StructuredAgentSessionAdapterStop } from './structured-agent-session-adapter-stop'

export type StructuredAgentSessionAdapterAccount = {
  /** The account key a start of this session would record now; a running child whose
   *  `accountKey` differs launched on another account. Null when the agent has none. */
  launchAccountKey?(sessionId: string): string | null
  /** Whether a running child's auth was retired, for keyless launches with no saved `accountKey`. */
  launchAuthRetired?(sessionId: string): boolean
  /** Reconciles an at-rest journal with external provider transcript changes on disk (no child). */
  reconcileAtRestHistory?(input: StructuredAgentSessionGoneRun): Promise<void>
  /** Drops what reconciling cached for a closed chat. */
  forgetAtRestHistory?(sessionId: string): void
  /** Whether this chat's conversation can be read from its agent outside a turn. */
  readsOutsideHistory?(record: StructuredAgentSessionGoneRun['record']): boolean
  /** Whether the agent's own record of the conversation, in the chat's folder `cwd`, changed since
   *  this host last read it, as when another client of the agent continued it; null when it cannot
   *  tell. */
  outsideHistoryChanged?(
    record: StructuredAgentSessionGoneRun['record'],
    cwd: string
  ): Promise<boolean | null>
  /** Adds turns the conversation gained outside this host, with no child running. */
  refreshOutsideHistory?(input: StructuredAgentSessionGoneRun & { cwd: string }): Promise<void>
}

/** How a provider stops, changes the permission mode of, and names the account of its children. */
export type StructuredAgentSessionAdapterControls = StructuredAgentSessionAdapterStop &
  StructuredAgentSessionAdapterPermission &
  StructuredAgentSessionAdapterAccount
