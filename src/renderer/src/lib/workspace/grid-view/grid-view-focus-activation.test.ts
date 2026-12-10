import { beforeEach, expect, it, vi } from 'vitest'

const activated: string[] = []
vi.mock('./grid-view-activation', () => ({
  activateGridCell: (id: string) => activated.push(id)
}))

import { useAppStore } from '@/store'
import { activateGridCellFromFocus, noteGridUserInput } from './grid-view-focus-activation'

beforeEach(() => {
  activated.length = 0
  vi.restoreAllMocks()
  useAppStore.setState({ activeWorktreeId: 'a' })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

it('focus that moves into another cell by itself does not make it active', () => {
  noteGridUserInput(0)
  expect(activateGridCellFromFocus('b', 5000)).toBe(false)
  expect(activated).toEqual([])
  expect(console.warn).toHaveBeenCalledOnce()
})

it('focus right after a press or key (a click, Tab) makes the cell active', () => {
  noteGridUserInput(5000)
  expect(activateGridCellFromFocus('b', 5300)).toBe(true)
  expect(activated).toEqual(['b'])
})

it('focus inside the active cell changes nothing and is not reported', () => {
  noteGridUserInput(0)
  expect(activateGridCellFromFocus('a', 5000)).toBe(true)
  expect(activated).toEqual([])
  expect(console.warn).not.toHaveBeenCalled()
})
