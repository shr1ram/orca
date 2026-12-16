// Refresh from agent: bring a chat up to date with turns its conversation gained outside this host.

/** `probe` asks only whether the chat can refresh; `auto` refreshes when the agent lists the
 *  conversation as changed; `force` reads it again regardless. */
export type StructuredAgentSessionRefreshMode = 'probe' | 'auto' | 'force'

/** `current`: nothing new (or, for a probe, refreshable); `busy`: a turn, prompt or send is under
 *  way; `unsupported`: the chat's agent cannot be read this way. */
export type StructuredAgentSessionRefreshOutcome =
  | 'refreshed'
  | 'current'
  | 'busy'
  | 'unsupported'
  | 'failed'

// Offer Refresh from agent only to hosts implementing agentSession.refreshFromAgent.
export const STRUCTURED_AGENT_SESSION_REFRESH_FROM_AGENT_RUNTIME_CAPABILITY =
  'agent-session.structured.refresh-from-agent.v1' as const
