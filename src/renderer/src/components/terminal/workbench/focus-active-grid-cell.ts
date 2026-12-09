import { useAppStore } from '@/store'
import { focusTerminalTabSurface } from '@/components/terminal-pane/input/focus/focus-terminal-tab-surface'

/** After a keyboard or button activation, keyboard focus follows into the active cell's terminal. */
export function focusActiveGridCell(): void {
  const { activeTabType, activeTabId } = useAppStore.getState()
  if ((activeTabType === 'terminal' || activeTabType === 'simulator') && activeTabId) {
    focusTerminalTabSurface(activeTabId)
  }
}
