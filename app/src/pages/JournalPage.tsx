import { useState } from 'react'
import { JournalEditor } from '../components/JournalEditor'
import { TaskItem } from '../components/TaskItem'
import {
  addDays,
  currentYearMonth,
  formatDayCN,
  formatYearMonth,
  parseDate,
  shiftYearMonth,
  todayString,
  weekStartOf,
  yearMonthOf,
} from '../data/dates'
import { useAllMonths, useDaysBetween } from '../data/queries'
import type { Day, MindNode } from '../data/types'
import { mentionItemsFor, type TaskContext, useTaskContext } from '../data/useTaskContext'

type DayState = 'all' | 'some' | 'none' | 'empty'

/** 📔 日记：日历一眼看出这个月的节奏，点开某天查看或补写 */
export function JournalPage() {
  const today = todayString()
  const [ym, setYm] = useState(currentYearMonth)
  const [selected, setSelected] = useState(today)
  const ctx = useTaskContext()
  const months = useAllMonths()

  const first = `${ym}-01`
  const last = addDays(`${shiftYearMonth(ym, 1)}-01`, -1)
  const days = useDaysBetween(first, last)

  if (!ctx || !days || !months) return null

  const byDate = new Map(days.map((d) => [d.date, d]))
  // 日历从这个月 1 号所在那周的周一开始，到月底那周的周日结束
  const cells: string[] = []
  for (let d = weekStartOf(first); d <= last || parseDate(d).getDay() !== 1; d = addDays(d, 1)) cells.push(d)

  const written = days.filter((d) => d.journalText?.trim()).length
  const focusStats = days.reduce(
    (acc, d) => {
      const f = focusOf(ctx, d)
      return { done: acc.done + f.filter((n) => n.status === 'done').length, total: acc.total + f.length }
    },
    { done: 0, total: 0 },
  )

  const selectedDay = byDate.get(selected)
  const selectedMonth = months.find((m) => m.yearMonth === yearMonthOf(selected))
  const selectedFocus = selectedDay ? focusOf(ctx, selectedDay) : []

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[320px_minmax(0,1fr)] gap-10 px-8 py-8">
      <aside>
        <header className="mb-4 flex items-center gap-2">
          <button onClick={() => setYm(shiftYearMonth(ym, -1))} className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100">
            ‹
          </button>
          <h1 className="text-xl font-semibold">{formatYearMonth(ym)}</h1>
          <button onClick={() => setYm(shiftYearMonth(ym, 1))} className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100">
            ›
          </button>
        </header>

        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
            <div key={w} className="pb-1 text-neutral-400">
              {w}
            </div>
          ))}
          {cells.map((date) => {
            const inMonth = yearMonthOf(date) === ym
            const day = byDate.get(date)
            const state = dayState(ctx, day)
            const future = date > today
            return (
              <button
                key={date}
                disabled={future}
                onClick={() => setSelected(date)}
                className={`flex h-12 flex-col items-center justify-center gap-1 rounded-lg ${
                  selected === date ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-100'
                } ${inMonth ? '' : 'opacity-30'} ${future ? 'cursor-default opacity-30 hover:bg-transparent' : ''}`}
              >
                <span className={date === today && selected !== date ? 'font-semibold text-sky-600' : ''}>{parseDate(date).getDate()}</span>
                <span className="flex h-2 items-center gap-0.5">
                  <StateDot state={state} />
                  {day?.journalText?.trim() && <span className="text-[9px] leading-none opacity-60">✎</span>}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-3 text-xs text-neutral-500">
          <span className="flex items-center gap-1">
            <StateDot state="all" /> 全部完成
          </span>
          <span className="flex items-center gap-1">
            <StateDot state="some" /> 部分完成
          </span>
          <span className="flex items-center gap-1">
            <StateDot state="none" /> 未完成
          </span>
          <span>✎ 写了日记</span>
        </div>

        <div className="mt-6 rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600">
          这个月写了 <b>{written}</b> 天日记
          {focusStats.total > 0 && (
            <>
              ，今日聚焦完成 <b>{Math.round((focusStats.done / focusStats.total) * 100)}%</b>（{focusStats.done}/{focusStats.total}）
            </>
          )}
        </div>
      </aside>

      <section>
        <h2 className="text-xl font-semibold">{formatDayCN(selected)}</h2>
        {selectedFocus.length > 0 && (
          <div className="mt-4 rounded-xl border border-neutral-200 px-4 py-2">
            <div className="mb-1 text-xs text-neutral-400">
              今日聚焦 · 完成 {selectedFocus.filter((n) => n.status === 'done').length}/{selectedFocus.length}
            </div>
            {selectedFocus.map((n) => (
              <TaskItem key={n.id} node={n} role={ctx.roleOf(n.id)} />
            ))}
          </div>
        )}
        <div className="mt-6">
          <JournalEditor
            key={selected}
            date={selected}
            initialContent={selectedDay?.journal}
            mentionItems={mentionItemsFor(ctx, selectedMonth?.id)}
            placeholder={selected === today ? '今天过得怎么样？输入 @ 可以提到某件任务' : '这一天没有日记，可以补写。'}
          />
        </div>
      </section>
    </div>
  )
}

function focusOf(ctx: TaskContext, day: Day): MindNode[] {
  return day.focusIds.map(ctx.resolve).filter((n): n is MindNode => !!n && !n.deletedAt)
}

function dayState(ctx: TaskContext, day: Day | undefined): DayState {
  if (!day) return 'empty'
  const f = focusOf(ctx, day)
  if (f.length === 0) return 'empty'
  const done = f.filter((n) => n.status === 'done').length
  return done === f.length ? 'all' : done > 0 ? 'some' : 'none'
}

function StateDot({ state }: { state: DayState }) {
  if (state === 'empty') return null
  const style =
    state === 'all'
      ? { background: '#10b981' }
      : state === 'some'
        ? { background: 'linear-gradient(90deg, #10b981 50%, transparent 50%)', border: '1px solid #10b981' }
        : { border: '1px solid #a3a3a3' }
  return <span className="inline-block h-2 w-2 rounded-full" style={style} />
}
