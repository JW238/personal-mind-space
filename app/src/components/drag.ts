import type { ID } from '../data/types'

/** 拖拽时放进 dataTransfer 的类型：任务 id + 抓住的是线段的第几天 */
export const DRAG_TYPE = 'application/x-pms-task'

export interface DragPayload {
  id: ID
  /** 抓住线段时，鼠标在线段的第几天（从 0 开始）。从左栏拖进来时是 0 */
  grabOffset: number
}

export function readDrag(e: React.DragEvent): DragPayload | null {
  const raw = e.dataTransfer.getData(DRAG_TYPE)
  if (!raw) return null
  try {
    return JSON.parse(raw) as DragPayload
  } catch {
    return null
  }
}
