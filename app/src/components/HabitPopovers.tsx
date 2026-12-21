import { useEffect, useRef, useState } from 'react'
import { formatShortDate, todayString, weekdayShort, yearMonthOf } from '../data/dates'
import { habitOptionsOf } from '../data/habits'
import type { HabitStat } from '../data/useHabitStats'
import type { MindNode } from '../data/types'
import { clearHabitDay, saveHabitLog } from '../ops/days'

/**
 * 习惯的两个小弹窗：
 * - HabitCard：点某一天的格子 → 选选项（可多选）、写一句干了什么 → 完成
 * - HabitPie：点习惯名 → 各选项占比的饼图（比如健身各部位）
 */

/** 浮在某个元素下方的小窗；点外面或按 Esc 关闭 */
function Popover({
  anchor,
  width,
  onClose,
  children,
}: {
  anchor: DOMRect
  width: number
  onClose: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // 等这次点击结束后再监听，否则打开它的那次点击会立刻把它关掉
    const t = setTimeout(() => document.addEventListener('mousedown', down))
    document.addEventListener('keydown', key)
    return () => {
      clearTimeout(t)
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  const left = Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8))
  const below = anchor.bottom + 6
  const style: React.CSSProperties =
    below + 300 > window.innerHeight
      ? { left, bottom: window.innerHeight - anchor.top + 6, width }
      : { left, top: below, width }
  return (
    <div
      ref={ref}
      style={style}
      className="fixed z-50 rounded-xl border border-neutral-200 bg-white p-4 text-sm shadow-xl"
      role="dialog"
    >
      {children}
    </div>
  )
}

export function HabitCard({
  habit,
  date,
  stat,
  color,
  anchor,
  onClose,
}: {
  habit: MindNode
  date: string
  stat: HabitStat | undefined
  color: string
  anchor: DOMRect
  onClose: () => void
}) {
  const options = habitOptionsOf(habit)
  const checked = !!stat?.checked.has(date)
  const existing = stat?.logs.get(date)
  const [tags, setTags] = useState<string[]>(existing?.tags ?? [])
  const [note, setNote] = useState(existing?.note ?? '')
  // 以前选过、但现在已经不在选项里的，也显示出来，免得保存时悄悄丢掉
  const shown = [...options, ...tags.filter((t) => !options.includes(t))]

  async function save() {
    await saveHabitLog(date, habit.id, { tags, note })
    onClose()
  }
  async function uncheck() {
    await clearHabitDay(date, stat?.ids ?? [habit.id])
    onClose()
  }

  return (
    <Popover anchor={anchor} width={320} onClose={onClose}>
      <div className="mb-3 flex items-baseline justify-between">
        <span className="font-semibold">{habit.title || '未命名习惯'}</span>
        <span className="text-xs text-neutral-400">
          {date === todayString() ? '今天' : `${formatShortDate(date)} 周${weekdayShort(date)}`}
        </span>
      </div>

      {shown.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {shown.map((t) => {
            const on = tags.includes(t)
            return (
              <button
                key={t}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}
                aria-pressed={on}
                className={`rounded-full border px-3 py-1 text-xs ${on ? 'text-white' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'}`}
                style={on ? { backgroundColor: color, borderColor: color } : undefined}
              >
                {t}
              </button>
            )
          })}
        </div>
      )}

      <textarea
        autoFocus
        value={note}
        onChange={(e) => setNote(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            save()
          }
        }}
        rows={2}
        placeholder="干了什么？（可以不写，回车完成）"
        className="w-full resize-none rounded-lg border border-neutral-200 px-2.5 py-2 text-[13px] outline-none focus:border-neutral-400"
      />

      <div className="mt-3 flex items-center justify-end gap-2">
        {checked && (
          <button
            onClick={uncheck}
            className="mr-auto rounded-lg px-2 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100"
          >
            取消打卡
          </button>
        )}
        <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100">
          关闭
        </button>
        <button
          onClick={save}
          className="rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-neutral-700"
        >
          {checked ? '保存' : '完成'}
        </button>
      </div>
    </Popover>
  )
}

/** 分类色（固定顺序，选项第几个就用第几个颜色，不随数量变化） */
const SLOTS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const GRAY = '#c4c4c4'

export function HabitPie({
  habit,
  stat,
  anchor,
  onClose,
}: {
  habit: MindNode
  stat: HabitStat | undefined
  anchor: DOMRect
  onClose: () => void
}) {
  const [range, setRange] = useState<'month' | 'all'>('month')
  const ym = yearMonthOf(todayString())
  const dates = [...(stat?.checked ?? [])].filter((d) => range === 'all' || d.startsWith(ym + '-'))
  const options = habitOptionsOf(habit)

  // 每次训练的每个选项各记 1 次；没选选项的算"未分类"
  const counts = new Map<string, number>()
  let untagged = 0
  for (const d of dates) {
    const tags = stat?.logs.get(d)?.tags ?? []
    if (!tags.length) untagged++
    for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  const order = [...options, ...[...counts.keys()].filter((t) => !options.includes(t))]
  const slices = order
    .map((t, i) => ({ label: t, count: counts.get(t) ?? 0, color: i < SLOTS.length ? SLOTS[i] : GRAY }))
    .filter((s) => s.count > 0)
  if (untagged) slices.push({ label: '未分类', count: untagged, color: GRAY })
  const sum = slices.reduce((a, s) => a + s.count, 0)

  // 最近几次写的话
  const recent = [...(stat?.logs ?? [])]
    .filter(([d, l]) => (range === 'all' || d.startsWith(ym + '-')) && (l.note || l.tags?.length))
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 4)

  return (
    <Popover anchor={anchor} width={340} onClose={onClose}>
      <div className="mb-3 flex items-center justify-between">
        <span className="font-semibold">{habit.title || '未命名习惯'}</span>
        <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 text-xs">
          {(
            [
              ['month', '本月'],
              ['all', '全部'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setRange(k)}
              className={`rounded-md px-2.5 py-0.5 ${range === k ? 'bg-white font-medium shadow-sm' : 'text-neutral-500'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {dates.length === 0 ? (
        <p className="py-6 text-center text-xs text-neutral-400">{range === 'month' ? '这个月' : ''}还没有打过卡</p>
      ) : (
        <div className="flex items-center gap-4">
          <Donut slices={slices} sum={sum} center={dates.length} />
          <ul className="min-w-0 flex-1 space-y-1">
            {slices.map((s) => (
              <li key={s.label} className="flex items-center gap-2 text-xs" title={`${s.label} ${s.count} 次`}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
                <span className="min-w-0 flex-1 truncate text-neutral-700">{s.label}</span>
                <span className="text-neutral-500 tabular-nums">{s.count} 次</span>
                <span className="w-9 text-right text-neutral-400 tabular-nums">
                  {Math.round((s.count / sum) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {options.length > 0 && dates.length > 0 && (
        <p className="mt-3 text-[11px] leading-snug text-neutral-400">
          一次练了几个部位，每个部位各算 1 次，所以比例是"部位出现的比例"。
        </p>
      )}

      {recent.length > 0 && (
        <div className="mt-3 border-t border-neutral-100 pt-2">
          <div className="mb-1 text-[11px] text-neutral-400">最近的记录</div>
          {recent.map(([d, l]) => (
            <div key={d} className="truncate text-xs text-neutral-600">
              <span className="text-neutral-400">{formatShortDate(d)}</span> {l.tags?.join('、')}
              {l.tags?.length && l.note ? '：' : ''}
              {l.note}
            </div>
          ))}
        </div>
      )}
    </Popover>
  )
}

/** 环形图：中间写总次数，每块之间留 2px 白缝，鼠标停在块上显示数量 */
function Donut({
  slices,
  sum,
  center,
}: {
  slices: Array<{ label: string; count: number; color: string }>
  sum: number
  center: number
}) {
  const R = 46
  const r = 30
  const C = 56
  // 先算好每块的起止角度（不在渲染里改变量）
  const arcs = slices.map((s, i) => {
    const before = slices.slice(0, i).reduce((a, x) => a + x.count, 0)
    const a0 = -Math.PI / 2 + (before / sum) * Math.PI * 2
    return { ...s, a0, a1: a0 + (s.count / sum) * Math.PI * 2 }
  })
  const point = (a: number, rad: number) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`
  return (
    <svg width={112} height={112} viewBox="0 0 112 112" className="shrink-0" role="img" aria-label="各项占比">
      {slices.length === 1 ? (
        <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={slices[0].color} strokeWidth={R - r}>
          <title>{`${slices[0].label} ${slices[0].count} 次`}</title>
        </circle>
      ) : (
        arcs.map(({ a0, a1, ...s }) => {
          const large = a1 - a0 > Math.PI ? 1 : 0
          const d = `M ${point(a0, R)} A ${R} ${R} 0 ${large} 1 ${point(a1, R)} L ${point(a1, r)} A ${r} ${r} 0 ${large} 0 ${point(a0, r)} Z`
          return (
            <path key={s.label} d={d} fill={s.color} stroke="white" strokeWidth={2} strokeLinejoin="round">
              <title>{`${s.label} ${s.count} 次（${Math.round((s.count / sum) * 100)}%）`}</title>
            </path>
          )
        })
      )}
      <text x={C} y={C - 2} textAnchor="middle" className="fill-neutral-900 text-[18px] font-semibold">
        {center}
      </text>
      <text x={C} y={C + 14} textAnchor="middle" className="fill-neutral-500 text-[10px]">
        次
      </text>
    </svg>
  )
}
