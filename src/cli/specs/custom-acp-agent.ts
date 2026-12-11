import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const CUSTOM_ACP_AGENT_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['agent', 'custom-acp', 'set'],
    summary: 'Set up the Custom ACP agent, as its row in Settings > Agents does',
    usage:
      'orca agent custom-acp set [--command <path>] [--arg <word>]... [--env KEY=VALUE]... [--name <name>] [--icon <image path>] [--enable] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'command', 'arg', 'env', 'name', 'icon', 'enable'],
    repeatableFlags: ['arg', 'env'],
    booleanFlags: ['enable'],
    notes: [
      'Changes only what you pass, so running it again with the same flags changes nothing.',
      '--arg and --env replace the agent’s whole Arguments and Environment. Write an argument that starts with -- as --arg=--acp.',
      '--icon reads a PNG, JPEG, SVG or WebP file of at most 256 KB. --name "" goes back to the name the agent reports.',
      'Needs Orca running; it changes that Orca’s settings.'
    ],
    examples: [
      'orca agent custom-acp set --command /opt/acp/bin/my-agent --arg=--acp --env PROFILE=work --name "My agent" --icon ./icon.png --enable',
      'orca agent custom-acp set --name ""'
    ]
  },
  {
    path: ['agent', 'custom-acp', 'show'],
    summary: 'Show the Custom ACP agent’s settings',
    usage: 'orca agent custom-acp show [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca agent custom-acp show --json']
  }
]
