import { resolve } from 'node:path'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import type { AssistantListing } from '../../shared/rpc-contract/assistants/assistant-params'

// A folder on this machine is made absolute; a paired host's path is passed as written.
function folderFlag(flags: Map<string, string | boolean>, isRemote: boolean): string | undefined {
  const folder = getOptionalStringFlag(flags, 'folder')
  return folder === undefined || isRemote ? folder : resolve(folder)
}

function line(entry: AssistantListing): string {
  const pins = entry.pinnedChats > 0 ? `, ${entry.pinnedChats} pinned chats` : ''
  return `${entry.agent}  ${entry.folderPath ?? '(folder workspace gone)'}  (${entry.id}${pins})`
}

export const ASSISTANT_HANDLERS: Record<string, CommandHandler> = {
  'assistant pin': async ({ flags, client, json }) => {
    const agent = getRequiredStringFlag(flags, 'agent')
    const folderPath = folderFlag(flags, client.isRemote)
    if (!folderPath) {
      throw new RuntimeClientError('invalid_argument', 'Missing required --folder.')
    }
    const result = await client.call<AssistantListing & { created: boolean }>('assistant.pin', {
      agent,
      folderPath
    })
    printResult(
      result,
      json,
      (value) => `${value.created ? 'Pinned' : 'Already pinned'}: ${line(value)}`
    )
  },
  'assistant list': async ({ client, json }) => {
    const result = await client.call<{ assistants: AssistantListing[] }>('assistant.list')
    printResult(result, json, (value) =>
      value.assistants.length > 0 ? value.assistants.map(line).join('\n') : 'No assistants pinned.'
    )
  },
  'assistant unpin': async ({ flags, client, json }) => {
    const id = getOptionalStringFlag(flags, 'id')
    const agent = getOptionalStringFlag(flags, 'agent')
    const folderPath = folderFlag(flags, client.isRemote)
    if (id === undefined && (agent === undefined || folderPath === undefined)) {
      throw new RuntimeClientError(
        'invalid_argument',
        'Name the assistant with --id, or with --agent and --folder.'
      )
    }
    const result = await client.call<{ removed: AssistantListing[] }>(
      'assistant.unpin',
      id !== undefined ? { id } : { agent, folderPath }
    )
    printResult(result, json, (value) =>
      value.removed.length > 0
        ? value.removed.map((entry) => `Unpinned: ${line(entry)}`).join('\n')
        : 'No assistant pinned that way.'
    )
  }
}
