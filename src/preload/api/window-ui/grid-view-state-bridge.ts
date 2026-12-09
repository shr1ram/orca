import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'
import type { GridViewScreen } from '../../../shared/keybindings/grid-view-shortcuts'

export type GridViewStateApi = {
  /** The saved desktop grid view (JSON), or null. */
  read: () => Promise<string | null>
  /** Saves it, or clears it with null; main writes in arrival order. True once it is on disk. */
  write: (raw: string | null) => Promise<boolean>
  /** The grid earlier builds kept for every profile; null when there is none. */
  readLegacy: () => Promise<string | null>
  /** Removes that shared grid once a profile has adopted it. */
  forgetLegacy: () => Promise<boolean>
  /** What the grid shows, so main routes its chords here ahead of worktree history. */
  setScreen: (screen: GridViewScreen) => void
}

export const gridViewStateApi = {
  read: () => ipcRenderer.invoke('gridView:read'),
  write: (raw) => ipcRenderer.invoke('gridView:write', raw),
  readLegacy: () => ipcRenderer.invoke('gridView:readLegacy'),
  forgetLegacy: () => ipcRenderer.invoke('gridView:forgetLegacy'),
  setScreen: (screen) => {
    void ipcRenderer.invoke('gridView:setScreen', screen)
  }
} satisfies PreloadApi['gridViewState']
