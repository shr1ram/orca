// Refresh from agent: an idle chat reads its conversation from its agent again, adding turns made
// outside Orca (as on the agent's own website).

import { defineLayoutWriteMethod } from '../../../layout-write-method'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import { RefreshFromAgentParams } from '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-refresh-params'
import { refreshStructuredAgentSessionFromAgent } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-outside-refresh'

export const STRUCTURED_AGENT_SESSION_REFRESH_FROM_AGENT_METHODS = [
  defineLayoutWriteMethod({
    name: 'agentSession.refreshFromAgent',
    permission: 'workspace',
    share: 'not-shared',
    params: RefreshFromAgentParams,
    handler: async (params, ctx) => {
      const host = await requireInstalledStructuredHost(ctx, params.sessionId)
      return {
        outcome: await refreshStructuredAgentSessionFromAgent(host, params.sessionId, params.mode)
      }
    }
  })
]
