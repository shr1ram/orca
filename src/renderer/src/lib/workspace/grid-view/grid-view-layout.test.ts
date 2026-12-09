import { describe, expect, it } from 'vitest'
import { addToGridView, layoutGridView, type GridViewColumns } from './grid-view-layout'

describe('grid view layout', () => {
  it('fills four columns, then three cells per column, then refuses', () => {
    let columns: GridViewColumns = []
    for (let i = 1; i <= 12; i += 1) {
      columns = addToGridView(columns, `w${i}`)!
      expect(addToGridView(columns, `w${i}`)).toBe(columns)
    }
    expect(columns).toEqual([
      ['w1', 'w5', 'w6'],
      ['w2', 'w7', 'w8'],
      ['w3', 'w9', 'w10'],
      ['w4', 'w11', 'w12']
    ])
    expect(addToGridView(columns, 'w13')).toBeNull()
  })

  it('gives columns equal widths and cells in a column equal heights', () => {
    expect(layoutGridView([['a', 'b'], ['c']])).toEqual([
      { workspaceId: 'a', left: 0, top: 0, width: 0.5, height: 0.5 },
      { workspaceId: 'b', left: 0, top: 0.5, width: 0.5, height: 0.5 },
      { workspaceId: 'c', left: 0.5, top: 0, width: 0.5, height: 1 }
    ])
  })
})
