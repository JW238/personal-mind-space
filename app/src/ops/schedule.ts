import { addDays, diffDays } from '../data/dates'
import { db } from '../data/db'
import type { ID } from '../data/types'
import { OpError, touch } from './base'
import { createMonth, addRoleBranch } from './months'
import { makeNode } from './nodes'

/**
 * 时间线上的排期。
 * 一个任务在时间线上是一段线：从 start 到 due（没有 due 就只占 start 这一天）。
 */

async function getTask(id: ID) {
  const n = await db.nodes.get(id)
  if (!n || n.deletedAt) throw new OpError('任务不存在')
  if (!n.isTask) throw new OpError('只有任务能排进时间线')
  return n
}

/** 把任务放到某一天（拖进时间线，或在时间线上整段平移）。已排过的保持原来的长度 */
export async function scheduleTask(id: ID, start: string) {
  const n = await getTask(id)
  const length = n.start && n.due ? Math.max(0, diffDays(n.start, n.due)) : 0
  await db.nodes.update(id, touch({ start, due: addDays(start, length) }))
}

/** 拖动线段的右端：改结束日期（不早于开始） */
export async function setTaskEnd(id: ID, end: string) {
  const n = await getTask(id)
  if (!n.start) throw new OpError('先把任务排进时间线')
  await db.nodes.update(id, touch({ due: end < n.start ? n.start : end }))
}

/** 拖回"还没排的事" */
export async function unscheduleTask(id: ID) {
  await getTask(id)
  await db.nodes.update(id, touch({ start: undefined, due: undefined }))
}

/** 在时间线左栏直接给某个角色加一个任务（挂在这个月该角色的分支下） */
export async function addTaskToRole(yearMonth: string, roleId: ID, title: string): Promise<ID> {
  const monthId = await createMonth(yearMonth)
  await addRoleBranch(monthId, roleId)
  return db.transaction('rw', db.nodes, async () => {
    const all = (await db.nodes.where('monthId').equals(monthId).toArray()).filter((n) => !n.deletedAt)
    const branch = all.find((n) => n.parentId === null && n.roleId === roleId)!
    const kids = all.filter((n) => n.parentId === branch.id)
    const node = makeNode({
      monthId,
      parentId: branch.id,
      order: kids.length ? Math.max(...kids.map((k) => k.order)) + 1 : 0,
      title: title.trim(),
      isTask: true,
    })
    await db.nodes.add(node)
    return node.id
  })
}
