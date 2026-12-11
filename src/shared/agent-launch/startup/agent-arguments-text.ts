import { quoteStartupArg, type AgentStartupShell } from './tui-agent-startup-shell'

// Characters no supported startup shell (sh, fish, PowerShell, cmd) reads specially.
const PLAIN_WORD = /^[A-Za-z0-9_./:=+-]+$/

/** Arguments as the text of an agent's Arguments setting, which chats read back word for word with
 *  `tokenizeStartupCommand` for the same shell; plain words stay unquoted so the field stays readable. */
export function agentArgumentsText(words: readonly string[], shell: AgentStartupShell): string {
  return words
    .map((word) => (PLAIN_WORD.test(word) ? word : quoteStartupArg(word, shell)))
    .join(' ')
}
