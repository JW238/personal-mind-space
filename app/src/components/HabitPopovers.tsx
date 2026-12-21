import { useEffect, useRef, useState } from 'react'
import { formatShortDate, monthDates, shiftYearMonth, todayString, weekdayShort, yearMonthOf } from '../data/dates'
import { formatHabitLog, habitKindOf, habitOptionsOf, MEAL_COLORS } from '../data/habits'
import type { HabitStat } from '../data/useHabitStats'
import type { MindNode } from '../data/types'
import { clearHabitDay, saveHabitLog } from '../ops/days'

/**
 * 习惯的两个小弹窗：
 * - HabitCard：点某一天的格子 → 选选项（可多选）、写一句干了什么 → 完成
 *   餐食类：健康餐 / 放纵餐二选一；投递类：投递数量 + 有没有 networking
 * - HabitPie：点习惯名 → 各选项占比的饼图；投递类是总数和每天的柱状图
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
  const kind = habitKindOf(habit)
  const options = habitOptionsOf(habit)
  const checked = !!stat?.checked.has(date)
  const existing = stat?.logs.get(date)
  const [tags, setTags] = useState<string[]>(existing?.tags ?? [])
  const [note, setNote] = useState(existing?.note ?? '')
  const [count, setCount] = useState(existing?.count ?? 0)
  const [networking, setNetworking] = useState(!!existing?.networking)
  // 投递类：选了 networking 才写文字（以前写过文字的也显示，免得保存时丢掉）
  const showNote = kind !== 'apply' || networking || !!existing?.note
  const missing =
    kind === 'meal' && !tags.length
      ? '先选健康餐还是放纵餐'
      : kind === 'apply' && !count && !networking && !note.trim()
        ? '填投递数量，或选 networking'
        : ''
  // 以前选过、但现在已经不在选项里的，也显示出来，免得保存时悄悄丢掉
  const shown = [...options, ...tags.filter((t) => !options.includes(t))]

  async function save() {
    if (missing) return
    const log = kind === 'apply' ? { tags, count, networking, note: showNote ? note : '' } : { ...existing, tags, note }
    await saveHabitLog(date, habit.id, log)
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
            const c = (kind === 'meal' && MEAL_COLORS[t]) || color
            return (
              <button
                key={t}
                onMouseDown={(e) => e.preventDefault() /* 光标留在文字框里 */}
                onClick={() => setTags(on ? tags.filter((x) => x !== t) : kind === 'meal' ? [t] : [...tags, t])}
                aria-pressed={on}
                className={`rounded-full border px-3 py-1 text-xs ${on ? 'text-white' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'}`}
                style={
                  on
                    ? { backgroundColor: c, borderColor: c }
                    : kind === 'meal'
                      ? { borderColor: c, color: c }
                      : undefined
                }
              >
                {t}
              </button>
            )
          })}
        </div>
      )}

      {kind === 'apply' && (
        <div className="mb-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-neutral-700">投递 coop 数量</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCount(Math.max(0, count - 1))}
                aria-label="少一份"
                className="h-7 w-7 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              >
                −
              </button>
              <input
                autoFocus
                inputMode="numeric"
                aria-label="投递数量"
                value={count}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setCount(Math.min(999, Number(e.currentTarget.value.replace(/\D/g, '')) || 0))}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()}
                className="h-7 w-12 rounded-lg border border-neutral-200 text-center tabular-nums outline-none focus:border-neutral-400"
              />
              <button
                onClick={() => setCount(Math.min(999, count + 1))}
                aria-label="多一份"
                className="h-7 w-7 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              >
                +
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-neutral-700">有没有 networking</span>
            <button
              onClick={() => setNetworking(!networking)}
              aria-pressed={networking}
              className={`rounded-full border px-3 py-1 text-xs ${networking ? 'text-white' : 'border-neutral-200 text-neutral-600 hover:bg-neutral-50'}`}
              style={networking ? { backgroundColor: color, borderColor: color } : undefined}
            >
              {networking ? '✓ 有 networking' : '没有'}
            </button>
          </div>
        </div>
      )}

      {showNote && (
        <textarea
          autoFocus={kind !== 'apply' || !existing?.note}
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
          placeholder={
            kind === 'meal'
              ? '具体吃了什么？（回车完成）'
              : kind === 'apply'
                ? '和谁聊了？聊了什么？（回车完成）'
                : '干了什么？（可以不写，回车完成）'
          }
          className="w-full resize-none rounded-lg border border-neutral-200 px-2.5 py-2 text-[13px] outline-none focus:border-neutral-400"
        />
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        {checked && (
          <button
            onClick={uncheck}
            className="mr-auto rounded-lg px-2 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100"
          >
            取消打卡
          </button>
        )}
        {/* 提示放在按钮这一行：出现或消失时卡片高度不变，按钮不会跳位 */}
        {missing && !checked && <span className="mr-auto text-[11px] text-neutral-400">{missing}</span>}
        <button onClick={onClose} className="rounded-lg px-3 py-1.5 text-xs text-neutral-500 hover:bg-neutral-100">
          关闭
        </button>
        <button
          onClick={save}
          disabled={!!missing}
          title={missing}
          className="rounded-lg bg-neutral-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-neutral-700 disabled:opacity-30"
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
  const kind = habitKindOf(habit)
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
    .map((t, i) => ({
      label: t,
      count: counts.get(t) ?? 0,
      color: (kind === 'meal' && MEAL_COLORS[t]) || (SLOTS[i] ?? GRAY),
    }))
    .filter((s) => s.count > 0)
  if (untagged) slices.push({ label: '未分类', count: untagged, color: GRAY })
  const sum = slices.reduce((a, s) => a + s.count, 0)

  // 最近几次写的话
  const recent = [...(stat?.logs ?? [])]
    .filter(([d, l]) => (range === 'all' || d.startsWith(ym + '-')) && formatHabitLog(l))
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
      ) : kind === 'apply' ? (
        <ApplyStats dates={dates} stat={stat} range={range} />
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
      {kind === 'meal' && dates.length > 0 && (
        <p className="mt-3 text-[11px] text-neutral-400">放纵餐会记录，但不算进每周目标。</p>
      )}
      {kind === 'options' && options.length > 0 && dates.length > 0 && (
        <p className="mt-3 text-[11px] leading-snug text-neutral-400">
          一次练了几个部位，每个部位各算 1 次，所以比例是"部位出现的比例"。
        </p>
      )}

      {recent.length > 0 && (
        <div className="mt-3 border-t border-neutral-100 pt-2">
          <div className="mb-1 text-[11px] text-neutral-400">最近的记录</div>
          {recent.map(([d, l]) => (
            <div key={d} title={formatHabitLog(l)} className="truncate text-xs text-neutral-600">
              <span className="text-neutral-400">{formatShortDate(d)}</span> {formatHabitLog(l)}
            </div>
          ))}
        </div>
      )}
    </Popover>
  )
}

/** 投递统计：总数 + 柱状图（本月按天，全部按月） */
function ApplyStats({ dates, stat, range }: { dates: string[]; stat: HabitStat | undefined; range: 'month' | 'all' }) {
  const logs = dates.map((d) => ({ date: d, log: stat?.logs.get(d) }))
  const total = logs.reduce((a, x) => a + (x.log?.count ?? 0), 0)
  const net = logs.filter((x) => x.log?.networking).length
  const thisMonth = yearMonthOf(todayString())
  const keys =
    range === 'month' ? monthDates(thisMonth) : Array.from({ length: 6 }, (_, i) => shiftYearMonth(thisMonth, i - 5))
  const bars = keys.map((k) => ({
    key: k,
    label: range === 'month' ? formatShortDate(k) : `${Number(k.slice(5))}月`,
    count: logs.filter((x) => x.date.startsWith(k)).reduce((a, x) => a + (x.log?.count ?? 0), 0),
  }))
  const max = Math.max(1, ...bars.map((b) => b.count))
  return (
    <div>
      <div className="flex gap-8">
        <div>
          <div className="text-2xl font-semibold tabular-nums">{total}</div>
          <div className="text-[11px] text-neutral-500">份投递</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums">{net}</div>
          <div className="text-[11px] text-neutral-500">天有 networking</div>
        </div>
      </div>
      {total > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-[11px] text-neutral-400">
            {range === 'month' ? '每天投递' : '最近 6 个月投递'}（最多 {max} 份）
          </div>
          <div className="flex h-14 items-end gap-0.5 border-b border-neutral-200">
            {bars.map((b) => (
              <div
                key={b.key}
                title={`${b.label}：${b.count} 份`}
                className="flex h-full min-w-0 flex-1 items-end justify-center"
              >
                <div
                  className="w-full max-w-6 rounded-t-[3px]"
                  style={{ height: `${(b.count / max) * 100}%`, backgroundColor: SLOTS[0] }}
                />
              </div>
            ))}
          </div>
          <div className="mt-0.5 flex justify-between text-[10px] text-neutral-400">
            {range === 'month' ? (
              <>
                <span>{bars[0].label}</span>
                <span>{bars[bars.length - 1].label}</span>
              </>
            ) : (
              bars.map((b) => (
                <span key={b.key} className="flex-1 text-center">
                  {b.label}
                </span>
              ))
            )}
          </div>
        </div>
      )}
    </div>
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
