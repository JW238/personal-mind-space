import type { BaseRecord } from '../data/types'

/**
 * 操作层的公共工具。
 *
 * 以后做"撤销"时，会在这里加一个记录每次操作的机制；
 * 现在先保持简单。
 */

/** 为新记录生成 id 和时间戳 */
export function newRecord(): BaseRecord {
  const now = Date.now()
  return { id: crypto.randomUUID(), createdAt: now, updatedAt: now }
}

/** 修改记录时带上新的 updatedAt */
export function touch<T extends object>(changes: T): T & { updatedAt: number } {
  return { ...changes, updatedAt: Date.now() }
}

/** 操作层抛出的"用户可以理解的"错误，页面可以直接显示 message */
export class OpError extends Error {}
