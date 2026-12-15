import { db } from '../data/db'
import type { ID } from '../data/types'
import { OpError, touch } from './base'
import { addRoleBranch, createMonth } from './months'
import { makeNode } from './nodes'

/**
 * 收集箱：随手记下的事情，还没决定属于哪个角色。
 * 它们也存在节点表里，但 monthId 是一个特殊值 INBOX，所以不会出现在任何月份的大纲里。
 */
export const INBOX = 'inbox'

export async function capture(title: string): Promise<ID> {
  const trimmed = title.trim()
  if (!trimmed) throw new OpError('内容不能为空')
  const node = makeNode({
    monthId: INBOX,
    parentId: null,
    order: Date.now(),
    title: trimmed,
    inInbox: true,
    isTask: true,
  })
  await db.nodes.add(node)
  return node.id
}

/** 把收集箱里的一条放进某个月份的某个角色分支下（作为最后一个子节点） */
export async function fileInboxItem(id: ID, yearMonth: string, roleId: ID) {
  const monthId = await createMonth(yearMonth) // 月份不存在时会自动创建
  await addRoleBranch(monthId, roleId) // 角色分支不存在时会补上
  await db.transaction('rw', db.nodes, async () => {
    const nodes = (await db.nodes.where('monthId').equals(monthId).toArray()).filter((n) => !n.deletedAt)
    const branch = nodes.find((n) => n.parentId === null && n.roleId === roleId)
    if (!branch) throw new OpError('找不到角色分支')
    const kids = nodes.filter((n) => n.parentId === branch.id)
    const order = kids.length ? Math.max(...kids.map((k) => k.order)) + 1 : 0
    await db.nodes.update(id, touch({ monthId, parentId: branch.id, order, inInbox: false }))
  })
}

export async function deleteInboxItem(id: ID) {
  await db.nodes.update(id, touch({ deletedAt: Date.now() }))
}
