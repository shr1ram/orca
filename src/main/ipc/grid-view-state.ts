import { app, ipcMain, type WebContents } from 'electron'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { GridViewScreen } from '../../shared/keybindings/grid-view-shortcuts'

// The desktop grid view's saved layout. A file of its own, outside profile state and UI state, so no
// runtime RPC, paired client, phone or settings sync ever reads it.
const GRID_VIEW_FILE = 'grid-view.json'
const MAX_BYTES = 64 * 1024

function gridViewPath(): string {
  return join(app.getPath('userData'), GRID_VIEW_FILE)
}

async function readGridViewState(): Promise<string | null> {
  try {
    const raw = await readFile(gridViewPath(), 'utf8')
    return raw.length <= MAX_BYTES ? raw : null
  } catch {
    return null
  }
}

async function writeGridViewState(raw: unknown): Promise<void> {
  const path = gridViewPath()
  if (raw === null) {
    await rm(path, { force: true })
    return
  }
  if (typeof raw !== 'string' || raw.length > MAX_BYTES) {
    return
  }
  // Temp file + rename: a crash mid-write leaves the previous view, never half a file.
  const temp = `${path}.tmp`
  await writeFile(temp, raw, 'utf8')
  await rename(temp, path)
}

// Writes run one at a time in arrival order, each starting as soon as it arrives (no batching delay).
let writes: Promise<void> = Promise.resolve()

// What each window's grid shows, by renderer id, so shortcut routing can yield grid chords to it.
const screens = new Map<number, GridViewScreen>()

export function getGridViewScreen(renderer: WebContents | null | undefined): GridViewScreen {
  return (renderer && screens.get(renderer.id)) ?? 'none'
}

export function registerGridViewStateHandlers(): void {
  ipcMain.handle('gridView:setScreen', (event, screen: unknown) => {
    const { id } = event.sender
    if (!screens.has(id)) {
      event.sender.once('destroyed', () => screens.delete(id))
    }
    screens.set(id, screen === 'grid' || screen === 'focus' ? screen : 'none')
  })
  ipcMain.handle('gridView:read', () => readGridViewState())
  ipcMain.handle('gridView:write', (_event, raw: unknown) => {
    writes = writes
      .then(() => writeGridViewState(raw))
      .catch((error: unknown) => console.warn('[grid-view] could not save the grid view', error))
    return writes
  })
}
