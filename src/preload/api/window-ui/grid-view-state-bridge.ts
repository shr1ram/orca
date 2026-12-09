import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export type GridViewStateApi = {
  /** The saved desktop grid view (JSON), or null. */
  read: () => Promise<string | null>
  /** Saves it, or clears it with null; main writes in arrival order, starting as each arrives. */
  write: (raw: string | null) => void
}

export const gridViewStateApi = {
  read: () => ipcRenderer.invoke('gridView:read'),
  write: (raw) => {
    void ipcRenderer.invoke('gridView:write', raw)
  }
} satisfies PreloadApi['gridViewState']
