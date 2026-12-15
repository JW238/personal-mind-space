import { ROLE_COLORS } from '../data/colors'
import { parseDate, todayString } from '../data/dates'
import type { HabitStat } from '../data/useHabitStats'
import type { MindNode, Role } from '../data/types'
import { toggleHabitDay } from '../ops/days'

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

/**
 * 习惯打卡列表。
 * - 今天页面：传入一个日期，每行一个大勾选框
 * - 本周页面：传入 7 个日期，每行七个小圆点，可以补打之前漏记的
 */
export function HabitList({
  habits,
  dates,
  stats,
  roleOf,
}: {
  habits: MindNode[]
  dates: string[]
  stats: Map<string, HabitStat>
  roleOf: (id: string) => Role | undefined
}) {
  const today = todayString()
  const single = dates.length === 1

  return (
    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
      {!single && (
        <div className="flex items-center gap-3 px-4 py-1.5 text-[11px] text-neutral-400">
          <span className="flex-1" />
          <span className="flex gap-1.5">
            {dates.map((d) => (
              <span key={d} className={`w-6 text-center ${d === today ? 'font-semibold text-neutral-700' : ''}`}>
                {WEEKDAY[parseDate(d).getDay()]}
              </span>
            ))}
          </span>
          <span className="w-16" />
        </div>
      )}
      {habits.map((h) => {
        const stat = stats.get(h.id)
        const color = ROLE_COLORS[roleOf(h.id)?.color ?? 'slate']
        // 本周页面可能在看别的周：按传入的日期数
        const week = single ? (stat?.week ?? 0) : dates.filter((d) => stat?.checked.has(d)).length
        const met = week >= h.habitPerWeek!
        return (
          <div key={h.id} className="flex items-center gap-3 px-4 py-2">
            <span className="text-sm font-bold" style={{ color: color.dot }}>
              ↻
            </span>
            <span className="min-w-0 flex-1 truncate text-sm">{h.title || '（未命名习惯）'}</span>
            <span className="flex gap-1.5">
              {dates.map((d) => {
                const on = !!stat?.checked.has(d)
                const future = d > today
                return (
                  <button
                    key={d}
                    disabled={future}
                    title={on ? '取消打勾' : '完成了'}
                    onClick={() => toggleHabitDay(d, h.id)}
                    className={`flex items-center justify-center rounded-full border-2 text-white transition-colors disabled:opacity-25 ${
                      single ? 'h-7 w-7 text-sm' : 'h-6 w-6 text-[11px]'
                    }`}
                    style={{ borderColor: color.dot, backgroundColor: on ? color.dot : 'transparent' }}
                  >
                    {on && '✓'}
                  </button>
                )
              })}
            </span>
            <span
              className={`w-16 text-right text-xs tabular-nums ${met ? 'text-emerald-600' : 'text-neutral-400'}`}
              title="本周完成次数 / 每周目标"
            >
              {met ? '✓ ' : ''}本周 {week}/{h.habitPerWeek}
            </span>
          </div>
        )
      })}
    </div>
  )
}
