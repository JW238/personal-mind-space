import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { addDays, currentYearMonth, shiftYearMonth, todayString } from './dates'
import { useAllMonths } from './queries'
import type { ID } from './types'

export interface ReviewNeed {
  from: string
  to: string
  openCount: number
  early: boolean // 月底提前回顾（还没到下个月）
}

/**
 * 判断现在是否需要月末回顾：
 * 1. 过去的月份还有未完成的任务 → 回顾它，迁移到本月
 * 2. 本月只剩最后 3 天 → 可以提前回顾，迁移到下个月
 */
export function useReviewNeed(): ReviewNeed | null | undefined {
  const months = useAllMonths()
  const openByMonth = useLiveQuery(async () => {
    const open = await db.nodes.where('status').equals('open').toArray()
    const counts = new Map<ID, number>()
    for (const n of open)
      if ((n.isTask || n.habitPerWeek) && !n.deletedAt && !n.inInbox)
        counts.set(n.monthId, (counts.get(n.monthId) ?? 0) + 1)
    return counts
  })
  if (!months || !openByMonth) return undefined

  const current = currentYearMonth()
  const past = months.filter((m) => m.yearMonth < current && (openByMonth.get(m.id) ?? 0) > 0).at(-1)
  if (past) return { from: past.yearMonth, to: current, openCount: openByMonth.get(past.id)!, early: false }

  const daysLeft = Number(addDays(`${shiftYearMonth(current, 1)}-01`, -1).slice(8)) - Number(todayString().slice(8))
  const cur = months.find((m) => m.yearMonth === current)
  if (cur && daysLeft < 3 && (openByMonth.get(cur.id) ?? 0) > 0) {
    return { from: current, to: shiftYearMonth(current, 1), openCount: openByMonth.get(cur.id)!, early: true }
  }
  return null
}
