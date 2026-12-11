import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const ASSISTANT_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['assistant', 'pin'],
    summary: 'Pin a chat agent to the sidebar, with its chats kept in a folder',
    usage: 'orca assistant pin --agent <agent id> --folder <path> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'agent', 'folder'],
    notes: [
      'The same as Settings > Agents > Pin to sidebar…. Pinning the same agent to the same folder again changes nothing, and pinning one you unpinned brings its chats back.',
      '--agent is an agent id such as claude, codex or custom-acp; it must be one that opens as a chat.'
    ],
    examples: ['orca assistant pin --agent custom-acp --folder ~/notes']
  },
  {
    path: ['assistant', 'list'],
    summary: 'List the pinned assistants',
    usage: 'orca assistant list [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca assistant list --json']
  },
  {
    path: ['assistant', 'unpin'],
    summary: 'Remove an assistant from the sidebar; its chats are kept',
    usage: 'orca assistant unpin (--id <id> | --agent <agent id> --folder <path>) [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'id', 'agent', 'folder'],
    examples: ['orca assistant unpin --agent custom-acp --folder ~/notes']
  }
]
