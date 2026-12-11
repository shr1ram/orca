import { resolve } from 'node:path'
import { isNativeChatAgent } from '../../shared/agent-launch/permissions/agent-chat-permission-support'
import type { AssistantListing } from '../../shared/rpc-contract/assistants/assistant-params'
import type { AssistantRecord } from '../../shared/assistants/assistant-types'
import {
  addAssistant,
  removeAssistant,
  type AssistantRuntime,
  type AssistantStore
} from './assistant-pinning'

function listing(store: AssistantStore, record: AssistantRecord): AssistantListing {
  return {
    id: record.id,
    agent: record.agent,
    folderPath: store.getFolderWorkspace(record.folderWorkspaceId)?.folderPath ?? null,
    folderWorkspaceId: record.folderWorkspaceId,
    pinnedChats: record.pinnedChats?.length ?? 0
  }
}

export function listAssistants(store: AssistantStore): AssistantListing[] {
  return (store.getSettings().assistants ?? []).map((record) => listing(store, record))
}

function sameFolder(a: string | null, b: string): boolean {
  return a !== null && resolve(a) === resolve(b)
}

/** Pins `agent` to `folderPath` once: an existing pin of the same pair is returned as it is. */
export async function pinAssistantOnce(
  store: AssistantStore,
  runtime: AssistantRuntime,
  args: { agent: string; folderPath: string }
): Promise<AssistantListing & { created: boolean }> {
  if (!isNativeChatAgent(args.agent)) {
    throw new Error(
      `${args.agent} can't be pinned: pin an agent that opens as a chat, such as claude, codex or custom-acp.`
    )
  }
  const existing = listAssistants(store).find(
    (entry) => entry.agent === args.agent && sameFolder(entry.folderPath, args.folderPath)
  )
  if (existing) {
    return { ...existing, created: false }
  }
  return { ...listing(store, await addAssistant(store, runtime, args)), created: true }
}

/** Unpins by id, or by agent and folder; nothing pinned that way is not an error. */
export function unpinAssistantMatching(
  store: AssistantStore,
  args: { id?: string; agent?: string; folderPath?: string }
): { removed: AssistantListing[] } {
  const removed = listAssistants(store).filter((entry) =>
    args.id !== undefined
      ? entry.id === args.id
      : entry.agent === args.agent && sameFolder(entry.folderPath, args.folderPath!)
  )
  for (const entry of removed) {
    removeAssistant(store, { id: entry.id })
  }
  return { removed }
}
