import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { addDays, todayString, weekStartOf } from './dates'
import { db } from './db'
import { countsTowardGoal } from './habits'
import { useAllMonths } from './queries'
import { useTaskContext } from './useTaskContext'
import type { HabitLog, ID, MindNode } from './types'

export interface HabitStat {
  perWeek: number
  /** 本周（周一到周日）完成次数 */
  week: number
  /** 这个习惯所在月份的完成次数 */
  month: number
  /** 这个月大约的目标次数：每周次数 × 月天数 / 7 */
  monthTarget: number
  /** 所有打过勾的日期（含迁移前的旧版本），用来画任意一周 */
  checked: Set<string>
  /** 其中算进目标的日期（放纵餐不算） */
  counted: Set<string>
  /** 每次打卡写下的选项和文字（按日期） */
  logs: Map<string, HabitLog>
  /** 这个习惯和它迁移前的旧版本的 id（取消打卡时一起清掉） */
  ids: ID[]
}

/**
 * 每个习惯的完成情况。
 * 打卡记录存在每一天（Day.habitIds）里。习惯在月末被带到下个月后会换一个新 id，
 * 所以统计时沿 carriedFrom 把旧版本也算上：跨月的那一周不会被拆成两半。
 */
export function useHabitStats(): Map<ID, HabitStat> | undefined {
  const ctx = useTaskContext()
  const months = useAllMonths()
  const days = useLiveQuery(() => db.days.filter((d) => !!d.habitIds?.length).toArray())

  return useMemo(() => {
    if (!ctx || !months || !days) return undefined
    const ymOf = new Map(months.map((m) => [m.id, m.yearMonth]))
    const weekStart = weekStartOf(todayString())
    const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
    const result = new Map<ID, HabitStat>()

    for (const n of ctx.nodes) {
      if (!n.habitPerWeek) continue
      const chain = new Set<ID>()
      for (let c: MindNode | undefined = n; c; c = c.carriedFrom ? ctx.tree.byId.get(c.carriedFrom) : undefined)
        chain.add(c.id)
      const checked = new Set<string>()
      const logs = new Map<string, HabitLog>()
      for (const d of days) {
        const id = d.habitIds!.find((x) => chain.has(x))
        if (!id) continue
        checked.add(d.date)
        const log = d.habitLogs?.[id]
        if (log) logs.set(d.date, log)
      }
      const counted = new Set([...checked].filter((d) => countsTowardGoal(n, logs.get(d))))
      const ym = ymOf.get(n.monthId) ?? ''
      const [y, m] = ym.split('-').map(Number)
      const daysInMonth = y ? new Date(y, m, 0).getDate() : 30
      result.set(n.id, {
        perWeek: n.habitPerWeek,
        week: weekDates.filter((d) => counted.has(d)).length,
        month: [...counted].filter((d) => d.startsWith(ym + '-')).length,
        monthTarget: Math.round((n.habitPerWeek * daysInMonth) / 7),
        checked,
        counted,
        logs,
        ids: [...chain],
      })
    }
    return result
  }, [ctx, months, days])
}
