import type { ID, MindNode } from './types'

/**
 * 派生计算：从节点表"算出来"的东西，都不存进数据库。
 * 这些都是纯函数（输入相同，输出就相同，不读写数据库），容易理解，也容易测试。
 */

// ---------- 象限 ----------

export type Quadrant = 1 | 2 | 3 | 4

/** ① 重要且紧急 ② 重要不紧急 ③ 紧急不重要 ④ 都不 */
export function quadrantOf(n: Pick<MindNode, 'urgent' | 'important'>): Quadrant {
  if (n.important) return n.urgent ? 1 : 2
  return n.urgent ? 3 : 4
}

export const QUADRANT_MARK: Record<Quadrant, string> = { 1: '①', 2: '②', 3: '③', 4: '④' }
export const QUADRANT_NAME: Record<Quadrant, string> = {
  1: '重要 · 紧急',
  2: '重要 · 不紧急',
  3: '紧急 · 不重要',
  4: '不紧急 · 不重要',
}

/** 是否计入进度：已迁移、已放下的任务不算 */
export function isCountedTask(n: MindNode): boolean {
  return n.isTask && (n.status === 'open' || n.status === 'done')
}

/** 一级分支 = 角色分支，不能编辑标题、不能缩进、不能删除 */
export function isRoleBranch(n: MindNode): boolean {
  return n.parentId === null && !!n.roleId
}

// ---------- 树 ----------

export interface Tree {
  byId: Map<ID, MindNode>
  /** parentId → 按顺序排好的子节点；key 为 null 表示一级分支 */
  children: Map<ID | null, MindNode[]>
}

/**
 * 把扁平的节点列表组装成树。
 * 一级分支按角色的顺序排列（在设置里调整角色顺序，这里会跟着变）。
 */
export function buildTree(nodes: MindNode[], roleOrder: Map<ID, number>): Tree {
  const byId = new Map<ID, MindNode>()
  const children = new Map<ID | null, MindNode[]>()
  for (const n of nodes) {
    byId.set(n.id, n)
    const list = children.get(n.parentId) ?? []
    list.push(n)
    children.set(n.parentId, list)
  }
  for (const [parentId, list] of children) {
    if (parentId === null) {
      const rank = (n: MindNode) => (n.roleId ? (roleOrder.get(n.roleId) ?? 999) : 1000)
      list.sort((a, b) => rank(a) - rank(b) || a.order - b.order)
    } else {
      list.sort((a, b) => a.order - b.order)
    }
  }
  return { byId, children }
}

/** 向上找到一级分支，得到这个节点继承的角色 */
export function rootRoleId(tree: Tree, id: ID): ID | undefined {
  let n = tree.byId.get(id)
  while (n && n.parentId !== null) n = tree.byId.get(n.parentId)
  return n?.roleId
}

export interface Progress {
  done: number
  total: number
}

/** 每个节点"下面"的任务完成情况（不含自己），用于显示 2/3 这样的进度 */
export function computeProgress(tree: Tree): Map<ID, Progress> {
  const result = new Map<ID, Progress>()
  function visit(n: MindNode): Progress {
    const p = { done: 0, total: 0 }
    for (const c of tree.children.get(n.id) ?? []) {
      if (isCountedTask(c)) {
        p.total++
        if (c.status === 'done') p.done++
      }
      const sub = visit(c)
      p.done += sub.done
      p.total += sub.total
    }
    result.set(n.id, p)
    return p
  }
  for (const top of tree.children.get(null) ?? []) visit(top)
  return result
}

// ---------- 大纲的可见行 ----------

export interface Row {
  node: MindNode
  depth: number
  hasChildren: boolean
}

/**
 * 把树"压平"成大纲上从上到下显示的行。
 * 折叠的节点不展开；开启"隐藏已完成"时，已完成的节点连同其子节点一起隐藏。
 */
export function visibleRows(tree: Tree, collapsed: Set<ID>, hideDone: boolean): Row[] {
  const rows: Row[] = []
  function walk(parentId: ID | null, depth: number) {
    for (const n of tree.children.get(parentId) ?? []) {
      if (hideDone && n.status === 'done') continue
      const kids = tree.children.get(n.id) ?? []
      rows.push({ node: n, depth, hasChildren: kids.length > 0 })
      if (!collapsed.has(n.id)) walk(n.id, depth + 1)
    }
  }
  walk(null, 0)
  return rows
}
