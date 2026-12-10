import { useCallback, useEffect, useRef } from 'react'
import {
  commitGridViewSidebarDrop,
  endGridViewSidebarDrag,
  trackGridViewSidebarDrag
} from '@/lib/workspace/grid-view/grid-view-sidebar-drag'

const DRAG_THRESHOLD_PX = 5

/** Drags an assistant's workspace into the grid view like a project row; a press that doesn't move
 *  stays a click. Only the pointer that started it moves or ends it; Escape cancels it. */
export function useAssistantGridDrag(workspaceId: string): {
  onPointerDown: (event: React.PointerEvent) => void
  /** True right after a drag, so the click it ends with is ignored. */
  wasDragged: () => boolean
} {
  const dragged = useRef(false)
  const cancelActive = useRef<(() => void) | null>(null)
  // Unmounting mid-drag leaves no window listeners or drop preview behind.
  useEffect(() => () => cancelActive.current?.(), [])
  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.button !== 0 || cancelActive.current) {
        return
      }
      const pointerId = event.pointerId
      const start = { x: event.clientX, y: event.clientY }
      dragged.current = false
      const detach = (): void => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', stop)
        window.removeEventListener('pointercancel', stop)
        window.removeEventListener('keydown', escape, true)
        cancelActive.current = null
      }
      const cancel = (): void => {
        detach()
        endGridViewSidebarDrag()
      }
      const move = (e: PointerEvent): void => {
        if (e.pointerId !== pointerId) {
          return
        }
        if (
          !dragged.current &&
          Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD_PX
        ) {
          return
        }
        dragged.current = true
        trackGridViewSidebarDrag(e.clientX, e.clientY, workspaceId)
      }
      const stop = (e: PointerEvent): void => {
        if (e.pointerId !== pointerId) {
          return
        }
        detach()
        if (dragged.current && e.type === 'pointerup') {
          commitGridViewSidebarDrop(e.clientX, e.clientY, [workspaceId])
        } else {
          endGridViewSidebarDrag()
        }
      }
      const escape = (e: KeyboardEvent): void => {
        if (e.key === 'Escape' && dragged.current) {
          e.preventDefault()
          e.stopPropagation()
          cancel()
        }
      }
      cancelActive.current = cancel
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', stop)
      window.addEventListener('pointercancel', stop)
      window.addEventListener('keydown', escape, true)
    },
    [workspaceId]
  )
  const wasDragged = useCallback(() => {
    const was = dragged.current
    dragged.current = false
    return was
  }, [])
  return { onPointerDown, wasDragged }
}
