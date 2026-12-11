import { describe, expect, it } from 'vitest'
import { agentArgumentsText } from './agent-arguments-text'
import { tokenizeStartupCommand } from './tui-agent-startup-shell'

const WORDS = [
  '--acp',
  '--profile',
  'two words',
  '',
  "it's",
  'say "hi"',
  'C:\\Tools\\a b',
  '50%',
  '$HOME'
]

describe('agentArgumentsText', () => {
  it.each(['posix', 'powershell', 'cmd'] as const)('reads back word for word in %s', (shell) => {
    const parsed = tokenizeStartupCommand(agentArgumentsText(WORDS, shell), shell)
    expect(parsed.ok && parsed.tokens).toEqual(WORDS)
  })

  it('leaves plain words unquoted', () => {
    expect(agentArgumentsText(['--acp', '--profile=work'], 'posix')).toBe('--acp --profile=work')
  })
})
