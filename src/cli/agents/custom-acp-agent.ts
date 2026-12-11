import { readFile, stat } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import type { CommandHandler } from '../dispatch/dispatch'
import {
  getOptionalStringFlag,
  getOptionalStringFlagAllowingEmpty,
  getRepeatedStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  CUSTOM_ACP_AGENT_ICON_MAX_BYTES,
  CUSTOM_ACP_AGENT_ICON_MIME_TYPES,
  CUSTOM_ACP_AGENT_ICON_PICK_FAILURE_COPY
} from '../../shared/agent-launch/catalog/custom-acp-agent-icon'
import type { CustomAcpAgentState } from '../../shared/rpc-contract/agent-launch/custom-acp-agent-params'

function invalid(message: string): RuntimeClientError {
  return new RuntimeClientError('invalid_argument', message)
}

/** The icon file as the data URL settings store, under the settings picker's rules. */
async function iconDataUrl(path: string): Promise<string> {
  const file = resolve(path)
  const type = CUSTOM_ACP_AGENT_ICON_MIME_TYPES[extname(file).toLowerCase()]
  if (!type) {
    throw invalid(CUSTOM_ACP_AGENT_ICON_PICK_FAILURE_COPY.unsupported)
  }
  const size = await stat(file).then(
    (info) => info.size,
    () => {
      throw invalid(`No icon file at ${file}.`)
    }
  )
  const bytes = size > CUSTOM_ACP_AGENT_ICON_MAX_BYTES ? null : await readFile(file)
  if (!bytes || bytes.byteLength > CUSTOM_ACP_AGENT_ICON_MAX_BYTES) {
    throw invalid(CUSTOM_ACP_AGENT_ICON_PICK_FAILURE_COPY.tooLarge)
  }
  return `data:${type};base64,${bytes.toString('base64')}`
}

function environment(entries: string[]): Record<string, string> {
  return Object.fromEntries(
    entries.map((entry) => {
      const at = entry.indexOf('=')
      if (at <= 0) {
        throw invalid(`--env takes KEY=VALUE, not "${entry}".`)
      }
      return [entry.slice(0, at), entry.slice(at + 1)]
    })
  )
}

function describe(state: CustomAcpAgentState): string {
  const env = Object.entries(state.env).map(([key, value]) => `${key}=${value}`)
  return [
    `Custom ACP agent: ${state.enabled ? 'enabled' : 'disabled'}`,
    `  Command:     ${state.command ?? '(not set; the agent does not run without one)'}`,
    `  Arguments:   ${state.args.length > 0 ? JSON.stringify(state.args) : '(none)'}`,
    `  Environment: ${env.length > 0 ? env.join(' ') : '(none)'}`,
    `  Name:        ${state.name ?? `(the agent's own${state.reportedName ? `: ${state.reportedName}` : ''})`}`,
    `  Icon:        ${state.icon ? `${state.icon.type}, ${state.icon.bytes} bytes` : '(generic)'}`
  ].join('\n')
}

export const CUSTOM_ACP_AGENT_HANDLERS: Record<string, CommandHandler> = {
  'agent custom-acp set': async ({ flags, client, json }) => {
    const command = getOptionalStringFlag(flags, 'command')
    const args = flags.has('arg') ? getRepeatedStringFlag(flags, 'arg') : undefined
    const env = flags.has('env') ? environment(getRepeatedStringFlag(flags, 'env')) : undefined
    const name = getOptionalStringFlagAllowingEmpty(flags, 'name')
    const iconPath = getOptionalStringFlag(flags, 'icon')
    const params = {
      ...(command !== undefined ? { command } : {}),
      ...(args !== undefined ? { args } : {}),
      ...(env !== undefined ? { env } : {}),
      ...(name !== undefined ? { name: name.trim() || null } : {}),
      ...(iconPath !== undefined ? { icon: await iconDataUrl(iconPath) } : {}),
      ...(flags.has('enable') ? { enabled: true } : {})
    }
    if (Object.keys(params).length === 0) {
      throw invalid('Nothing to set: pass --command, --arg, --env, --name, --icon or --enable.')
    }
    const result = await client.call<CustomAcpAgentState>('customAcpAgent.set', params)
    printResult(result, json, describe)
  },
  'agent custom-acp show': async ({ client, json }) => {
    const result = await client.call<CustomAcpAgentState>('customAcpAgent.show')
    printResult(result, json, describe)
  }
}
