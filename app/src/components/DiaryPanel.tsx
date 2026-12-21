import { formatDayCN, todayString, yearMonthOf } from '../data/dates'
import { formatHabitLog } from '../data/habits'
import { useDay, useMonth } from '../data/queries'
import type { HabitStat } from '../data/useHabitStats'
import type { ID } from '../data/types'
import { mentionItemsFor, type TaskContext } from '../data/useTaskContext'
import { JournalEditor } from './JournalEditor'

/**
 * 右侧日记面板：点时间线上的日期打开。
 * 左边的时间线和统计还看得见，可以边看边写。
 */
export function DiaryPanel({
  date,
  ctx,
  habitStats,
  onClose,
}: {
  date: string
  ctx: TaskContext
  habitStats: Map<ID, HabitStat>
  onClose: () => void
}) {
  const day = useDay(date)
  const month = useMonth(yearMonthOf(date))
  if (day === undefined || month === undefined) return null

  // 这一天排了的任务、打了勾的习惯
  const tasks = ctx.nodes.filter(
    (t) =>
      t.isTask &&
      t.start &&
      t.start <= date &&
      (t.due ?? t.start) >= date &&
      (t.status === 'open' || t.status === 'done'),
  )
  const done = tasks.filter((t) => t.status === 'done').length
  const habitsDone = ctx.nodes.filter((h) => h.habitPerWeek && habitStats.get(h.id)?.checked.has(date))

  return (
    <aside className="flex w-[420px] shrink-0 flex-col border-l border-neutral-200 bg-white">
      <div className="flex items-start justify-between border-b border-neutral-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold">
            {date === todayString() ? '今天 · ' : ''}
            {formatDayCN(date)}
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            {tasks.length > 0 ? `排了 ${tasks.length} 件，完成 ${done} 件` : '这天没有排任务'}
          </p>
          {habitsDone.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-neutral-600">
              {habitsDone.map((h) => {
                const log = habitStats.get(h.id)?.logs.get(date)
                const detail = formatHabitLog(log)
                return (
                  <li key={h.id}>
                    <span className="text-emerald-600">✓</span> {h.title || '未命名'}
                    {detail && <span className="text-neutral-500"> · {detail}</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <button
          onClick={onClose}
          title="关闭"
          className="rounded px-2 text-lg leading-none text-neutral-400 hover:bg-neutral-100"
        >
          ×
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <JournalEditor
          key={date}
          date={date}
          initialContent={day?.journal}
          mentionItems={mentionItemsFor(ctx, month?.id)}
        />
      </div>
    </aside>
  )
}
