import { db } from '../data/db'
import type { ID, MindNode } from '../data/types'
import { OpError, touch } from './base'
import { createMonth } from './months'
import { makeNode } from './nodes'

export type ReviewAction = 'carry' | 'downgrade' | 'drop'

/**
 * 完成月末回顾：
 * - 带到下月 / 降级：在新月份复制一份（carriedFrom 指回旧节点），旧节点标记为 migrated
 * - 放下：旧节点标记为 dropped
 * 复制时保留原来的层级：比如"论文 > 写第三章"，新月份里也会有"论文"这个父节点。
 * 旧月份的图原样保留，作为存档。
 */
export async function finishReview(sourceMonthId: ID, targetYearMonth: string, decisions: Map<ID, ReviewAction>) {
  return db.transaction('rw', db.months, db.nodes, db.roles, async () => {
    const targetMonthId = await createMonth(targetYearMonth)
    if (targetMonthId === sourceMonthId) throw new OpError('不能迁移到同一个月')

    const source = new Map((await db.nodes.where('monthId').equals(sourceMonthId).toArray()).map((n) => [n.id, n]))
    const target = (await db.nodes.where('monthId').equals(targetMonthId).toArray()).filter((n) => !n.deletedAt)
    const copies = new Map<ID, ID>() // 旧节点 id → 新节点 id
    const nextOrder = new Map<ID, number>() // 每个新父节点下的下一个 order

    const orderUnder = (parentId: ID) => {
      if (!nextOrder.has(parentId)) {
        const kids = target.filter((n) => n.parentId === parentId)
        nextOrder.set(parentId, kids.length ? Math.max(...kids.map((k) => k.order)) + 1 : 0)
      }
      const o = nextOrder.get(parentId)!
      nextOrder.set(parentId, o + 1)
      return o
    }

    const depth = (n: MindNode) => {
      let d = 0
      for (let p = n; p.parentId; p = source.get(p.parentId)!) d++
      return d
    }

    /** 找到（或建立）旧节点在新月份里对应的父节点 */
    async function ensureCopy(oldId: ID): Promise<ID> {
      const mapped = copies.get(oldId)
      if (mapped) return mapped
      const old = source.get(oldId)
      if (!old) throw new OpError('节点不存在')

      if (old.parentId === null && old.roleId) {
        // 角色分支：用新月份里同一个角色的分支，没有就新建
        let branch = target.find((n) => n.parentId === null && n.roleId === old.roleId)
        if (!branch) {
          branch = makeNode({ monthId: targetMonthId, parentId: null, order: old.order, roleId: old.roleId })
          await db.nodes.add(branch)
          target.push(branch)
        }
        copies.set(oldId, branch.id)
        return branch.id
      }

      // 中间的结构节点（比如"论文"）：作为想法复制过去，保持层级
      const parentId = await ensureCopy(old.parentId!)
      const node = makeNode({
        monthId: targetMonthId,
        parentId,
        order: orderUnder(parentId),
        title: old.title,
        note: old.note,
      })
      await db.nodes.add(node)
      copies.set(oldId, node.id)
      return node.id
    }

    // 先处理层级浅的：父任务先复制，子任务才能挂到它下面
    const items = [...decisions.entries()]
      .map(([id, action]) => ({ node: source.get(id), action }))
      .filter((x): x is { node: MindNode; action: ReviewAction } => !!x.node)
      .sort((a, b) => depth(a.node) - depth(b.node))

    for (const { node, action } of items) {
      if (action === 'drop') {
        await db.nodes.update(node.id, touch({ status: 'dropped' }))
        continue
      }
      let { urgent, important } = node
      if (action === 'downgrade' && !node.habitPerWeek) {
        // 降级：紧急的先去掉"紧急"（① → ②），不紧急的去掉"重要"（② → ④）
        if (urgent) urgent = false
        else important = false
      }
      const parentId = await ensureCopy(node.parentId!)
      const copy = makeNode({
        monthId: targetMonthId,
        parentId,
        order: orderUnder(parentId),
        title: node.title,
        note: node.note,
        isTask: !node.habitPerWeek,
        habitPerWeek: node.habitPerWeek,
        habitKind: node.habitKind,
        habitOptions: node.habitOptions,
        urgent,
        important,
        due: node.due,
        carriedFrom: node.id,
      })
      await db.nodes.add(copy)
      copies.set(node.id, copy.id)
      await db.nodes.update(node.id, touch({ status: 'migrated' }))
    }
    return targetMonthId
  })
}
