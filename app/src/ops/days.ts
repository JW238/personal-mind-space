import { db } from '../data/db'
import type { Day, HabitLog, ID } from '../data/types'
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

/** 保存日记的优化版本（右栏），不影响原稿 */
export async function saveRevision(date: string, revision: unknown, revisionText: string) {
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    await db.days.update(day.id, touch({ revision, revisionText }))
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

/** 打卡并保存这次的选项和文字（再次保存会覆盖） */
export async function saveHabitLog(date: string, habitId: ID, log: HabitLog) {
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    const ids = day.habitIds ?? []
    const clean: HabitLog = {}
    if (log.tags?.length) clean.tags = log.tags
    if (log.note?.trim()) clean.note = log.note.trim()
    if (log.count && log.count > 0) clean.count = Math.min(999, Math.floor(log.count))
    if (log.networking) clean.networking = true
    await db.days.update(
      day.id,
      touch({
        habitIds: ids.includes(habitId) ? ids : [...ids, habitId],
        habitLogs: { ...(day.habitLogs ?? {}), [habitId]: clean },
      }),
    )
  })
}

/** 取消某天的打卡（连同记录） */
export async function clearHabitDay(date: string, habitIds: ID[]) {
  await db.transaction('rw', db.days, async () => {
    const day = await getOrCreateDay(date)
    const logs = { ...(day.habitLogs ?? {}) }
    for (const id of habitIds) delete logs[id]
    await db.days.update(
      day.id,
      touch({ habitIds: (day.habitIds ?? []).filter((x) => !habitIds.includes(x)), habitLogs: logs }),
    )
  })
}
