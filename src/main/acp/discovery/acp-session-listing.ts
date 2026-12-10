import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { StructuredAgentModelCatalogContext } from '../../runtime/agent-session/installation/structured-agent-runtime-registration-types'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { acpLaunchSpecForAccount } from '../launch/acp-launch-command'
import { resolveAcpLaunchInvocation } from '../launch/acp-structured-launch-resolution'
import { acpProcessCwd } from '../launch/acp-launch-invocation'
import { acpClientInfo } from '../launch/acp-client-info'
import {
  createAcpAgentConnection,
  type AcpAgentConnection,
  type AcpAgentConnectionOptions
} from '../process/acp-agent-connection'
import { AcpLoadHistory, type AcpLoadHistoryFrame } from '../history/acp-history-replay'
import type { ProviderProcessLaunch } from '../../provider-process/provider-process-launch'

/** One conversation the agent keeps, as its `session/list` names it. */
export type AcpListedSession = { sessionId: string; title: string | null; updatedAt: number | null }
export type AcpListedSessionPage = { sessions: AcpListedSession[]; nextCursor: string | null }

const ListPage = lazyZodSchema(() =>
  z.object({
    sessions: z.array(
      z.looseObject({
        sessionId: z.string().min(1),
        title: z.string().nullish(),
        updatedAt: z.string().nullish()
      })
    ),
    nextCursor: z.string().nullish()
  })
)

type ListingConnection = Pick<
  AcpAgentConnection,
  'initialize' | 'listSessions' | 'subscribe' | 'start' | 'close'
>

export type AcpSessionListingDeps = {
  connect?: (launch: ProviderProcessLaunch, options: AcpAgentConnectionOptions) => ListingConnection
}

// The runtime's launch resolvers, bound while the model catalog runs, so a listing starts the
// agent exactly as its chats do.
let context: StructuredAgentModelCatalogContext | null = null

export function bindAcpSessionListingContext(next: StructuredAgentModelCatalogContext): () => void {
  context = next
  return () => {
    if (context === next) {
      context = null
    }
  }
}

function listedSession(raw: {
  sessionId: string
  title?: string | null
  updatedAt?: string | null
}): AcpListedSession {
  const updatedAt = raw.updatedAt ? Date.parse(raw.updatedAt) : Number.NaN
  return {
    sessionId: raw.sessionId,
    title: raw.title?.trim() || null,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : null
  }
}

type OpenedConnection = { connection: ListingConnection; env: Record<string, string> }

/** How long a short-lived process may take to answer before it is closed. */
const LISTING_DEADLINE_MS = 10_000
const REPLAY_DEADLINE_MS = 15_000

// A short-lived process of `agent` launched exactly as its chats are, closed after `body` or at
// `deadlineMs`, whichever comes first: an agent that never answers must not outlive its caller.
async function withAgentConnection<T>(
  agent: string,
  cwd: string,
  deps: AcpSessionListingDeps,
  deadlineMs: number,
  body: (opened: OpenedConnection) => Promise<T>
): Promise<T | null> {
  const baseSpec = acpLaunchSpecFor(agent)
  if (!baseSpec) {
    return null
  }
  const bound = context
  if (!bound?.deps.resolveAgentAccountHome) {
    throw new Error('agent_session_listing_unavailable')
  }
  const accountHome = await bound.deps.resolveAgentAccountHome(agent)
  const { command, prefixArgs, env, envToDelete, spec } = await resolveAcpLaunchInvocation(
    acpLaunchSpecForAccount(baseSpec, accountHome),
    accountHome,
    {
      resolveEnvironment: bound.environment.resolveBaseEnvironment,
      dataDirectory: bound.deps.stateDirectory,
      ...(bound.deps.resolveAgentLaunchEnv
        ? { resolveLaunchEnv: bound.deps.resolveAgentLaunchEnv }
        : {}),
      ...(bound.deps.resolveAgentCommandSettings
        ? { resolveCommandSettings: bound.deps.resolveAgentCommandSettings }
        : {}),
      resolveWorkingDirectory: () => cwd
    }
  )
  const connection = (deps.connect ?? createAcpAgentConnection)(
    {
      command,
      args: [...prefixArgs, ...spec.args({ fullAccess: false, pluginDirs: [] })],
      cwd: await acpProcessCwd({ spec, cwd, env }),
      env,
      envToDelete
    },
    { clientInfo: acpClientInfo(spec) }
  )
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('acp_agent_unresponsive')), deadlineMs)
  })
  try {
    return await Promise.race([body({ connection, env }), deadline])
  } finally {
    clearTimeout(timer)
    await connection.close().catch(() => {})
  }
}

/** Up to `count` pages of the conversations `agent` keeps for `cwd`, from `cursor` on, read by one
 *  short-lived process so every cursor comes from the same listing; null when it is not an ACP
 *  agent or does not list sessions. */
export async function listAcpAgentSessionPages(
  agent: string,
  input: { cwd: string; cursor?: string; count?: number; deadlineMs?: number },
  deps: AcpSessionListingDeps = {}
): Promise<AcpListedSessionPage[] | null> {
  const deadlineMs = input.deadlineMs ?? LISTING_DEADLINE_MS
  return withAgentConnection(agent, input.cwd, deps, deadlineMs, async ({ connection }) => {
    const initialized = await connection.initialize()
    if (initialized.agentCapabilities?.sessionCapabilities?.list == null) {
      return null
    }
    const pages: AcpListedSessionPage[] = []
    let cursor = input.cursor
    do {
      const page = ListPage.parse(
        await connection.listSessions({ cwd: input.cwd, ...(cursor ? { cursor } : {}) })
      )
      pages.push({
        sessions: page.sessions.map(listedSession),
        nextCursor: page.nextCursor ?? null
      })
      cursor = page.nextCursor ?? undefined
    } while (cursor && pages.length < (input.count ?? 1))
    return pages
  })
}

/** One page of the conversations `agent` keeps for `cwd`, from a short-lived process; null when
 *  it is not an ACP agent or does not list sessions. */
export async function listAcpAgentSessions(
  agent: string,
  input: { cwd: string; cursor?: string; deadlineMs?: number },
  deps: AcpSessionListingDeps = {}
): Promise<AcpListedSessionPage | null> {
  return (await listAcpAgentSessionPages(agent, input, deps))?.[0] ?? null
}

/** What `agent` replays when it reopens `sessionId` (`session/load`), from a short-lived process;
 *  null when it cannot load sessions. */
export async function readAcpSessionReplay(
  agent: string,
  input: { cwd: string; sessionId: string; deadlineMs?: number },
  deps: AcpSessionListingDeps = {}
): Promise<AcpLoadHistoryFrame[] | null> {
  const deadlineMs = input.deadlineMs ?? REPLAY_DEADLINE_MS
  return withAgentConnection(agent, input.cwd, deps, deadlineMs, async ({ connection }) => {
    const initialized = await connection.initialize()
    if (!initialized.agentCapabilities?.loadSession) {
      return null
    }
    // Bounded as a chat's own load is: a history too large to keep is not imported up front.
    const history = new AcpLoadHistory(input.sessionId)
    const stop = connection.subscribe((event) => {
      history.keep('session/update', event.kind === 'known' ? event.notification : event.raw)
    })
    try {
      await connection.start({
        cwd: input.cwd,
        mcpServers: [],
        sessionId: input.sessionId,
        resumePreference: 'load'
      })
    } finally {
      stop()
    }
    return history.frames()
  })
}
