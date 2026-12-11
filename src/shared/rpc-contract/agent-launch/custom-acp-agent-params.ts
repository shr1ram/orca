import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  CUSTOM_ACP_AGENT_ICON_MAX_BYTES,
  CUSTOM_ACP_AGENT_ICON_MIME_TYPES
} from '../../agent-launch/catalog/custom-acp-agent-icon'

const Text = lazyZodSchema(() =>
  z
    .string()
    .max(4096)
    .refine((value) => !value.includes('\0'), 'Invalid value')
)
const EnvName = lazyZodSchema(() =>
  z
    .string()
    .min(1)
    .max(256)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Invalid variable name')
)
const ICON_PREFIXES = [...new Set(Object.values(CUSTOM_ACP_AGENT_ICON_MIME_TYPES))].map(
  (type) => `data:${type};base64,`
)
// Base64 of the largest icon, plus its prefix.
const ICON_MAX_LENGTH = Math.ceil(CUSTOM_ACP_AGENT_ICON_MAX_BYTES / 3) * 4 + 32

/** What `orca agent custom-acp set` changes; an omitted field keeps its setting. */
export const CustomAcpAgentSetParams = lazyZodSchema(() =>
  z
    .object({
      command: Text.optional(),
      /** Replaces the agent's Arguments, word by word. */
      args: z.array(Text).max(128).optional(),
      /** Replaces the agent's Environment. */
      env: z
        .record(EnvName, Text)
        .refine((value) => Object.keys(value).length <= 128)
        .optional(),
      /** Null clears the name, so the agent's own reported name shows. */
      name: z.string().trim().max(256).nullable().optional(),
      /** An image data URL under the settings icon's rules; null clears it. */
      icon: z
        .string()
        .max(ICON_MAX_LENGTH)
        .refine((value) => ICON_PREFIXES.some((prefix) => value.startsWith(prefix)), {
          message: 'Agent icons must be PNG, JPEG, SVG or WebP images.'
        })
        .nullable()
        .optional(),
      enabled: z.boolean().optional()
    })
    .strict()
)

/** What `orca agent custom-acp show` and `set` answer. */
export type CustomAcpAgentState = {
  /** The Command setting; null until set, and the agent does not run without one. */
  command: string | null
  args: string[]
  env: Record<string, string>
  /** The name the user gave it, and the one the agent last reported. */
  name: string | null
  reportedName: string | null
  /** The icon's image type and size; null shows the generic glyph. */
  icon: { type: string; bytes: number } | null
  enabled: boolean
}
