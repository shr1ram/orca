import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  bindAcpSessionListingContext,
  listAcpAgentSessionPages,
  listAcpAgentSessions,
  type AcpSessionListingDeps
} from './acp-session-listing'

type ListingConnection = ReturnType<NonNullable<AcpSessionListingDeps['connect']>>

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

function bindContext(): void {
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
}

describe('a short-lived ACP listing process', () => {
  it('is closed at its deadline when the agent never answers', async () => {
    bindContext()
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

  it('reads several pages in one process, each from the cursor before it', async () => {
    bindContext()
    const cursors: (string | undefined)[] = []
    const pageAfter: Record<string, { sessions: { sessionId: string }[]; nextCursor?: string }> = {
      start: { sessions: [{ sessionId: 'a' }], nextCursor: 'c1' },
      c1: { sessions: [{ sessionId: 'b' }], nextCursor: 'c2' },
      c2: { sessions: [{ sessionId: 'c' }] }
    }
    const close = vi.fn(async () => true)
    const connection = {
      initialize: async () => ({ agentCapabilities: { sessionCapabilities: { list: {} } } }),
      listSessions: async ({ cursor }: { cursor?: string }) => {
        cursors.push(cursor)
        return pageAfter[cursor ?? 'start']
      },
      subscribe: () => () => {},
      start: () => new Promise<never>(() => {}),
      close
    }
    const pages = await listAcpAgentSessionPages(
      'custom-acp',
      { cwd: tmpdir(), count: 2 },
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the listing calls only these members.
      { connect: () => connection as unknown as ListingConnection }
    )
    expect(pages?.map((page) => page.sessions.map((s) => s.sessionId))).toEqual([['a'], ['b']])
    expect(pages?.at(-1)?.nextCursor).toBe('c2')
    expect(cursors).toEqual([undefined, 'c1'])
    expect(close).toHaveBeenCalledTimes(1)
  })
})
