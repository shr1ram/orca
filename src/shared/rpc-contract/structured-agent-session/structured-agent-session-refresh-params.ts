import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { OptionsParams } from './structured-agent-session-params'

export const RefreshFromAgentParams = lazyZodSchema(() =>
  OptionsParams.extend({ mode: z.enum(['probe', 'auto', 'force']) }).strict()
)
