import { useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { formatShortDate } from '../data/dates'
import { quadrantOf } from '../data/derive'
import type { ID } from '../data/types'
import { byPriority, type TaskContext } from '../data/useTaskContext'
import { addTaskToRole, unscheduleTask } from '../ops/schedule'
import { QuadrantBadge } from './QuadrantBadge'
import { DRAG_TYPE, type DragPayload, readDrag } from './drag'

/**
 * 时间线左边的"还没排的事"：这个月写下、但还没定哪天做的任务。
 * 周日做周计划时，从这里拖到某一天；时间线上的任务拖回这里就取消排期。
 */
export function Backlog({ ctx, monthIds, yearMonth }: { ctx: TaskContext; monthIds: Set<ID>; yearMonth: string }) {
  const [over, setOver] = useState(false)
  const [adding, setAdding] = useState<ID | null>(null)
  const [draft, setDraft] = useState('')

  const items = ctx.nodes
    .filter((t) => t.isTask && !t.start && !t.inInbox && t.status === 'open' && monthIds.has(t.monthId))
    .sort(byPriority(ctx))
  const roles = [...ctx.roleMap.values()].filter((r) => !r.deletedAt && !r.archived).sort((a, b) => a.order - b.order)

  async function submit(roleId: ID) {
    if (draft.trim()) await addTaskToRole(yearMonth, roleId, draft)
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

      {roles.map((role) => {
        const color = ROLE_COLORS[role.color]
        const list = items.filter((t) => ctx.roleOf(t.id)?.id === role.id)
        return (
          <div key={role.id} className="mb-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-neutral-600">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color.dot }} />
              {role.name}
              <button
                onClick={() => {
                  setAdding(role.id)
                  setDraft('')
                }}
                title={`给「${role.name}」加一个任务`}
                className="ml-auto rounded px-1 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700"
              >
                +
              </button>
            </div>
            <div className="space-y-1">
              {list.map((t) => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={(e) => {
                    const payload: DragPayload = { id: t.id, grabOffset: 0 }
                    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload))
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  title="拖到右边某一天"
                  className="flex cursor-grab items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-[12px] active:cursor-grabbing"
                  style={{ borderColor: color.soft, borderLeft: `3px solid ${color.dot}` }}
                >
                  <span className="min-w-0 flex-1 truncate">{t.title || '未命名任务'}</span>
                  {t.due && (
                    <span className="shrink-0 text-[10px] text-neutral-400">截止 {formatShortDate(t.due)}</span>
                  )}
                  <QuadrantBadge q={quadrantOf(t)} />
                </div>
              ))}
              {adding === role.id && (
                <input
                  autoFocus
                  value={draft}
                  placeholder="新任务，回车添加"
                  onChange={(e) => setDraft(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    if (e.key === 'Enter') submit(role.id)
                    if (e.key === 'Escape') setAdding(null)
                  }}
                  onBlur={() => {
                    submit(role.id)
                    setAdding(null)
                  }}
                  className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 text-[12px] outline-none focus:border-neutral-500"
                />
              )}
              {list.length === 0 && adding !== role.id && <p className="pl-3.5 text-[11px] text-neutral-300">没有</p>}
            </div>
          </div>
        )
      })}
    </aside>
  )
}
