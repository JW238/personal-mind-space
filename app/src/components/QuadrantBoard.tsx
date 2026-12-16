import { useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { type Quadrant, QUADRANT_NAME, quadrantOf, rootRoleId, type Tree } from '../data/derive'
import type { ID, MindNode, Role } from '../data/types'
import { setQuadrant } from '../ops/nodes'
import { TaskItem } from './TaskItem'

const QUADRANT_FLAGS: Record<Quadrant, { urgent: boolean; important: boolean }> = {
  1: { urgent: true, important: true },
  2: { urgent: false, important: true },
  3: { urgent: true, important: false },
  4: { urgent: false, important: false },
}

const QUADRANT_HINT: Record<Quadrant, string> = {
  1: '马上做',
  2: '长期目标在这里',
  3: '快速处理',
  4: '考虑放下',
}

/**
 * 四象限：只显示未完成的任务。完成的任务离开象限，变成下方的彩色方块。
 * 卡片可以拖到别的象限，等于同时修改"紧急"和"重要"。
 */
export function QuadrantBoard({ tree, nodes, roleMap }: { tree: Tree; nodes: MindNode[]; roleMap: Map<ID, Role> }) {
  const [dragOver, setDragOver] = useState<Quadrant | null>(null)
  const roleOf = (id: ID) => roleMap.get(rootRoleId(tree, id) ?? '')

  const open = nodes.filter((n) => n.isTask && n.status === 'open')
  const byQuadrant = (q: Quadrant) =>
    open
      .filter((n) => quadrantOf(n) === q)
      .sort((a, b) => (roleOf(a.id)?.order ?? 99) - (roleOf(b.id)?.order ?? 99) || a.order - b.order)

  return (
    <div>
      <div className="mb-1 grid grid-cols-[auto_1fr_1fr] gap-x-2 text-xs text-neutral-400">
        <span className="w-4" />
        <span className="text-center">紧急</span>
        <span className="text-center">不紧急</span>
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr] gap-2">
        {([1, 2, 3, 4] as Quadrant[]).map((q, i) => (
          <QuadrantCellWithLabel key={q} showLabel={i % 2 === 0} label={q <= 2 ? '重要' : '不重要'}>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(q)
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(null)
                const id = e.dataTransfer.getData('text/plain')
                if (id) setQuadrant(id, QUADRANT_FLAGS[q].urgent, QUADRANT_FLAGS[q].important)
              }}
              className={`min-h-40 rounded-xl border p-3 transition-colors ${
                dragOver === q
                  ? 'border-neutral-400 bg-neutral-100'
                  : q === 2
                    ? 'border-neutral-300 bg-neutral-50/60'
                    : 'border-neutral-200'
              }`}
            >
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xs font-medium text-neutral-700">
                  {q} · {QUADRANT_NAME[q]}
                </span>
                <span className="text-[11px] text-neutral-400">{QUADRANT_HINT[q]}</span>
              </div>
              <div className="space-y-0.5">
                {byQuadrant(q).map((n) => (
                  <div
                    key={n.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', n.id)}
                    className="cursor-grab rounded-md px-1.5 hover:bg-white active:cursor-grabbing"
                  >
                    <TaskItem node={n} role={roleOf(n.id)} showBadge={false} />
                  </div>
                ))}
                {byQuadrant(q).length === 0 && <p className="px-1.5 py-2 text-xs text-neutral-300">空</p>}
              </div>
            </div>
          </QuadrantCellWithLabel>
        ))}
      </div>
    </div>
  )
}

/** 左侧"重要 / 不重要"的竖排标签只在每行第一格显示 */
function QuadrantCellWithLabel({
  showLabel,
  label,
  children,
}: {
  showLabel: boolean
  label: string
  children: React.ReactNode
}) {
  return (
    <>
      {showLabel && (
        <span className="flex w-4 items-center justify-center text-xs text-neutral-400 [writing-mode:vertical-rl]">
          {label}
        </span>
      )}
      {children}
    </>
  )
}

/**
 * 本月已完成：每完成一件任务就多一个彩色方块，颜色 = 角色。
 * 既是成就感，也能一眼看出这个月的精力花在了哪个角色上。
 */
export function CompletedStrip({
  tree,
  nodes,
  roleMap,
  title = '本月已完成',
  className = 'mt-8',
}: {
  tree: Tree
  nodes: MindNode[]
  roleMap: Map<ID, Role>
  title?: string
  className?: string
}) {
  const done = nodes.filter((n) => n.isTask && n.status === 'done').sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
  const roleOf = (id: ID) => roleMap.get(rootRoleId(tree, id) ?? '')
  const counts = new Map<ID, number>()
  for (const n of done) {
    const r = roleOf(n.id)
    if (r) counts.set(r.id, (counts.get(r.id) ?? 0) + 1)
  }
  const roles = [...roleMap.values()].filter((r) => counts.has(r.id)).sort((a, b) => a.order - b.order)

  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline gap-3">
        <span className="text-sm font-medium">
          {title} {done.length} 件
        </span>
        <span className="flex flex-wrap gap-3 text-xs text-neutral-500">
          {roles.map((r) => (
            <span key={r.id} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: ROLE_COLORS[r.color].dot }} />
              {r.name} {counts.get(r.id)}
            </span>
          ))}
        </span>
      </div>
      {done.length === 0 ? (
        <p className="text-xs text-neutral-400">完成第一件任务后，这里会出现一个彩色方块。</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {done.map((n) => (
            <span
              key={n.id}
              title={n.title}
              className="h-4 w-4 rounded-[3px] transition-transform hover:scale-125"
              style={{ backgroundColor: ROLE_COLORS[roleOf(n.id)?.color ?? 'slate'].dot }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
