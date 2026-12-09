import type { KeybindingDefinition } from './types'

// Why: Mod+1–9 switch workspaces and Mod+Shift+3/4/5 are macOS screenshots; elsewhere Ctrl+Alt is AltGr, so unbound.
function macOnly(binding: string): KeybindingDefinition['defaultBindings'] {
  return { darwin: [binding], linux: [], win32: [] }
}

type Direction = 'Left' | 'Right' | 'Up' | 'Down'

function moveDefinition(direction: Direction): KeybindingDefinition {
  return {
    id: `gridView.activate${direction}` satisfies `gridView.activate${Direction}`,
    title: `Make Grid Cell ${direction} Active`,
    group: 'Global',
    // Why: scoped to the grid on screen, where it wins over worktree history and bot items; main yields to it there.
    scope: 'gridView',
    allowInTerminal: true,
    searchKeywords: ['shortcut', 'grid', 'view', 'cell', 'active', 'move', direction.toLowerCase()],
    defaultBindings: macOnly(`Mod+Alt+Arrow${direction}`)
  }
}

export const KEYBINDING_DEFINITIONS_GRID_VIEW: readonly KeybindingDefinition[] = [
  {
    id: 'gridView.focusCellByIndex',
    title: 'Make Grid Cell 1–9 Active',
    group: 'Global',
    scope: 'global',
    allowInTerminal: true,
    searchKeywords: ['shortcut', 'grid', 'view', 'cell', 'active', 'number', 'digit', '1-9'],
    defaultBindings: macOnly('Mod+Alt+1')
  },
  {
    id: 'gridView.toggleFocus',
    title: 'Show Active Grid Cell Alone / Back to View',
    group: 'Global',
    scope: 'global',
    allowInTerminal: true,
    searchKeywords: ['shortcut', 'grid', 'view', 'cell', 'focus', 'alone', 'back', 'full'],
    defaultBindings: macOnly('Mod+Alt+0')
  },
  moveDefinition('Left'),
  moveDefinition('Right'),
  moveDefinition('Up'),
  moveDefinition('Down'),
  {
    id: 'gridView.close',
    title: 'Close Grid View',
    group: 'Global',
    scope: 'global',
    searchKeywords: ['shortcut', 'grid', 'view', 'close', 'end'],
    defaultBindings: macOnly('Mod+Alt+W')
  }
]
