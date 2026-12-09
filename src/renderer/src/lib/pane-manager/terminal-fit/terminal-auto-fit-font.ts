/** The parts of an xterm and its managed pane auto-fit reads and writes. */
type AutoFitTerminal = { options: { fontSize?: number } }
type AutoFitPane = {
  terminal: AutoFitTerminal
  container?: { clientWidth: number } | null
  fitAddon: { proposeDimensions(): { cols: number; rows: number } | undefined }
}

function proposedCols(pane: AutoFitPane): number | null {
  try {
    return pane.fitAddon.proposeDimensions()?.cols ?? null
  } catch {
    return null
  }
}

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

let config = DEFAULT_TERMINAL_AUTO_FIT

export function setTerminalAutoFitConfig(next: TerminalAutoFitConfig): void {
  config = next
}

/**
 * Font size for a pane, from the columns it really shows at each candidate whole-px size (`colsAt`):
 * the user's `base` size when that shows `minColumns`, else the largest size that does, never below
 * `minFontSize`. It shrinks only while the shown columns are short and grows only to a size measured to
 * fit, so at a fixed pane width it settles after one change and cannot flip between two sizes (cell
 * widths are whole device pixels, so columns do not scale with the font size). Whole px sizes keep the
 * WebGL glyph atlases to at most one per size between min and base.
 */
export function planAutoFitFontSize(args: {
  base: number
  current: number
  minColumns: number
  minFontSize: number
  /** Columns the pane shows at that font size; null when it cannot be measured. */
  colsAt: (size: number) => number | null
  /** False skips trying larger sizes (the pane width has not changed since the last try). */
  mayGrow: boolean
}): number {
  const { base, current, minColumns, minFontSize, colsAt, mayGrow } = args
  const floor = Math.min(base, minFontSize)
  const cols = colsAt(current)
  if (cols === null) {
    return current
  }
  if (current > base || (cols < minColumns && current > floor)) {
    // Start from the proportional guess, then step down until the pane really shows enough columns.
    let size = Math.max(floor, Math.min(current - 1, Math.floor((cols * current) / minColumns)))
    if (current > base) {
      size = Math.min(size, base)
    }
    while (size > floor) {
      const shown = colsAt(size)
      if (shown === null || shown >= minColumns) {
        break
      }
      size -= 1
    }
    return size
  }
  if (current >= base || !mayGrow) {
    return current
  }
  for (let size = base; size > current; size -= 1) {
    const shown = colsAt(size)
    if (shown !== null && shown >= minColumns) {
      return size
    }
  }
  return current
}

type AutoFitState = {
  /** The user's size for this pane (settings, or its zoom), set by appearance. */
  base: number
  applied: number
  /** Zoomed with Cmd +/-: the user picked this pane's size, so auto-fit leaves it alone. */
  paused: boolean
  /** Pane width when larger sizes were last tried. */
  grewAtWidth: number | null
}
const states = new WeakMap<AutoFitTerminal, AutoFitState>()

function stateFor(terminal: AutoFitTerminal, base: number): AutoFitState {
  let state = states.get(terminal)
  if (!state) {
    state = { base, applied: base, paused: false, grewAtWidth: null }
    states.set(terminal, state)
  }
  return state
}

/** What appearance should write for the user's size `base`: the fitted size while that base is unchanged. */
export function autoFitFontSizeFor(terminal: AutoFitTerminal, base: number): number {
  const state = stateFor(terminal, base)
  if (state.base !== base) {
    // A new user size (settings, zoom, reset) starts from itself; the next fit shrinks it if needed.
    state.base = base
    state.applied = base
    state.grewAtWidth = null
  }
  return config.enabled && !state.paused ? state.applied : base
}

/** A Cmd +/- zoom pauses auto-fit for the pane until Cmd+0 resets it. */
export function setTerminalAutoFitPaused(terminal: AutoFitTerminal, paused: boolean): void {
  const state = stateFor(terminal, terminal.options.fontSize ?? 0)
  state.paused = paused
}

/** Called before a fit measures the pane; returns true when it changed the font size. */
export function applyTerminalAutoFitFont(pane: AutoFitPane): boolean {
  const terminal = pane.terminal
  const current = terminal.options.fontSize
  if (!current) {
    return false
  }
  const state = stateFor(terminal, current)
  if (!config.enabled || state.paused) {
    return false
  }
  const width = pane.container?.clientWidth ?? 0
  const mayGrow = width > 0 && width !== state.grewAtWidth
  const colsAt = (size: number): number | null => {
    if (terminal.options.fontSize !== size) {
      terminal.options.fontSize = size
    }
    return proposedCols(pane)
  }
  const target = planAutoFitFontSize({
    base: state.base,
    current,
    minColumns: config.minColumns,
    minFontSize: config.minFontSize,
    colsAt,
    mayGrow
  })
  if (mayGrow) {
    state.grewAtWidth = width
  }
  if (terminal.options.fontSize !== target) {
    terminal.options.fontSize = target
  }
  state.applied = target
  return target !== current
}
