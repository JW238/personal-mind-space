import { db } from '../data/db'
import type { ID, Month } from '../data/types'
import { formatYearMonth } from '../data/dates'
import { newRecord } from './base'
import { makeNode } from './nodes'

/**
 * 创建某个月的计划，同时为每个角色建立一级分支。
 * 已经存在时直接返回，不会重复创建。
 * （月末迁移在 M6 实现，届时这里会把上月未完成的任务带过来）
 */
export async function createMonth(yearMonth: string): Promise<ID> {
  return db.transaction('rw', db.months, db.nodes, db.roles, async () => {
    const existing = await db.months.where('yearMonth').equals(yearMonth).first()
    if (existing) return existing.id

    const month: Month = { ...newRecord(), yearMonth, title: formatYearMonth(yearMonth) }
    await db.months.add(month)

    const roles = (await db.roles.orderBy('order').toArray()).filter((r) => !r.deletedAt && !r.archived)
    await db.nodes.bulkAdd(
      roles.map((r) => makeNode({ monthId: month.id, parentId: null, order: r.order, roleId: r.id })),
    )
    return month.id
  })
}

/** 月份创建后新增的角色，补一个一级分支 */
export async function addRoleBranch(monthId: ID, roleId: ID) {
  await db.transaction('rw', db.nodes, db.roles, async () => {
    const all = await db.nodes.where('monthId').equals(monthId).toArray()
    if (all.some((n) => n.parentId === null && n.roleId === roleId && !n.deletedAt)) return
    const role = await db.roles.get(roleId)
    await db.nodes.add(makeNode({ monthId, parentId: null, order: role?.order ?? 0, roleId }))
  })
}
