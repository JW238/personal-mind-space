import { ROLE_COLORS } from '../data/colors'
import { monthDates, todayString } from '../data/dates'
import { roleIcon } from '../data/habits'
import type { HabitStat } from '../data/useHabitStats'
import type { ID, MindNode } from '../data/types'
import type { TaskContext } from '../data/useTaskContext'

/**
 * 大纲顶部：这个月每个角色完成了多少（堆叠条形图）。
 * 所有角色共用一个刻度，可以互相比较；每一段是一件事（任务完成 1 次 = 1，习惯打一次卡 = 1）。
 */
export function RoleStats({ ctx, ym, habitStats }: { ctx: TaskContext; ym: string; habitStats: Map<ID, HabitStat> }) {
  const dates = monthDates(ym)
  const inRange = (d: string) => d >= dates[0] && d <= dates[dates.length - 1]
  const doneDate = (t: MindNode) => (t.doneAt ? todayString(new Date(t.doneAt)) : '')
  const roles = [...ctx.roleMap.values()].filter((r) => !r.deletedAt && !r.archived).sort((a, b) => a.order - b.order)
  const rows = roles.map((role) => {
    const mine = (n: MindNode) => ctx.roleOf(n.id)?.id === role.id
    const parts = [
      ...ctx.nodes
        .filter((h) => h.habitPerWeek && mine(h) && h.status === 'open')
        .map((h) => ({
          id: h.id,
          label: h.title || '习惯',
          count: [...(habitStats.get(h.id)?.checked ?? [])].filter(inRange).length,
        })),
      ...ctx.nodes
        .filter((t) => t.isTask && t.status === 'done' && mine(t) && inRange(doneDate(t)))
        .map((t) => ({ id: t.id, label: t.title || '任务', count: 1 })),
    ].filter((p) => p.count > 0)
    return { role, parts, total: parts.reduce((s, p) => s + p.count, 0) }
  })
  const max = Math.max(1, ...rows.map((r) => r.total))

  return (
    <div className="mb-5 rounded-xl border border-neutral-200 p-4">
      <div className="mb-2 text-sm font-medium">这个月完成了什么</div>
      <div className="space-y-2">
        {rows.map(({ role, parts, total }) => (
          <div key={role.id} className="grid grid-cols-[110px_1fr] items-center gap-3">
            <span className="truncate text-xs text-neutral-600">
              {roleIcon(role)} {role.name}
            </span>
            <StackedBar parts={parts} total={total} max={max} color={ROLE_COLORS[role.color].dot} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** 堆叠条形图：长度 = 完成次数（各角色共用同一个刻度，可以互相比较），每段 = 一件事 */
function StackedBar({
  parts,
  total,
  max,
  color,
}: {
  parts: Array<{ id: string; label: string; count: number }>
  total: number
  max: number
  color: string
}) {
  const shades = [1, 0.6, 0.38, 0.8, 0.5, 0.28]
  const tip = parts.map((p) => `${p.label} ${p.count}`).join('，')
  return (
    <div title={tip || '还没有完成的事'}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-neutral-100">
        <div className="flex h-full" style={{ width: `${(total / max) * 100}%` }}>
          {parts.map((p, i) => (
            <div
              key={p.id}
              className="h-full border-r border-white last:border-r-0"
              style={{ flex: p.count, backgroundColor: color, opacity: shades[i % shades.length] }}
            />
          ))}
        </div>
      </div>
      <div className="mt-0.5 truncate text-[11px] text-neutral-500">
        {total === 0 ? '还没有' : `完成 ${total}`}
        {parts.length > 0 && (
          <span className="text-neutral-400">
            {' '}
            ·{' '}
            {parts
              .slice(0, 2)
              .map((p) => `${p.label} ${p.count}`)
              .join('，')}
          </span>
        )}
      </div>
    </div>
  )
}
