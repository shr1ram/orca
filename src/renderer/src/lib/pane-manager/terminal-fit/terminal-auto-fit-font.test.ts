import { describe, expect, it } from 'vitest'
import { chooseAutoFitFontSize } from './terminal-auto-fit-font'

const limits = { minColumns: 80, minFontSize: 9 }
// A pane `width` font-size-units wide shows width / size columns (cell width proportional to size).
const colsFor = (width: number, size: number): number => Math.floor(width / size)

/** Applies the rule until it stops changing, as repeated fits would. */
function settle(width: number, base: number, start: number): number[] {
  const sizes = [start]
  for (let i = 0; i < 6; i += 1) {
    const current = sizes.at(-1)!
    const next = chooseAutoFitFontSize({ ...limits, base, current, cols: colsFor(width, current) })
    if (next === current) {
      return sizes
    }
    sizes.push(next)
  }
  return sizes
}

describe('terminal auto-fit font size', () => {
  it('keeps the base size when the pane already shows the minimum columns', () => {
    expect(settle(14 * 120, 14, 14)).toEqual([14])
  })

  it('shrinks in one step to whole px that show the minimum columns, never below the floor', () => {
    expect(settle(14 * 60, 14, 14)).toEqual([14, 10])
    expect(colsFor(14 * 60, 10)).toBeGreaterThanOrEqual(80)
    expect(settle(14 * 30, 14, 14)).toEqual([14, 9])
  })

  it('grows back to the base size once there is room, and settles at every width', () => {
    expect(settle(14 * 120, 14, 9)).toEqual([9, 14])
    for (let width = 400; width <= 1600; width += 7) {
      const sizes = settle(width, 14, 14)
      // At most one change from any start: no flip-flop near the threshold.
      expect(sizes.length).toBeLessThanOrEqual(2)
      expect(settle(width, 14, sizes.at(-1)!)).toHaveLength(1)
    }
  })
})
