import { useMemo, useState } from 'react'
import { useHabitStats } from '../data/useHabitStats'
import { CompletedStrip } from '../components/QuadrantBoard'
import { TaskItem } from '../components/TaskItem'
import { ROLE_COLORS } from '../data/colors'
import { currentYearMonth, formatShortDate, formatYearMonth, shiftYearMonth } from '../data/dates'
import { quadrantOf } from '../data/derive'
import { useAllMonths } from '../data/queries'
import { useReviewNeed } from '../data/useReviewNeed'
import type { ID, MindNode } from '../data/types'
import { byPriority, useTaskContext } from '../data/useTaskContext'
import { finishReview, type ReviewAction } from '../ops/review'
import { hashParam } from '../useHashRoute'

/** 今天页面、本月页面顶部的提示条 */
export function ReviewBanner() {
  const need = useReviewNeed()
  if (!need) return null
  return (
    <div className="mb-8 flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
      <span>🔁</span>
      <span className="flex-1">
        {need.early ? '月底了。' : '新的月份开始了。'}
        {formatYearMonth(need.from)}还有 {need.openCount} 件未完成的任务，做个月末回顾吧。
      </span>
      <a
        href={`#/review?from=${need.from}&to=${need.to}`}
        className="rounded-lg bg-sky-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
      >
        开始回顾
      </a>
    </div>
  )
}

const ACTIONS: Array<[ReviewAction, string]> = [
  ['carry', '带到下月'],
  ['downgrade', '降级'],
  ['drop', '放下'],
]

/** 🔁 月末回顾：逐条处理未完成的任务，看看这个月的精力花在了哪里 */
export function ReviewPage() {
  const from = hashParam('from') ?? shiftYearMonth(currentYearMonth(), -1)
  const to = hashParam('to') ?? shiftYearMonth(from, 1)
  const ctx = useTaskContext()
  const months = useAllMonths()
  const [decisions, setDecisions] = useState(new Map<ID, ReviewAction>())
  const [busy, setBusy] = useState(false)
  const habitStats = useHabitStats()

  const month = months?.find((m) => m.yearMonth === from)
  const monthNodes = useMemo(
    () => (ctx && month ? ctx.nodes.filter((n) => n.monthId === month.id && !n.inInbox) : []),
    [ctx, month],
  )

  if (!ctx || !months || !habitStats) return null
  if (!month) return <p className="p-10 text-sm text-neutral-500">{formatYearMonth(from)}没有记录。</p>

  const open = monthNodes.filter((n) => n.isTask && n.status === 'open').sort(byPriority(ctx))
  const done = monthNodes.filter((n) => n.isTask && n.status === 'done')
  const q2Share = done.length ? Math.round((done.filter((n) => quadrantOf(n) === 2).length / done.length) * 100) : 0
  const activeRoles = [...ctx.roleMap.values()]
    .filter((r) => !r.deletedAt && !r.archived)
    .sort((a, b) => a.order - b.order)
  const habits = monthNodes.filter((n) => n.habitPerWeek && n.status === 'open')
  const idleRoles = activeRoles.filter(
    (r) =>
      !done.some((n) => ctx.roleOf(n.id)?.id === r.id) &&
      !habits.some((h) => ctx.roleOf(h.id)?.id === r.id && (habitStats.get(h.id)?.month ?? 0) > 0),
  )
  const undecided = [...open, ...habits].filter((n) => !decisions.has(n.id))

  /** 这件事已经被带过几个月了（沿 carriedFrom 往回数） */
  const monthsCarried = (n: MindNode) => {
    let count = 0
    for (let p = n; p.carriedFrom; count++) {
      const prev = ctx.tree.byId.get(p.carriedFrom)
      if (!prev) break
      p = prev
    }
    return count
  }

  const decide = (id: ID, action: ReviewAction) => setDecisions((d) => new Map(d).set(id, action))

  async function finish() {
    setBusy(true)
    try {
      await finishReview(month!.id, to, decisions)
      location.hash = '/'
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-10">
      <h1 className="text-2xl font-semibold">{formatYearMonth(from)} · 月末回顾</h1>
      <p className="mt-1 text-sm text-neutral-500">先看看这个月做成了什么，再决定没完成的事怎么处理。</p>

      {/* 回顾 */}
      <section className="mt-8 rounded-xl border border-neutral-200 p-5">
        <CompletedStrip tree={ctx.tree} nodes={monthNodes} roleMap={ctx.roleMap} title="这个月完成了" className="" />
        <ul className="mt-5 space-y-1.5 text-sm text-neutral-600">
          {done.length > 0 && (
            <li>
              {q2Share >= 30 ? '👍 ' : '💡 '}完成的事情里，② 象限（重要但不紧急）占 <b>{q2Share}%</b>
              {q2Share >= 30 ? '，长期目标在推进。' : '。长期目标是不是被紧急的事挤掉了？'}
            </li>
          )}
          {idleRoles.length > 0 && done.length > 0 && (
            <li>
              💡 这个月
              {idleRoles.map((r) => (
                <span key={r.id} className="mx-1 inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ROLE_COLORS[r.color].dot }} />
                  {r.name}
                </span>
              ))}
              没有完成任何事。
            </li>
          )}
        </ul>
      </section>

      {/* 处理未完成 */}
      <section className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-sm font-medium">未完成的任务（{open.length}）</h2>
          {undecided.length > 0 && (
            <button
              onClick={() => setDecisions((d) => new Map([...d, ...undecided.map((n) => [n.id, 'carry'] as const)]))}
              className="text-xs text-neutral-500 hover:text-neutral-900"
            >
              剩下的全部带到下月
            </button>
          )}
        </div>
        <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 px-4">
          {open.length === 0 && <p className="py-4 text-sm text-neutral-400">全部完成了，太棒了 🎉</p>}
          {open.map((n) => {
            const carried = monthsCarried(n)
            return (
              <div key={n.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <TaskItem node={n} role={ctx.roleOf(n.id)} readOnly>
                    {carried > 0 && <span className="text-xs text-amber-700">已带过 {carried} 个月</span>}
                  </TaskItem>
                </div>
                <div className="flex shrink-0 rounded-lg bg-neutral-100 p-0.5 text-xs">
                  {ACTIONS.map(([action, label]) => (
                    <button
                      key={action}
                      onClick={() => decide(n.id, action)}
                      className={`rounded-md px-2.5 py-1 ${decisions.get(n.id) === action ? 'bg-white font-medium shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-neutral-400">
          降级：紧急的去掉"紧急"（① → ②），不紧急的去掉"重要"（② → ④）。放下也是一种收获：承认它没那么重要。
        </p>
      </section>

      {habits.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-medium">习惯（{habits.length}）</h2>
          <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 px-4">
            {habits.map((h) => {
              const stat = habitStats.get(h.id)
              const color = ROLE_COLORS[ctx.roleOf(h.id)?.color ?? 'slate']
              const rate = stat && stat.monthTarget ? Math.round((stat.month / stat.monthTarget) * 100) : 0
              const logs = [...(stat?.logs ?? [])]
                .filter(([d, l]) => d.startsWith(from + '-') && (l.note || l.tags?.length))
                .sort((a, b) => (a[0] < b[0] ? -1 : 1))
              return (
                <div key={h.id} className="py-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold" style={{ color: color.dot }}>
                      ↻
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{h.title || '（未命名习惯）'}</span>
                    <span className={`text-xs tabular-nums ${rate >= 80 ? 'text-emerald-600' : 'text-neutral-500'}`}>
                      完成 {stat?.month ?? 0} / {stat?.monthTarget ?? 0} 次（{rate}%）
                    </span>
                    <div className="flex shrink-0 rounded-lg bg-neutral-100 p-0.5 text-xs">
                      {(
                        [
                          ['carry', '下月继续'],
                          ['drop', '放下'],
                        ] as const
                      ).map(([action, label]) => (
                        <button
                          key={action}
                          onClick={() => decide(h.id, action)}
                          className={`rounded-md px-2.5 py-1 ${decisions.get(h.id) === action ? 'bg-white font-medium shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {logs.length > 0 && (
                    <details className="mt-1 pl-6 text-xs text-neutral-500">
                      <summary className="cursor-pointer select-none">这个月的 {logs.length} 条记录</summary>
                      <ul className="mt-1 space-y-0.5">
                        {logs.map(([d, l]) => (
                          <li key={d}>
                            <span className="text-neutral-400">{formatShortDate(d)}</span> {l.tags?.join('、')}
                            {l.tags?.length && l.note ? '：' : ''}
                            {l.note}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-neutral-400">
            习惯是长期的事，一般选"下月继续"。完成率一直很低的话，可以在下个月把每周次数调低一点。
          </p>
        </section>
      )}

      <div className="mt-8 flex items-center gap-4">
        <button
          onClick={finish}
          disabled={undecided.length > 0 || busy}
          className="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-700 disabled:opacity-30"
        >
          完成回顾，进入{formatYearMonth(to)}
        </button>
        {undecided.length > 0 && <span className="text-xs text-neutral-400">还有 {undecided.length} 项没有处理</span>}
      </div>
    </div>
  )
}
