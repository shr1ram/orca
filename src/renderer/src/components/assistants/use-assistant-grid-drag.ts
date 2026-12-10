import { useCallback, useRef } from 'react'
import {
  commitGridViewSidebarDrop,
  endGridViewSidebarDrag,
  trackGridViewSidebarDrag
} from '@/lib/workspace/grid-view/grid-view-sidebar-drag'

const DRAG_THRESHOLD_PX = 5

/** Drags an assistant's workspace into the grid view like a project row; a press that doesn't move
 *  stays a click. */
export function useAssistantGridDrag(workspaceId: string): {
  onPointerDown: (event: React.PointerEvent) => void
  /** True right after a drag, so the click it ends with is ignored. */
  wasDragged: () => boolean
} {
  const dragged = useRef(false)
  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.button !== 0) {
        return
      }
      const start = { x: event.clientX, y: event.clientY }
      dragged.current = false
      const move = (e: PointerEvent): void => {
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
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', stop)
        window.removeEventListener('pointercancel', stop)
        if (dragged.current && e.type === 'pointerup') {
          commitGridViewSidebarDrop(e.clientX, e.clientY, [workspaceId])
        } else {
          endGridViewSidebarDrag()
        }
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', stop)
      window.addEventListener('pointercancel', stop)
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
