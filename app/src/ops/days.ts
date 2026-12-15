import { db } from '../data/db'
import type { Day, ID } from '../data/types'
import { newRecord, OpError, touch } from './base'

export const MAX_FOCUS = 3

/** 取出某天的记录，没有就新建一条（必须在事务里调用） */
async function getOrCreateDay(date: string): Promise<Day> {
  const existing = await db.days.where('date').equals(date).first()
  if (existing) return existing
  const day: Day = { ...newRecord(), date, focusIds: [] }
  await db.days.add(day)
  return day
}

/** 设定今日聚焦（最多 3 件） */
export async function setFocus(date: string, ids: ID[]) {
  if (ids.length > MAX_FOCUS) throw new OpError(`今日聚焦最多 ${MAX_FOCUS} 件`)
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    await db.days.update(day.id, touch({ focusIds: ids }))
  })
}

/** 保存日记（编辑器停止输入片刻后自动调用） */
export async function saveJournal(date: string, journal: unknown, journalText: string) {
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    await db.days.update(day.id, touch({ journal, journalText }))
  })
}

/** 某天给某个习惯打勾 / 取消 */
export async function toggleHabitDay(date: string, habitId: ID) {
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    const ids = day.habitIds ?? []
    const next = ids.includes(habitId) ? ids.filter((x) => x !== habitId) : [...ids, habitId]
    await db.days.update(day.id, touch({ habitIds: next }))
  })
}
