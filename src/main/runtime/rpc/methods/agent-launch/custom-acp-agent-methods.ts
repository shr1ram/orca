import { defineMethod } from '../../core'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  CustomAcpAgentSetParams,
  type CustomAcpAgentState
} from '../../../../../shared/rpc-contract/agent-launch/custom-acp-agent-params'
import { CUSTOM_ACP_AGENT_ICON_MAX_BYTES } from '../../../../../shared/agent-launch/catalog/custom-acp-agent-icon'
import { agentArgumentsText } from '../../../../../shared/agent-launch/startup/agent-arguments-text'
import {
  structuredAgentArgsShell,
  structuredAgentConfiguredArgs
} from '../../../../native-chat/agent-launch/structured-agent-configured-args'

const AGENT = 'custom-acp' as const

type Runtime = Pick<OrcaRuntimeService, 'requireStore' | 'mutateClientAgentLaunchSettings'>

function iconFacts(icon: string | undefined): CustomAcpAgentState['icon'] {
  const match = icon?.match(/^data:(image\/[a-z+.-]+);base64,(.*)$/s)
  return match ? { type: match[1], bytes: Buffer.from(match[2], 'base64').byteLength } : null
}

export function readCustomAcpAgent(
  settings: ReturnType<ReturnType<Runtime['requireStore']>['getSettings']>
): CustomAcpAgentState {
  let args: string[]
  try {
    args = structuredAgentConfiguredArgs(AGENT, settings)
  } catch {
    args = []
  }
  return {
    command: settings.agentCmdOverrides?.[AGENT]?.trim() || null,
    args,
    env: { ...settings.agentDefaultEnv?.[AGENT] },
    name: settings.customAcpAgentName?.trim() || null,
    reportedName: settings.customAcpAgentReportedName?.trim() || null,
    icon: iconFacts(settings.customAcpAgentIcon),
    enabled: !(settings.disabledTuiAgents ?? []).includes(AGENT)
  }
}

/** Writes what the Agents settings row writes, through the same mutations; omitted fields stay. */
export async function setCustomAcpAgent(
  runtime: Runtime,
  params: ReturnType<(typeof CustomAcpAgentSetParams)['parse']>
): Promise<CustomAcpAgentState> {
  const store = runtime.requireStore()
  const mutate = runtime.mutateClientAgentLaunchSettings.bind(runtime)
  if (params.icon && iconFacts(params.icon)!.bytes > CUSTOM_ACP_AGENT_ICON_MAX_BYTES) {
    throw new Error('Agent icon image must be 256KB or smaller.')
  }
  if (params.command !== undefined) {
    await mutate({ type: 'command', agent: AGENT, value: params.command })
  }
  if (params.args !== undefined) {
    const shell = structuredAgentArgsShell(store.getSettings())
    await mutate({ type: 'arguments', agent: AGENT, value: agentArgumentsText(params.args, shell) })
  }
  if (params.env !== undefined) {
    const wanted = params.env
    for (const name of Object.keys(store.getSettings().agentDefaultEnv?.[AGENT] ?? {})) {
      if (!(name in wanted)) {
        await mutate({ type: 'environment-remove', agent: AGENT, name })
      }
    }
    for (const [name, value] of Object.entries(wanted)) {
      await mutate({ type: 'environment-set', agent: AGENT, name, value })
    }
  }
  if (params.enabled !== undefined) {
    await mutate({ type: 'availability', agent: AGENT, enabled: params.enabled })
  }
  const identity: Partial<GlobalSettings> = {}
  if (params.name !== undefined) {
    identity.customAcpAgentName = params.name || undefined
  }
  if (params.icon !== undefined) {
    identity.customAcpAgentIcon = params.icon ?? undefined
  }
  if (Object.keys(identity).length > 0) {
    if (!store.updateSettings) {
      throw new Error('runtime_unavailable')
    }
    store.updateSettings(identity, { notifyListeners: true })
  }
  return readCustomAcpAgent(store.getSettings())
}

export const CUSTOM_ACP_AGENT_METHODS = [
  defineMethod({
    name: 'customAcpAgent.show',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, { runtime }) => readCustomAcpAgent(runtime.requireStore().getSettings())
  }),
  defineMethod({
    name: 'customAcpAgent.set',
    permission: 'settings-write',
    share: 'not-shared',
    params: CustomAcpAgentSetParams,
    handler: (params, { runtime }) => setCustomAcpAgent(runtime, params)
  })
]
