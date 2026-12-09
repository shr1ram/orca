import { useEffect } from 'react'
import { useAppStore } from '@/store/index'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import {
  keybindingMatchesAction,
  matchKeybindingDigitIndex
} from '../../../../../shared/keybindings/matching'
import { closeGridView, hasGridView } from '@/lib/workspace/grid-view/grid-view-store'
import { focusGridCellByNumber } from '@/lib/workspace/grid-view/grid-view-activation'

/** ⌥⌘1–9 shows that cell alone; ⌥⌘W closes the view. Not forwarded from inside browser pages. */
export function useGridViewShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat || event.isComposing || !hasGridView()) {
        return
      }
      const { keybindings, settings } = useAppStore.getState()
      const platform = getShortcutPlatform()
      const options = {
        context:
          event.target instanceof HTMLElement &&
          event.target.classList.contains('xterm-helper-textarea')
            ? ('terminal' as const)
            : ('app' as const),
        terminalShortcutPolicy: settings?.terminalShortcutPolicy
      }
      const cellIndex = matchKeybindingDigitIndex(
        'gridView.focusCellByIndex',
        event,
        platform,
        keybindings,
        options
      )
      if (cellIndex !== null) {
        if (!focusGridCellByNumber(cellIndex + 1)) {
          return
        }
      } else if (keybindingMatchesAction('gridView.close', event, platform, keybindings, options)) {
        closeGridView()
      } else {
        return
      }
      event.preventDefault()
      event.stopPropagation()
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [])
}
