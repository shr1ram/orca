import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

const Folder = lazyZodSchema(() =>
  z
    .string()
    .max(4096)
    .refine((path) => path.trim().length > 0 && !path.includes('\0'), 'Invalid folder')
)
const AgentId = lazyZodSchema(() => z.string().min(1).max(64))

export const AssistantPinParams = lazyZodSchema(() =>
  z.object({ agent: AgentId, folderPath: Folder }).strict()
)

/** By its id, or by the agent and folder it was pinned with. */
export const AssistantUnpinParams = lazyZodSchema(() =>
  z
    .object({
      id: z.string().min(1).optional(),
      agent: AgentId.optional(),
      folderPath: Folder.optional()
    })
    .strict()
    .refine(
      (value) =>
        value.id !== undefined || (value.agent !== undefined && value.folderPath !== undefined),
      {
        message: 'Name the assistant by id, or by agent and folder.'
      }
    )
)

/** A pinned assistant as `orca assistant list` shows it. */
export type AssistantListing = {
  id: string
  agent: string
  /** The folder its chats run in; null when its workspace is gone. */
  folderPath: string | null
  folderWorkspaceId: string
  pinnedChats: number
}
