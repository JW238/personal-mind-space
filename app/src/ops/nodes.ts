import { db } from '../data/db'
import { isRoleBranch } from '../data/derive'
import type { HabitKind, ID, MindNode } from '../data/types'
import { newRecord, OpError, touch } from './base'

/**
 * 节点相关的所有修改。大纲上的每个键盘操作，最终都调用这里的某个函数。
 */

// ---------- 内部工具 ----------

/** 新节点的默认值 */
export function makeNode(fields: Pick<MindNode, 'monthId' | 'parentId' | 'order'> & Partial<MindNode>): MindNode {
  return {
    ...newRecord(),
    title: '',
    isTask: false,
    urgent: false,
    important: false,
    status: 'open',
    ...fields,
  }
}

async function getNode(id: ID): Promise<MindNode> {
  const n = await db.nodes.get(id)
  if (!n || n.deletedAt) throw new OpError('节点不存在')
  return n
}

/** 同一个父节点下的兄弟节点（含自己），按顺序排列 */
async function siblingsOf(monthId: ID, parentId: ID | null): Promise<MindNode[]> {
  // IndexedDB 的索引不能直接查 null，所以按 monthId 取出后再筛选
  const all = await db.nodes.where('monthId').equals(monthId).toArray()
  return all.filter((n) => n.parentId === parentId && !n.deletedAt).sort((a, b) => a.order - b.order)
}

/**
 * 计算插在 a 和 b 之间的 order 值。
 * 用小数取中间值，插入新节点时不需要修改其他节点的 order。
 */
function between(a?: number, b?: number): number {
  if (a === undefined && b === undefined) return 0
  if (a === undefined) return b! - 1
  if (b === undefined) return a + 1
  return (a + b) / 2
}

function guardRoleBranch(n: MindNode) {
  if (isRoleBranch(n)) throw new OpError('角色分支不能这样操作')
}

// ---------- 创建 ----------

/** 在某个节点下方新建一个同级节点。新节点沿用它"是想法还是任务"，连续列任务时更方便 */
export async function createSiblingAfter(id: ID): Promise<ID> {
  return db.transaction('rw', db.nodes, async () => {
    const n = await getNode(id)
    if (isRoleBranch(n)) return createChildInTx(n, 'start')
    const sibs = await siblingsOf(n.monthId, n.parentId)
    const i = sibs.findIndex((s) => s.id === id)
    const node = makeNode({
      monthId: n.monthId,
      parentId: n.parentId,
      order: between(n.order, sibs[i + 1]?.order),
      isTask: n.isTask,
    })
    await db.nodes.add(node)
    return node.id
  })
}

export async function createChild(parentId: ID, position: 'start' | 'end' = 'end'): Promise<ID> {
  return db.transaction('rw', db.nodes, async () => createChildInTx(await getNode(parentId), position))
}

async function createChildInTx(parent: MindNode, position: 'start' | 'end'): Promise<ID> {
  const kids = await siblingsOf(parent.monthId, parent.id)
  const order = position === 'start' ? between(undefined, kids[0]?.order) : between(kids.at(-1)?.order, undefined)
  const node = makeNode({ monthId: parent.monthId, parentId: parent.id, order })
  await db.nodes.add(node)
  return node.id
}

// ---------- 编辑内容 ----------

export async function setTitle(id: ID, title: string) {
  await db.nodes.update(id, touch({ title }))
}

export async function setDue(id: ID, due: string | undefined) {
  await db.nodes.update(id, touch({ due }))
}

// ---------- 结构：缩进、反缩进、上下移动 ----------

/** 缩进：变成上一个兄弟节点的最后一个子节点。返回新的父节点 id（没变化则返回 null） */
export async function indent(id: ID): Promise<ID | null> {
  return db.transaction('rw', db.nodes, async () => {
    const n = await getNode(id)
    guardRoleBranch(n)
    const sibs = await siblingsOf(n.monthId, n.parentId)
    const prev = sibs[sibs.findIndex((s) => s.id === id) - 1]
    if (!prev) return null
    const kids = await siblingsOf(n.monthId, prev.id)
    await db.nodes.update(id, touch({ parentId: prev.id, order: between(kids.at(-1)?.order, undefined) }))
    return prev.id
  })
}

/** 反缩进：变成父节点的下一个兄弟节点。不能变成一级分支（一级分支只能是角色） */
export async function outdent(id: ID): Promise<boolean> {
  return db.transaction('rw', db.nodes, async () => {
    const n = await getNode(id)
    guardRoleBranch(n)
    if (n.parentId === null) return false
    const parent = await getNode(n.parentId)
    if (parent.parentId === null) return false // 父节点是角色分支，不能再往外
    const sibs = await siblingsOf(parent.monthId, parent.parentId)
    const next = sibs[sibs.findIndex((s) => s.id === parent.id) + 1]
    await db.nodes.update(id, touch({ parentId: parent.parentId, order: between(parent.order, next?.order) }))
    return true
  })
}

/** 在兄弟节点之间上移（-1）或下移（+1） */
export async function moveAmongSiblings(id: ID, direction: -1 | 1) {
  await db.transaction('rw', db.nodes, async () => {
    const n = await getNode(id)
    guardRoleBranch(n)
    const sibs = await siblingsOf(n.monthId, n.parentId)
    const i = sibs.findIndex((s) => s.id === id)
    const other = sibs[i + direction]
    if (!other) return
    await db.nodes.update(n.id, touch({ order: other.order }))
    await db.nodes.update(other.id, touch({ order: n.order }))
  })
}

// ---------- 属性：想法/任务、紧急、重要、完成 ----------

export async function toggleTask(id: ID) {
  const n = await getNode(id)
  guardRoleBranch(n)
  await db.nodes.update(id, touch({ isTask: !n.isTask, habitPerWeek: undefined }))
}

/** 按 U：切换紧急。如果它还是想法，会自动变成任务 */
export async function toggleUrgent(id: ID) {
  const n = await getNode(id)
  guardRoleBranch(n)
  await db.nodes.update(id, touch({ urgent: !n.urgent, isTask: true, habitPerWeek: undefined }))
}

/** 按 I：切换重要。如果它还是想法，会自动变成任务 */
export async function toggleImportant(id: ID) {
  const n = await getNode(id)
  guardRoleBranch(n)
  await db.nodes.update(id, touch({ important: !n.important, isTask: true, habitPerWeek: undefined }))
}

/** 按空格：切换完成。只有任务能完成，想法不能 */
export async function toggleDone(id: ID) {
  const n = await getNode(id)
  if (!n.isTask) throw new OpError('想法不能标记完成，先按 T 把它变成任务')
  const done = n.status !== 'done'
  await db.nodes.update(id, touch({ status: done ? 'done' : 'open', doneAt: done ? Date.now() : undefined }))
}

// ---------- 删除 ----------

/** 删除节点及其所有子节点（软删除） */
export async function deleteNode(id: ID) {
  await db.transaction('rw', db.nodes, async () => {
    const n = await getNode(id)
    guardRoleBranch(n)
    const all = (await db.nodes.where('monthId').equals(n.monthId).toArray()).filter((x) => !x.deletedAt)
    const toDelete = [id]
    for (let i = 0; i < toDelete.length; i++) {
      for (const c of all) if (c.parentId === toDelete[i]) toDelete.push(c.id)
    }
    const now = Date.now()
    await db.nodes.bulkUpdate(toDelete.map((key) => ({ key, changes: { deletedAt: now, updatedAt: now } })))
  })
}

/** 在四象限里拖动卡片：直接设置紧急和重要 */
export async function setQuadrant(id: ID, urgent: boolean, important: boolean) {
  const n = await getNode(id)
  guardRoleBranch(n)
  await db.nodes.update(id, touch({ urgent, important, isTask: true, habitPerWeek: undefined }))
}

// ---------- 习惯 ----------

export const DEFAULT_HABIT_PER_WEEK = 3

/** 设为习惯 / 取消习惯（按 H）。习惯不是任务：不进四象限，用"每周几次"衡量 */
export async function toggleHabit(id: ID) {
  const n = await getNode(id)
  guardRoleBranch(n)
  if (n.habitPerWeek) await db.nodes.update(id, touch({ habitPerWeek: undefined }))
  else
    await db.nodes.update(
      id,
      touch({
        habitPerWeek: DEFAULT_HABIT_PER_WEEK,
        isTask: false,
        start: undefined,
        urgent: false,
        important: false,
        due: undefined,
        status: 'open',
      }),
    )
}

/** 调整每周目标次数（1–7） */
export async function setHabitPerWeek(id: ID, perWeek: number) {
  const n = await getNode(id)
  if (!n.habitPerWeek) throw new OpError('这一行还不是习惯')
  await db.nodes.update(id, touch({ habitPerWeek: Math.min(7, Math.max(1, perWeek)) }))
}

/** 设置习惯打卡时的选项（比如健身部位）；空数组 = 不要选项 */
export async function setHabitOptions(id: ID, options: string[]) {
  const n = await getNode(id)
  if (!n.habitPerWeek) throw new OpError('这一行还不是习惯')
  const clean = [...new Set(options.map((o) => o.trim()).filter(Boolean))].slice(0, 12)
  await db.nodes.update(id, touch({ habitOptions: clean }))
}

/** 设置习惯的打卡方式（选项 / 餐食 / 投递） */
export async function setHabitKind(id: ID, kind: HabitKind) {
  const n = await getNode(id)
  if (!n.habitPerWeek) throw new OpError('这一行还不是习惯')
  await db.nodes.update(id, touch({ habitKind: kind }))
}
