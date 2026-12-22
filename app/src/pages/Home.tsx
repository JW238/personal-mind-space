import { useState } from 'react'
import { Backlog } from '../components/Backlog'
import { BackupReminder } from '../components/BackupReminder'
import { DiaryPanel } from '../components/DiaryPanel'
import { MonthPanel } from '../components/MonthPanel'
import { Timeline } from '../components/Timeline'
import {
  addDays,
  formatWeekRange,
  formatYearMonth,
  monthDates,
  shiftYearMonth,
  todayString,
  weekStartOf,
  yearMonthOf,
} from '../data/dates'
import { useAllMonths, useDaysBetween, useInboxItems } from '../data/queries'
import { useHabitStats } from '../data/useHabitStats'
import { roleIcon } from '../data/habits'
import type { ID } from '../data/types'
import { useTaskContext } from '../data/useTaskContext'
import { ROLE_COLORS } from '../data/colors'
import { useLocalStorage } from '../useLocalStorage'
import { ReviewBanner } from './ReviewPage'

/**
 * 唯一的主界面。
 * 左：还没排的事 → 中：时间线（周 / 月）→ 右：点日期滑出的日记。
 * 本月大纲收在左上角的抽屉里，月初拆解目标时拉开。
 */
export function Home() {
  const today = todayString()
  const [mode, setMode] = useLocalStorage<'week' | 'month'>('pms.timeline', 'week')
  const [anchor, setAnchor] = useState(today)
  const [diaryDate, setDiaryDate] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [roleFilter, setRoleFilter] = useState<ID | null>(null)
  const ctx = useTaskContext()
  const months = useAllMonths()
  const habitStats = useHabitStats()
  const inbox = useInboxItems()

  const dates =
    mode === 'week'
      ? Array.from({ length: 7 }, (_, i) => addDays(weekStartOf(anchor), i))
      : monthDates(yearMonthOf(anchor))
  const first = dates[0]
  const last = dates[dates.length - 1]
  const days = useDaysBetween(first, last)

  if (!ctx || !months || !habitStats || !days) return null

  const yms = new Set(dates.map(yearMonthOf))
  const monthIds = new Set(months.filter((m) => yms.has(m.yearMonth)).map((m) => m.id))
  // 左栏和大纲看哪个月：范围里有今天就是本月，否则看这段时间的中间那天
  const ym = dates.includes(today) ? yearMonthOf(today) : yearMonthOf(dates[Math.floor(dates.length / 2)])
  const journalDates = new Set(days.filter((d) => d.journalText?.trim() || d.revisionText?.trim()).map((d) => d.date))
  const isCurrent = dates.includes(today)

  const shift = (dir: -1 | 1) =>
    setAnchor(mode === 'week' ? addDays(anchor, dir * 7) : `${shiftYearMonth(yearMonthOf(anchor), dir)}-01`)

  const roles = [...ctx.roleMap.values()].filter((r) => !r.deletedAt && !r.archived).sort((a, b) => a.order - b.order)
  const nothingYet = !ctx.nodes.some((n) => n.isTask || n.habitPerWeek)

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-neutral-200 px-4 py-2.5">
        <button
          onClick={() => setDrawer((v) => !v)}
          className={`rounded-lg border px-3 py-1.5 text-sm ${drawer ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 hover:bg-neutral-50'}`}
          title="按角色拆解这个月的目标"
        >
          ☰ {formatYearMonth(ym).replace(/^\d+年/, '')}大纲
        </button>

        <div className="mx-3 flex items-center gap-1">
          <button
            onClick={() => shift(-1)}
            className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
            title="往前"
          >
            ‹
          </button>
          <h1 className="min-w-44 text-center text-base font-semibold">
            {mode === 'week' ? formatWeekRange(first) : formatYearMonth(yearMonthOf(anchor))}
          </h1>
          <button
            onClick={() => shift(1)}
            className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
            title="往后"
          >
            ›
          </button>
          {!isCurrent && (
            <button
              onClick={() => setAnchor(today)}
              className="ml-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200"
            >
              回到今天
            </button>
          )}
        </div>

        <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 text-xs">
          {(
            [
              ['week', '周'],
              ['month', '月'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={`rounded-md px-3 py-1 ${mode === key ? 'bg-white font-medium shadow-sm' : 'text-neutral-500 hover:text-neutral-800'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1 text-sm">
          {!diaryDate && (
            <button
              onClick={() => setDiaryDate(today)}
              className="rounded-lg px-3 py-1.5 text-neutral-600 hover:bg-neutral-100"
              title="写今天的日记"
            >
              ✎ 今日日记
            </button>
          )}
          <a
            href="#/inbox"
            className="rounded-lg px-3 py-1.5 text-neutral-600 hover:bg-neutral-100"
            title="⌥N 随时记一笔"
          >
            收集箱
            {!!inbox?.length && (
              <span className="ml-1 rounded-full bg-neutral-200 px-1.5 text-[11px]">{inbox.length}</span>
            )}
          </a>
          <a href="#/settings" className="rounded-lg px-3 py-1.5 text-neutral-600 hover:bg-neutral-100">
            设置
          </a>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* 写日记时收起左栏，给时间线留地方 */}
        {!diaryDate && <Backlog ctx={ctx} monthIds={monthIds} yearMonth={ym} roleFilter={roleFilter} />}

        <main className="min-w-0 flex-1 overflow-auto px-5 pb-10">
          <div className="pt-3">
            <ReviewBanner />
            <BackupReminder />
            {nothingYet && (
              <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-neutral-700">
                <b>第一次用：</b>点左上角 <b>☰ 大纲</b>，按角色写下这个月的目标，把要做的事设为<b>任务</b>或<b>习惯</b>
                。 也可以直接点左栏角色旁的 <b>+</b> 加任务，然后拖到某一天。
              </div>
            )}
          </div>
          {/* 角色图例（右上角）：点一个只看这个角色，再点一次恢复 */}
          <div className="flex min-w-[640px] flex-wrap items-center justify-end gap-1 pt-1 text-xs whitespace-nowrap">
            {roles.map((r) => {
              const on = roleFilter === r.id
              const dim = roleFilter && !on
              return (
                <button
                  key={r.id}
                  onClick={() => setRoleFilter(on ? null : r.id)}
                  title={on ? '显示全部角色' : `只看「${r.name}」`}
                  aria-pressed={on}
                  className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${on ? 'bg-neutral-100' : 'hover:bg-neutral-50'} ${dim ? 'opacity-35' : ''}`}
                  style={on ? { boxShadow: `inset 0 0 0 1.5px ${ROLE_COLORS[r.color].dot}` } : undefined}
                >
                  <span>{roleIcon(r)}</span>
                  <span className="text-neutral-600">{r.name}</span>
                </button>
              )
            })}
            {roleFilter && (
              <button
                onClick={() => setRoleFilter(null)}
                className="ml-1 text-neutral-400 underline hover:text-neutral-700"
              >
                全部
              </button>
            )}
          </div>
          <Timeline
            roleFilter={roleFilter}
            ctx={ctx}
            dates={dates}
            habitStats={habitStats}
            monthIds={monthIds}
            journalDates={journalDates}
            onOpenDay={(d) => setDiaryDate((cur) => (cur === d ? null : d))}
            selectedDay={diaryDate}
            mode={mode}
          />
        </main>

        {/* key：换日期时整个面板重建。否则查询会先返回前一天的数据，编辑器装错内容，一打字就覆盖当天日记 */}
        {diaryDate && (
          <DiaryPanel
            key={diaryDate}
            date={diaryDate}
            ctx={ctx}
            habitStats={habitStats}
            onClose={() => setDiaryDate(null)}
          />
        )}

        {drawer && (
          <>
            <div className="absolute inset-0 z-20 bg-black/10" onClick={() => setDrawer(false)} />
            <div className="absolute top-0 bottom-0 left-0 z-30 w-[600px] max-w-[90%] overflow-y-auto border-r border-neutral-200 bg-white px-6 py-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">{formatYearMonth(ym)} · 按角色拆解</h2>
                <button
                  onClick={() => setDrawer(false)}
                  className="rounded px-2 text-lg leading-none text-neutral-400 hover:bg-neutral-100"
                  title="收起"
                >
                  ×
                </button>
              </div>
              <MonthPanel ym={ym} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}
