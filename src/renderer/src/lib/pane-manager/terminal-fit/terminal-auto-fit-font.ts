import type { Terminal } from '@xterm/xterm'
import type { ManagedPane } from '../pane-manager-types'
import { getProposedPaneDimensions } from './pane-fit-measurability'

export type TerminalAutoFitConfig = {
  enabled: boolean
  minColumns: number
  minFontSize: number
}

export const DEFAULT_TERMINAL_AUTO_FIT: TerminalAutoFitConfig = {
  enabled: true,
  minColumns: 80,
  minFontSize: 9
}

// Growing back needs this many spare columns, so a pane at the threshold can't flip between sizes.
const GROW_MARGIN_COLUMNS = 2

let config = DEFAULT_TERMINAL_AUTO_FIT

export function setTerminalAutoFitConfig(next: TerminalAutoFitConfig): void {
  config = next
}

/**
 * Font size for a pane that shows `cols` columns at `current` px: the user's `base` size when that
 * still shows `minColumns`, else the largest whole px size that does, never below `minFontSize`.
 * Whole px sizes keep the WebGL glyph atlases to at most one per size between min and base.
 */
export function chooseAutoFitFontSize(args: {
  base: number
  current: number
  cols: number
  minColumns: number
  minFontSize: number
}): number {
  const { base, current, cols, minColumns, minFontSize } = args
  const colsAt = (size: number): number => (cols * current) / size
  const needed = (size: number): number => minColumns + (size > current ? GROW_MARGIN_COLUMNS : 0)
  if (colsAt(base) >= needed(base)) {
    return base
  }
  const floor = Math.min(base, minFontSize)
  const fitting = Math.min(base, Math.max(floor, Math.floor((cols * current) / minColumns)))
  if (fitting > current && colsAt(fitting) < needed(fitting)) {
    return Math.max(floor, Math.min(current, base))
  }
  return fitting
}

type AutoFitState = { base: number; applied: number }
const states = new WeakMap<Terminal, AutoFitState>()

/** What appearance should write: the auto-fitted size while the user's size for the pane is unchanged. */
export function autoFitFontSizeFor(terminal: Terminal, base: number): number {
  const state = states.get(terminal)
  return config.enabled && state && state.base === base ? state.applied : base
}

/** Called before a fit measures the pane; returns true when it changed the font size. */
export function applyTerminalAutoFitFont(pane: ManagedPane): boolean {
  const terminal = pane.terminal
  const current = terminal.options.fontSize
  if (!current) {
    return false
  }
  let state = states.get(terminal)
  // Any size not set here (settings, zoom, restore) is the user's size for this pane.
  if (!state || state.applied !== current) {
    state = { base: current, applied: current }
    states.set(terminal, state)
  }
  let target = state.base
  if (config.enabled) {
    const cols = getProposedPaneDimensions(pane)?.cols
    if (!cols) {
      return false
    }
    target = chooseAutoFitFontSize({
      base: state.base,
      current,
      cols,
      minColumns: config.minColumns,
      minFontSize: config.minFontSize
    })
  }
  if (target === current) {
    return false
  }
  terminal.options.fontSize = target
  state.applied = target
  return true
}
