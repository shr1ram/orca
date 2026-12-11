import { describe, expect, it } from 'vitest'
import { agentLaunchSettingsMutationUpdates } from '../../../../../shared/agent-launch/choices/agent-launch-settings'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { setCustomAcpAgent } from './custom-acp-agent-methods'

// The runtime applies each mutation the way the settings row's writes are applied.
function fakeRuntime(initial: Partial<GlobalSettings>) {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the mutations read only the fields given.
  let settings = { ...initial } as GlobalSettings
  const store = {
    getSettings: () => settings,
    updateSettings: (updates: Partial<GlobalSettings>) => {
      settings = { ...settings, ...updates }
    }
  }
  return {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only these members are called.
    runtime: {
      requireStore: () => store,
      mutateClientAgentLaunchSettings: async (
        mutation: Parameters<typeof agentLaunchSettingsMutationUpdates>[1]
      ) => {
        settings = {
          ...settings,
          ...agentLaunchSettingsMutationUpdates(settings, mutation, 'darwin')
        }
        return {}
      }
    } as unknown as Parameters<typeof setCustomAcpAgent>[0],
    settings: () => settings
  }
}

const ICON = `data:image/png;base64,${Buffer.from([1, 2, 3]).toString('base64')}`

describe('setCustomAcpAgent', () => {
  it('writes the agent as the settings row does, and again changes nothing', async () => {
    const { runtime, settings } = fakeRuntime({
      disabledTuiAgents: ['custom-acp'],
      agentDefaultEnv: { 'custom-acp': { OLD: '1' } }
    })
    const params = {
      command: '/opt/curie/bin/curie-acp',
      args: ['--acp', '--profile', 'two words'],
      env: { CURIE_HOME: '/tmp/curie' },
      name: 'Curie',
      icon: ICON,
      enabled: true
    }
    const first = await setCustomAcpAgent(runtime, params)
    expect(first).toEqual({
      command: '/opt/curie/bin/curie-acp',
      args: ['--acp', '--profile', 'two words'],
      env: { CURIE_HOME: '/tmp/curie' },
      name: 'Curie',
      reportedName: null,
      icon: { type: 'image/png', bytes: 3 },
      enabled: true
    })
    const once = JSON.stringify(settings())
    expect(await setCustomAcpAgent(runtime, params)).toEqual(first)
    expect(JSON.stringify(settings())).toBe(once)
  })

  it('keeps what it is not given, and clears name and icon on null', async () => {
    const { runtime } = fakeRuntime({})
    await setCustomAcpAgent(runtime, { command: 'curie-acp', name: 'Curie', icon: ICON })
    const after = await setCustomAcpAgent(runtime, { name: null, icon: null })
    expect(after).toMatchObject({ command: 'curie-acp', name: null, icon: null })
  })
})
