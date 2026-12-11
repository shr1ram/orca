import { defineMethod } from '../../core'
import type { OrcaRuntimeService } from '../../../orca-runtime'
import {
  AssistantPinParams,
  AssistantUnpinParams
} from '../../../../../shared/rpc-contract/assistants/assistant-params'
import type { AssistantStore } from '../../../../assistants/assistant-pinning'
import {
  listAssistants,
  pinAssistantOnce,
  unpinAssistantMatching
} from '../../../../assistants/assistant-cli-operations'

/** The same store the sidebar's assistant handlers use. */
function assistantStore(runtime: OrcaRuntimeService): AssistantStore {
  const store = runtime.requireStore()
  const {
    updateSettings,
    getProjectGroups,
    getFolderWorkspaces,
    getFolderWorkspace,
    createProjectGroup
  } = store
  if (
    !updateSettings ||
    !getProjectGroups ||
    !getFolderWorkspaces ||
    !getFolderWorkspace ||
    !createProjectGroup
  ) {
    throw new Error('runtime_unavailable')
  }
  return {
    getSettings: () => ({ assistants: store.getSettings().assistants }),
    updateSettings: updateSettings.bind(store),
    getProjectGroups: getProjectGroups.bind(store),
    getFolderWorkspaces: getFolderWorkspaces.bind(store),
    getFolderWorkspace: getFolderWorkspace.bind(store),
    createProjectGroup: createProjectGroup.bind(store)
  }
}

export const ASSISTANT_METHODS = [
  defineMethod({
    name: 'assistant.list',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, { runtime }) => ({ assistants: listAssistants(assistantStore(runtime)) })
  }),
  defineMethod({
    name: 'assistant.pin',
    permission: 'settings-write',
    share: 'not-shared',
    params: AssistantPinParams,
    handler: (params, { runtime }) => pinAssistantOnce(assistantStore(runtime), runtime, params)
  }),
  defineMethod({
    name: 'assistant.unpin',
    permission: 'settings-write',
    share: 'not-shared',
    params: AssistantUnpinParams,
    handler: (params, { runtime }) => unpinAssistantMatching(assistantStore(runtime), params)
  })
]
