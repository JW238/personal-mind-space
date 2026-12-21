import { useRef, useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { addDays, diffDays, parseDate, todayString, weekdayShort } from '../data/dates'
import { quadrantOf } from '../data/derive'
import { formatHabitLog, habitKindOf, MEAL_COLORS, roleIcon } from '../data/habits'
import type { HabitStat } from '../data/useHabitStats'
import type { ID, MindNode, Role } from '../data/types'
import { byPriority, type TaskContext } from '../data/useTaskContext'
import { toggleDone } from '../ops/nodes'
import { scheduleTask, setTaskEnd } from '../ops/schedule'
import { HabitCard, HabitPie } from './HabitPopovers'
import { QuadrantBadge } from './QuadrantBadge'
import { DRAG_TYPE, type DragPayload, readDrag } from './drag'

interface Props {
  ctx: TaskContext
  dates: string[]
  habitStats: Map<ID, HabitStat>
  /** 这段时间跨越的月份 id（周视图可能跨两个月） */
  monthIds: Set<ID>
  /** 写了日记的日期 */
  journalDates: Set<string>
  /** 点日期表头：打开那天的日记 */
  onOpenDay: (date: string) => void
  selectedDay: string | null
  mode: 'week' | 'month'
  /** 只看某个角色；null = 全部 */
  roleFilter: ID | null
}

type Pop =
  { kind: 'card'; habit: MindNode; date: string; anchor: DOMRect } | { kind: 'pie'; habit: MindNode; anchor: DOMRect }

/**
 * 时间线：横轴是日期，分成上下两块。
 * - 任务：一段线（start → due），可以拖动平移、拖右端改长度；完成的沉到底部并折叠
 * - 习惯：一串点，点当天的格子打卡（可选选项、写一句话），点习惯名看占比饼图
 * 角色只是行首的小图标，统计在大纲里看。
 */
export function Timeline({
  ctx,
  dates,
  habitStats,
  monthIds,
  journalDates,
  onOpenDay,
  selectedDay,
  mode,
  roleFilter,
}: Props) {
  const today = todayString()
  const first = dates[0]
  const last = dates[dates.length - 1]
  const n = dates.length
  const todayIdx = dates.indexOf(today)
  const [hoverCol, setHoverCol] = useState<number | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [pop, setPop] = useState<Pop | null>(null)

  const roleOf = (id: ID): Role | undefined => ctx.roleOf(id)
  const pass = (id: ID) => !roleFilter || roleOf(id)?.id === roleFilter
  const colorOf = (id: ID) => ROLE_COLORS[roleOf(id)?.color ?? 'slate']

  // 这段时间里排了日子的任务
  const tasks = ctx.nodes.filter(
    (t) =>
      t.isTask &&
      t.start &&
      !t.inInbox &&
      (t.status === 'open' || t.status === 'done') &&
      t.start <= last &&
      (t.due ?? t.start) >= first &&
      pass(t.id),
  )
  // 按开始日期排；同一天开始的，重要的在前
  const prio = byPriority(ctx)
  const byStart = (a: MindNode, b: MindNode) => (a.start! < b.start! ? -1 : a.start! > b.start! ? 1 : prio(a, b))
  const openTasks = tasks.filter((t) => t.status === 'open').sort(byStart)
  const doneTasks = tasks.filter((t) => t.status === 'done').sort(byStart)

  // 这段时间所在月份的习惯，按角色顺序
  const roleOrder = (id: ID) => roleOf(id)?.order ?? 99
  const habits = ctx.nodes
    .filter((h) => h.habitPerWeek && monthIds.has(h.monthId) && h.status === 'open' && pass(h.id))
    .sort((a, b) => roleOrder(a.id) - roleOrder(b.id) || a.order - b.order)

  // 今天排了几件（未完成）：超过 3 件提醒
  const todayCount = openTasks.filter((t) => t.start! <= today && (t.due ?? t.start)! >= today).length

  const cols = `minmax(170px, 220px) repeat(${n}, minmax(0, 1fr)) 72px`

  /** 放下：从左栏拖进来，或在时间线上平移 */
  function onDropAt(e: React.DragEvent, col: number) {
    e.preventDefault()
    setHoverCol(null)
    const p = readDrag(e)
    if (p) scheduleTask(p.id, addDays(dates[col], -p.grabOffset))
  }

  const dropProps = { todayIdx, hoverCol, setHoverCol, onDropAt }
  const taskRow = (t: MindNode) => {
    const role = roleOf(t.id)
    const color = colorOf(t.id)
    return (
      <TaskRow
        key={t.id}
        task={t}
        icon={role ? roleIcon(role) : '·'}
        roleName={role?.name ?? ''}
        dates={dates}
        cols={cols}
        color={color.dot}
        soft={color.soft}
        {...dropProps}
      />
    )
  }

  return (
    <div className="min-w-[640px]">
      {/* 表头：日期 */}
      <div
        className="sticky top-0 z-10 grid border-b border-neutral-200 bg-white"
        style={{ gridTemplateColumns: cols }}
      >
        <div className="flex items-end pb-1.5 text-xs text-neutral-400">
          {todayCount > 3 && <span className="text-amber-700">⚠️ 今天排了 {todayCount} 件，建议不超过 3 件</span>}
        </div>
        {dates.map((d) => {
          const isToday = d === today
          const future = d > today
          const dt = parseDate(d)
          const selected = selectedDay === d
          return (
            <button
              key={d}
              onClick={() => !future && onOpenDay(d)}
              disabled={future}
              title={future ? '' : isToday ? '写今天的日记' : '查看 / 补写这天的日记'}
              className={`flex flex-col items-center rounded-t-md py-1 text-center leading-tight ${
                isToday
                  ? 'bg-neutral-900 text-white'
                  : selected
                    ? 'bg-neutral-200'
                    : future
                      ? 'text-neutral-400'
                      : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              {mode === 'week' ? (
                <>
                  <span className="text-xs font-medium">{isToday ? '今天' : `周${weekdayShort(d)}`}</span>
                  <span className={`text-[11px] ${isToday ? 'text-neutral-300' : 'text-neutral-400'}`}>
                    {dt.getMonth() + 1}/{dt.getDate()}
                    {(journalDates.has(d) || isToday) && ' ✎'}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-medium">{dt.getDate()}</span>
                  <span className={`text-[10px] ${isToday ? 'text-neutral-300' : 'text-neutral-400'}`}>
                    {journalDates.has(d) ? '✎' : weekdayShort(d)}
                  </span>
                </>
              )}
            </button>
          )
        })}
        <div />
      </div>

      {/* 任务 */}
      <SectionTitle cols={cols} title="任务" sub={openTasks.length ? `${openTasks.length} 件没做完` : ''} />
      {openTasks.map(taskRow)}
      {openTasks.length === 0 && (
        <DropRow
          cols={cols}
          n={n}
          {...dropProps}
          hint={doneTasks.length ? '都做完了 🎉 还可以从左边再拖一件' : '把左边「还没排的事」拖到某一天'}
        />
      )}
      {doneTasks.length > 0 && (
        <>
          <button
            onClick={() => setShowDone((v) => !v)}
            className="mt-1 flex items-center gap-1 rounded px-1 py-1 text-xs text-neutral-500 hover:bg-neutral-100"
          >
            <span className="inline-block w-3 text-center">{showDone ? '▾' : '▸'}</span>
            已完成 {doneTasks.length} 件
          </button>
          {showDone && doneTasks.map(taskRow)}
        </>
      )}

      {/* 习惯 */}
      <SectionTitle
        cols={cols}
        title="习惯"
        sub={habits.length ? '点格子打卡 · 点名字看统计' : ''}
        right={mode === 'week' ? '本周' : '本月'}
      />
      {habits.map((h) => {
        const role = roleOf(h.id)
        return (
          <HabitRow
            key={h.id}
            habit={h}
            icon={role ? roleIcon(role) : '·'}
            roleName={role?.name ?? ''}
            dates={dates}
            cols={cols}
            color={colorOf(h.id).dot}
            stat={habitStats.get(h.id)}
            todayIdx={todayIdx}
            mode={mode}
            onCell={(date, anchor) => setPop({ kind: 'card', habit: h, date, anchor })}
            onTitle={(anchor) => setPop({ kind: 'pie', habit: h, anchor })}
          />
        )
      })}
      {habits.length === 0 && (
        <p className="py-2 pl-1 text-xs text-neutral-400">
          还没有习惯。在 ☰ 大纲里选中一行，点「设为习惯」（比如健身、每周 3 次）。
        </p>
      )}

      {pop?.kind === 'card' && (
        <HabitCard
          key={pop.habit.id + pop.date}
          habit={pop.habit}
          date={pop.date}
          stat={habitStats.get(pop.habit.id)}
          color={colorOf(pop.habit.id).dot}
          anchor={pop.anchor}
          onClose={() => {
            // 保存是异步的：保存完才关的时候，别把这期间打开的另一个小窗也关掉
            const mine = pop
            setPop((cur) => (cur === mine ? null : cur))
          }}
        />
      )}
      {pop?.kind === 'pie' && (
        <HabitPie
          key={pop.habit.id}
          habit={pop.habit}
          stat={habitStats.get(pop.habit.id)}
          anchor={pop.anchor}
          onClose={() => {
            const mine = pop
            setPop((cur) => (cur === mine ? null : cur))
          }}
        />
      )}
    </div>
  )
}

function SectionTitle({ cols, title, sub, right }: { cols: string; title: string; sub?: string; right?: string }) {
  return (
    <div className="grid items-end pt-4 pb-1" style={{ gridTemplateColumns: cols }}>
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {sub && <span className="text-[11px] text-neutral-400">{sub}</span>}
      </div>
      <div style={{ gridColumn: '2 / -2' }} />
      <div className="pl-3 text-[11px] text-neutral-400">{right}</div>
    </div>
  )
}

/** 每一天的格子：接收拖放，今天这一列有底色 */
function DayCells({
  n,
  todayIdx,
  hoverCol,
  setHoverCol,
  onDropAt,
}: {
  n: number
  todayIdx: number
  hoverCol: number | null
  setHoverCol: (c: number | null) => void
  onDropAt: (e: React.DragEvent, col: number) => void
}) {
  return (
    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          data-col={i}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_TYPE)) {
              e.preventDefault()
              if (hoverCol !== i) setHoverCol(i)
            }
          }}
          onDragLeave={() => setHoverCol(null)}
          onDrop={(e) => onDropAt(e, i)}
          className={`border-l border-neutral-100 ${i === todayIdx ? 'bg-neutral-100/70' : ''} ${hoverCol === i ? 'bg-sky-100' : ''}`}
        />
      ))}
    </div>
  )
}

function DropRow(props: {
  cols: string
  n: number
  todayIdx: number
  hoverCol: number | null
  setHoverCol: (c: number | null) => void
  onDropAt: (e: React.DragEvent, col: number) => void
  hint: string
}) {
  return (
    <div className="grid h-8 items-center" style={{ gridTemplateColumns: props.cols }}>
      <div />
      <div className="relative h-full" style={{ gridColumn: `span ${props.n}` }}>
        <DayCells {...props} />
        <span className="pointer-events-none absolute inset-0 flex items-center pl-3 text-xs text-neutral-300">
          {props.hint}
        </span>
      </div>
      <div />
    </div>
  )
}

function TaskRow({
  task,
  icon,
  roleName,
  dates,
  cols,
  color,
  soft,
  todayIdx,
  hoverCol,
  setHoverCol,
  onDropAt,
}: {
  task: MindNode
  icon: string
  roleName: string
  dates: string[]
  cols: string
  color: string
  soft: string
  todayIdx: number
  hoverCol: number | null
  setHoverCol: (c: number | null) => void
  onDropAt: (e: React.DragEvent, col: number) => void
}) {
  const n = dates.length
  const first = dates[0]
  const done = task.status === 'done'
  const end = task.due ?? task.start!
  const startIdx = Math.max(0, diffDays(first, task.start!))
  const endIdx = Math.min(n - 1, diffDays(first, end))
  const cutLeft = task.start! < first
  const cutRight = end > dates[n - 1]
  const trackRef = useRef<HTMLDivElement>(null)
  const [previewEnd, setPreviewEnd] = useState<number | null>(null)
  const shownEnd = previewEnd ?? endIdx

  /** 拖右端改长度：按住后根据鼠标位置算出落在哪一列 */
  const resizing = useRef(false)
  function startResize(e: React.PointerEvent) {
    e.stopPropagation()
    resizing.current = true
    const track = trackRef.current
    if (!track) return
    const rect = track.getBoundingClientRect()
    const colAt = (x: number) => Math.min(n - 1, Math.max(startIdx, Math.floor(((x - rect.left) / rect.width) * n)))
    let current = endIdx
    const move = (ev: PointerEvent) => {
      current = colAt(ev.clientX)
      setPreviewEnd(current)
    }
    const up = () => {
      resizing.current = false
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setPreviewEnd(null)
      if (current !== endIdx) setTaskEnd(task.id, dates[current])
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div className="group grid h-8 items-center" style={{ gridTemplateColumns: cols }}>
      <div className={`flex min-w-0 items-center gap-1.5 pr-2 ${done ? 'opacity-50' : ''}`}>
        <button
          onClick={() => toggleDone(task.id)}
          title={done ? '标记为未完成' : '完成'}
          className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] text-[9px] leading-none text-white"
          style={{ borderColor: color, backgroundColor: done ? color : 'transparent' }}
        >
          {done && '✓'}
        </button>
        <span className="w-4 shrink-0 text-center text-[13px]" title={roleName}>
          {icon}
        </span>
        <span className={`min-w-0 flex-1 truncate text-[13px] ${done ? 'line-through' : ''}`} title={task.title}>
          {task.title || '未命名任务'}
        </span>
        <QuadrantBadge q={quadrantOf(task)} faded={done} />
      </div>

      <div ref={trackRef} className="relative h-full" style={{ gridColumn: `span ${n}` }}>
        <DayCells n={n} todayIdx={todayIdx} hoverCol={hoverCol} setHoverCol={setHoverCol} onDropAt={onDropAt} />
        <div
          draggable
          onDragStart={(e) => {
            // 按住的是右端的拉长手柄：不要整段拖动
            if (resizing.current) return e.preventDefault()
            const rect = e.currentTarget.getBoundingClientRect()
            const span = shownEnd - startIdx + 1
            const grabbed = Math.min(span - 1, Math.floor(((e.clientX - rect.left) / rect.width) * span))
            const payload: DragPayload = {
              id: task.id,
              grabOffset: grabbed + (cutLeft ? diffDays(task.start!, first) : 0),
            }
            e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload))
            e.dataTransfer.effectAllowed = 'move'
          }}
          title={`${task.title}\n拖动可以换日子，拖右端可以拉长`}
          className={`absolute top-1.5 bottom-1.5 flex cursor-grab items-center overflow-hidden px-2 text-[11px] whitespace-nowrap active:cursor-grabbing ${
            cutLeft ? 'rounded-l-none' : 'rounded-l-md'
          } ${cutRight ? 'rounded-r-none' : 'rounded-r-md'}`}
          style={{
            left: `calc(${(startIdx / n) * 100}% + 3px)`,
            width: `calc(${((shownEnd - startIdx + 1) / n) * 100}% - 6px)`,
            backgroundColor: done ? color : soft,
            border: `1.5px solid ${color}`,
            color: done ? 'white' : undefined,
          }}
        >
          <span className="truncate">
            {cutLeft && '‹ '}
            {done && '✓ '}
            {task.title}
          </span>
          {!cutRight && (
            <span
              data-resize
              onPointerDown={startResize}
              title="拖动改结束日期"
              className="absolute top-0 right-0 bottom-0 w-3 cursor-ew-resize opacity-0 group-hover:opacity-60"
              style={{ backgroundColor: color }}
            />
          )}
          {cutRight && <span className="ml-auto pl-1">›</span>}
        </div>
      </div>

      <div className="pl-3 text-[11px] text-neutral-400">
        {task.start === (task.due ?? task.start) ? '' : `${diffDays(task.start!, end) + 1} 天`}
      </div>
    </div>
  )
}

function HabitRow({
  habit,
  icon,
  roleName,
  dates,
  cols,
  color,
  stat,
  todayIdx,
  mode,
  onCell,
  onTitle,
}: {
  habit: MindNode
  icon: string
  roleName: string
  dates: string[]
  cols: string
  color: string
  stat: HabitStat | undefined
  todayIdx: number
  mode: 'week' | 'month'
  onCell: (date: string, anchor: DOMRect) => void
  onTitle: (anchor: DOMRect) => void
}) {
  const today = todayString()
  const count = dates.filter((d) => stat?.counted.has(d)).length
  const target = mode === 'week' ? habit.habitPerWeek! : Math.round((habit.habitPerWeek! * dates.length) / 7)
  const met = count >= target
  const kind = habitKindOf(habit)

  return (
    <div className="grid h-9 items-center" style={{ gridTemplateColumns: cols }}>
      <div className="flex min-w-0 items-center gap-1.5 pr-2">
        <span className="w-3.5 shrink-0" />
        <span className="w-4 shrink-0 text-center text-[13px]" title={roleName}>
          {icon}
        </span>
        <button
          onClick={(e) => onTitle(e.currentTarget.getBoundingClientRect())}
          title="看统计"
          className="min-w-0 flex-1 truncate rounded px-1 text-left text-[13px] underline-offset-2 hover:bg-neutral-100 hover:underline"
        >
          {habit.title || '未命名习惯'}
        </button>
        <span className="shrink-0 text-[11px] text-neutral-400">{habit.habitPerWeek}/周</span>
      </div>
      <div className="relative h-full" style={{ gridColumn: `span ${dates.length}` }}>
        <div
          className="absolute inset-0 grid"
          style={{ gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))` }}
        >
          {dates.map((d, i) => {
            const on = !!stat?.checked.has(d)
            const future = d > today
            const log = stat?.logs.get(d)
            const tip = formatHabitLog(log)
            // 餐食：健康餐蓝、放纵餐红、没分类的灰；投递：圆点里写当天投了几份
            const dotColor = kind === 'meal' ? (MEAL_COLORS[log?.tags?.[0] ?? ''] ?? '#c4c4c4') : color
            const number = kind === 'apply' && mode === 'week' ? log?.count : undefined
            const marked = kind === 'apply' ? log?.networking : kind === 'meal' ? log?.note : tip
            return (
              <button
                key={d}
                disabled={future}
                onClick={(e) => onCell(d, e.currentTarget.getBoundingClientRect())}
                title={future ? '' : on ? tip || '已完成（点开可以补写）' : '打卡'}
                className={`flex items-center justify-center border-l border-neutral-100 ${i === todayIdx ? 'bg-neutral-100/70' : ''} ${future ? '' : 'hover:bg-neutral-50'}`}
              >
                <span
                  className={`relative flex items-center justify-center rounded-full text-[11px] font-semibold text-white ${mode !== 'week' ? 'h-2.5 w-2.5' : number ? 'h-5 min-w-5 px-1' : 'h-4 w-4'} ${on ? '' : future ? '' : 'border border-dashed border-neutral-300'}`}
                  style={on ? { backgroundColor: dotColor } : undefined}
                >
                  {on && number}
                  {/* 右上角小黑点：写了内容（投递类表示有 networking） */}
                  {on && mode === 'week' && marked && (
                    <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-neutral-700" />
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <div className={`pl-3 text-[11px] tabular-nums ${met ? 'text-emerald-600' : 'text-neutral-500'}`}>
        {met && '✓ '}
        {count}/{target}
      </div>
    </div>
  )
}
