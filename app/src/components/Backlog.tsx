import { useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { formatShortDate } from '../data/dates'
import { quadrantOf } from '../data/derive'
import { roleIcon } from '../data/habits'
import type { ID } from '../data/types'
import { byPriority, type TaskContext } from '../data/useTaskContext'
import { addTaskToRole, unscheduleTask } from '../ops/schedule'
import { QuadrantBadge } from './QuadrantBadge'
import { DRAG_TYPE, type DragPayload, readDrag } from './drag'

/**
 * 时间线左边的"还没排的事"：这个月写下、但还没定哪天做的任务。
 * 周日做周计划时，从这里拖到某一天；时间线上的任务拖回这里就取消排期。
 * 角色只显示成行首的小图标；顶部可以直接加一个任务（先点图标选角色）。
 */
export function Backlog({
  ctx,
  monthIds,
  yearMonth,
  roleFilter,
}: {
  ctx: TaskContext
  monthIds: Set<ID>
  yearMonth: string
  roleFilter: ID | null
}) {
  const [over, setOver] = useState(false)
  const [draft, setDraft] = useState('')
  const roles = [...ctx.roleMap.values()].filter((r) => !r.deletedAt && !r.archived).sort((a, b) => a.order - b.order)
  const [pickedRole, setPickedRole] = useState<ID | null>(null)
  const addRole = roleFilter ?? pickedRole ?? roles[0]?.id

  const roleOrder = (id: ID) => ctx.roleOf(id)?.order ?? 99
  const prio = byPriority(ctx)
  const items = ctx.nodes
    .filter(
      (t) =>
        t.isTask &&
        !t.start &&
        !t.inInbox &&
        t.status === 'open' &&
        monthIds.has(t.monthId) &&
        (!roleFilter || ctx.roleOf(t.id)?.id === roleFilter),
    )
    .sort((a, b) => roleOrder(a.id) - roleOrder(b.id) || prio(a, b))

  async function submit() {
    if (draft.trim() && addRole) await addTaskToRole(yearMonth, addRole, draft)
    setDraft('')
  }

  return (
    <aside
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DRAG_TYPE)) {
          e.preventDefault()
          setOver(true)
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const p = readDrag(e)
        if (p) unscheduleTask(p.id)
      }}
      className={`flex w-60 shrink-0 flex-col overflow-y-auto border-r border-neutral-200 px-3 py-3 ${over ? 'bg-sky-50' : 'bg-neutral-50'}`}
    >
      <div className="mb-1 text-sm font-medium">还没排的事</div>
      <p className="mb-3 text-[11px] leading-snug text-neutral-400">拖到右边某一天就排上了；拖回这里取消。</p>

      {/* 快速添加：先选角色图标，再写 */}
      <div className="mb-3 rounded-md border border-neutral-200 bg-white p-1.5">
        <div className="mb-1 flex gap-0.5">
          {roles.map((r) => (
            <button
              key={r.id}
              onClick={() => setPickedRole(r.id)}
              disabled={!!roleFilter && roleFilter !== r.id}
              title={r.name}
              aria-pressed={addRole === r.id}
              className={`h-6 w-6 rounded text-[13px] disabled:opacity-25 ${addRole === r.id ? 'bg-neutral-100' : 'opacity-50 hover:opacity-100'}`}
              style={addRole === r.id ? { boxShadow: `inset 0 0 0 1.5px ${ROLE_COLORS[r.color].dot}` } : undefined}
            >
              {roleIcon(r)}
            </button>
          ))}
        </div>
        <input
          value={draft}
          placeholder={`+ 新任务（${ctx.roleMap.get(addRole ?? '')?.name ?? ''}），回车添加`}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'Enter') submit()
            if (e.key === 'Escape') setDraft('')
          }}
          className="w-full rounded px-1 py-0.5 text-[12px] outline-none placeholder:text-neutral-400"
        />
      </div>

      <div className="space-y-1">
        {items.map((t) => {
          const role = ctx.roleOf(t.id)
          const color = ROLE_COLORS[role?.color ?? 'slate']
          return (
            <div
              key={t.id}
              draggable
              onDragStart={(e) => {
                const payload: DragPayload = { id: t.id, grabOffset: 0 }
                e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload))
                e.dataTransfer.effectAllowed = 'move'
              }}
              title={`${role?.name ?? ''} · 拖到右边某一天`}
              className="flex cursor-grab items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-[12px] active:cursor-grabbing"
              style={{ borderColor: color.soft, borderLeft: `3px solid ${color.dot}` }}
            >
              <span className="shrink-0 text-[12px]">{role ? roleIcon(role) : ''}</span>
              <span className="min-w-0 flex-1 truncate">{t.title || '未命名任务'}</span>
              {t.due && <span className="shrink-0 text-[10px] text-neutral-400">截止 {formatShortDate(t.due)}</span>}
              <QuadrantBadge q={quadrantOf(t)} />
            </div>
          )
        })}
        {items.length === 0 && <p className="px-1 text-[11px] text-neutral-300">都排好了</p>}
      </div>
    </aside>
  )
}
