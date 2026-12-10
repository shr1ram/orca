import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindAcpSessionListingContext, listAcpAgentSessions } from './acp-session-listing'

let unbind: (() => void) | undefined
afterEach(() => unbind?.())

function silentAgent() {
  const close = vi.fn(async () => true)
  const connection = {
    // An agent that started but never answers.
    initialize: () => new Promise<never>(() => {}),
    listSessions: () => new Promise<never>(() => {}),
    subscribe: () => () => {},
    start: () => new Promise<never>(() => {}),
    close
  }
  return { connection, close }
}

describe('a short-lived ACP listing process', () => {
  it('is closed at its deadline when the agent never answers', async () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the launch resolvers below are read.
    const context = {
      deps: {
        resolveAgentAccountHome: async () => ({ variable: 'ORCA_ACP_AGENT_HOME', path: tmpdir() }),
        stateDirectory: tmpdir(),
        // Any real program stands in for the agent's Command.
        resolveAgentCommandSettings: () => ({
          agentCmdOverrides: { 'custom-acp': process.execPath }
        })
      },
      environment: { resolveBaseEnvironment: async () => ({ PATH: '/usr/bin' }) }
    } as unknown as Parameters<typeof bindAcpSessionListingContext>[0]
    unbind = bindAcpSessionListingContext(context)
    const agent = silentAgent()

    await expect(
      listAcpAgentSessions(
        'custom-acp',
        { cwd: tmpdir(), deadlineMs: 50 },
        { connect: () => agent.connection }
      )
    ).rejects.toThrow('acp_agent_unresponsive')
    expect(agent.close).toHaveBeenCalledTimes(1)
  })
})
