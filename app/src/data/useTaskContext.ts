import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { db } from './db'
import { buildTree, quadrantOf, rootRoleId, type Tree } from './derive'
import { useRoleMap } from './queries'
import type { ID, MindNode, Role } from './types'

export interface TaskContext {
  tree: Tree
  nodes: MindNode[]
  roleMap: Map<ID, Role>
  /** 节点继承的角色（向上找到一级分支） */
  roleOf: (id: ID) => Role | undefined
  /**
   * 找到某个节点"现在"的版本：如果它在月末被迁移过，就沿着 carriedFrom 找到新月份里的那个节点。
   * 周计划、今日聚焦里保存的 ID 可能是旧的，用它来解析。
   */
  resolve: (id: ID) => MindNode | undefined
}

/**
 * 跨月份的"全局视图"：今天、本周、日记页面都需要查任意节点的角色和状态。
 * 个人使用的数据量（几千个节点）一次性读出来完全没问题。
 */
export function useTaskContext(): TaskContext | undefined {
  const nodes = useLiveQuery(() => db.nodes.filter((n) => !n.deletedAt).toArray())
  const roleMap = useRoleMap()

  return useMemo(() => {
    if (!nodes || !roleMap) return undefined
    const roleOrder = new Map([...roleMap.values()].map((r) => [r.id, r.order]))
    const tree = buildTree(nodes, roleOrder)
    const successor = new Map<ID, ID>()
    for (const n of nodes) if (n.carriedFrom) successor.set(n.carriedFrom, n.id)

    return {
      tree,
      nodes,
      roleMap,
      roleOf: (id) => roleMap.get(rootRoleId(tree, id) ?? ''),
      resolve: (id) => {
        let n = tree.byId.get(id)
        for (let guard = 0; n && n.status === 'migrated' && guard < 60; guard++) {
          const next = successor.get(n.id)
          if (!next) break
          n = tree.byId.get(next)
        }
        return n
      },
    }
  }, [nodes, roleMap])
}

/** 某个月里可以被日记 @ 到的任务（未完成在前） */
export function mentionItemsFor(ctx: TaskContext, monthId: ID | undefined) {
  if (!monthId) return []
  return ctx.nodes
    .filter((n) => n.monthId === monthId && n.isTask && !n.inInbox && (n.status === 'open' || n.status === 'done'))
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done'))
    .map((n) => ({
      id: n.id,
      label: n.title || '未命名任务',
      color: ctx.roleOf(n.id)?.color ?? 'slate',
      done: n.status === 'done',
    }))
}

/** 按"象限 → 角色顺序"排序，最该先做的排在前面 */
export function byPriority(ctx: TaskContext) {
  return (a: MindNode, b: MindNode) =>
    quadrantOf(a) - quadrantOf(b) ||
    (ctx.roleOf(a.id)?.order ?? 99) - (ctx.roleOf(b.id)?.order ?? 99) ||
    a.order - b.order
}
