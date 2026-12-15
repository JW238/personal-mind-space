import { useLiveQuery } from 'dexie-react-hooks'
import { db, SETTINGS_ID } from './db'

/**
 * "读"数据的 Hook。
 * useLiveQuery 会自动订阅数据库：数据一变，用到它的组件就重新渲染。
 * 这就是"所有视图只是查询"在代码里的样子：组件不需要手动刷新。
 *
 * 注意：加载中时返回 undefined。
 */

/** 当前可用的角色（未删除、未归档），按顺序排列 */
export function useActiveRoles() {
  return useLiveQuery(async () => {
    const roles = await db.roles.orderBy('order').toArray()
    return roles.filter((r) => !r.deletedAt && !r.archived)
  })
}

export function useSettings() {
  return useLiveQuery(() => db.settings.get(SETTINGS_ID))
}

/** 所有角色（含已删除），用于查找旧节点的角色颜色 */
export function useRoleMap() {
  return useLiveQuery(async () => new Map((await db.roles.toArray()).map((r) => [r.id, r])))
}

/** 某个月份的记录。加载中返回 undefined，不存在返回 null */
export function useMonth(yearMonth: string) {
  return useLiveQuery(async () => (await db.months.where('yearMonth').equals(yearMonth).first()) ?? null, [yearMonth])
}

/** 某个月份的所有节点（未删除） */
export function useMonthNodes(monthId: string) {
  return useLiveQuery(
    async () => (await db.nodes.where('monthId').equals(monthId).toArray()).filter((n) => !n.deletedAt),
    [monthId],
  )
}

/** 某一天的记录。加载中返回 undefined，不存在返回 null */
export function useDay(date: string) {
  return useLiveQuery(async () => (await db.days.where('date').equals(date).first()) ?? null, [date])
}

/** 一段日期内的每日记录（含首尾），用于日历 */
export function useDaysBetween(start: string, end: string) {
  return useLiveQuery(() => db.days.where('date').between(start, end, true, true).toArray(), [start, end])
}

/** 某一周的周计划。加载中返回 undefined，不存在返回 null */
export function useWeekPlan(weekStart: string) {
  return useLiveQuery(
    async () => (await db.weekPlans.where('weekStart').equals(weekStart).first()) ?? null,
    [weekStart],
  )
}

export function useAllWeekPlans() {
  return useLiveQuery(() => db.weekPlans.orderBy('weekStart').toArray())
}

export function useAllMonths() {
  return useLiveQuery(() => db.months.orderBy('yearMonth').toArray())
}

/** 收集箱里的条目，最新的在前 */
export function useInboxItems() {
  return useLiveQuery(async () =>
    (await db.nodes.where('monthId').equals('inbox').toArray())
      .filter((n) => !n.deletedAt && n.inInbox)
      .sort((a, b) => b.createdAt - a.createdAt),
  )
}
