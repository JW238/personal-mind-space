import { useRef, useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { addDays, diffDays, parseDate, todayString, weekdayShort } from '../data/dates'
import { quadrantOf } from '../data/derive'
import type { HabitStat } from '../data/useHabitStats'
import type { ID, MindNode } from '../data/types'
import { byPriority, type TaskContext } from '../data/useTaskContext'
import { toggleHabitDay } from '../ops/days'
import { toggleDone } from '../ops/nodes'
import { scheduleTask, setTaskEnd } from '../ops/schedule'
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
}

/**
 * 时间线：横轴是日期，纵轴按角色分组。
 * - 一次性任务 = 一段线（start → due），可以拖动平移、拖右端改长度
 * - 习惯 = 一串点，点一下当天的格子就算完成
 * - 每个角色组的最右边：这段时间里完成了什么（堆叠条形图）
 */
export function Timeline({ ctx, dates, habitStats, monthIds, journalDates, onOpenDay, selectedDay, mode }: Props) {
  const today = todayString()
  const first = dates[0]
  const last = dates[dates.length - 1]
  const n = dates.length
  const todayIdx = dates.indexOf(today)
  const [hoverCol, setHoverCol] = useState<number | null>(null)

  const inRange = (d: string) => d >= first && d <= last

  // 这段时间里排了日子的任务
  const tasks = ctx.nodes
    .filter(
      (t) =>
        t.isTask &&
        t.start &&
        !t.inInbox &&
        (t.status === 'open' || t.status === 'done') &&
        t.start <= last &&
        (t.due ?? t.start) >= first,
    )
    .sort(byPriority(ctx))
  // 这段时间所在月份的习惯
  const habits = ctx.nodes.filter((h) => h.habitPerWeek && monthIds.has(h.monthId) && h.status === 'open')

  // 按角色分组；没有内容的角色也显示一行，方便把任务拖进去
  const activeRoles = [...ctx.roleMap.values()]
    .filter((r) => !r.deletedAt && !r.archived)
    .sort((a, b) => a.order - b.order)
  const groups = activeRoles.map((role) => ({
    role,
    tasks: tasks.filter((t) => ctx.roleOf(t.id)?.id === role.id),
    habits: habits.filter((h) => ctx.roleOf(h.id)?.id === role.id),
  }))

  // 堆叠条形图：每个角色在这段时间里完成了多少次（任务完成 1 次 = 1，习惯打一次勾 = 1）
  const doneDate = (t: MindNode) => (t.doneAt ? todayString(new Date(t.doneAt)) : '')
  const habitCount = (h: MindNode) => [...(habitStats.get(h.id)?.checked ?? [])].filter(inRange).length
  const summaries = groups.map((g) => {
    const parts = [
      ...g.habits.map((h) => ({ id: h.id, label: h.title || '习惯', count: habitCount(h) })),
      ...ctx.nodes
        .filter((t) => t.isTask && t.status === 'done' && ctx.roleOf(t.id)?.id === g.role.id && inRange(doneDate(t)))
        .map((t) => ({ id: t.id, label: t.title || '任务', count: 1 })),
    ].filter((p) => p.count > 0)
    return { total: parts.reduce((s, p) => s + p.count, 0), parts }
  })
  const maxTotal = Math.max(1, ...summaries.map((s) => s.total))

  // 今天排了几件（未完成）：超过 3 件提醒
  const todayCount = tasks.filter(
    (t) => t.status === 'open' && t.start! <= today && (t.due ?? t.start)! >= today,
  ).length

  const cols = `minmax(150px, 190px) repeat(${n}, minmax(0, 1fr)) 150px`

  /** 放下：从左栏拖进来，或在时间线上平移 */
  function onDropAt(e: React.DragEvent, col: number) {
    e.preventDefault()
    setHoverCol(null)
    const p = readDrag(e)
    if (p) scheduleTask(p.id, addDays(dates[col], -p.grabOffset))
  }

  return (
    <div className="min-w-0">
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
                    {journalDates.has(d) && ' ✎'}
                    {isToday && !journalDates.has(d) && ' ✎'}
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
        <div className="flex items-end pb-1.5 pl-3 text-xs text-neutral-400">
          {mode === 'week' ? '本周完成' : '本月完成'}
        </div>
      </div>

      {groups.map((g, gi) => {
        const color = ROLE_COLORS[g.role.color]
        const sum = summaries[gi]
        return (
          <div key={g.role.id} className="border-b border-neutral-100 pb-1">
            {/* 角色标题行 + 堆叠条形图 */}
            <div className="grid items-center pt-3 pb-1" style={{ gridTemplateColumns: cols }}>
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color.dot }} />
                {g.role.name}
              </div>
              <div style={{ gridColumn: `span ${n}` }} />
              <StackedBar parts={sum.parts} total={sum.total} max={maxTotal} color={color.dot} />
            </div>

            {g.habits.map((h) => (
              <HabitRow
                key={h.id}
                habit={h}
                dates={dates}
                cols={cols}
                color={color.dot}
                stat={habitStats.get(h.id)}
                todayIdx={todayIdx}
                mode={mode}
              />
            ))}
            {g.tasks.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                dates={dates}
                cols={cols}
                color={color.dot}
                soft={color.soft}
                todayIdx={todayIdx}
                hoverCol={hoverCol}
                setHoverCol={setHoverCol}
                onDropAt={onDropAt}
              />
            ))}
            {g.tasks.length === 0 && g.habits.length === 0 && (
              <DropRow
                cols={cols}
                n={n}
                todayIdx={todayIdx}
                hoverCol={hoverCol}
                setHoverCol={setHoverCol}
                onDropAt={onDropAt}
                hint={`把「${g.role.name}」的任务从左边拖到某一天`}
              />
            )}
          </div>
        )
      })}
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
  dates,
  cols,
  color,
  stat,
  todayIdx,
  mode,
}: {
  habit: MindNode
  dates: string[]
  cols: string
  color: string
  stat: HabitStat | undefined
  todayIdx: number
  mode: 'week' | 'month'
}) {
  const today = todayString()
  const count = dates.filter((d) => stat?.checked.has(d)).length
  const target = mode === 'week' ? habit.habitPerWeek! : Math.round((habit.habitPerWeek! * dates.length) / 7)
  const met = count >= target

  return (
    <div className="grid h-8 items-center" style={{ gridTemplateColumns: cols }}>
      <div className="flex min-w-0 items-center gap-1.5 pr-2">
        <span className="w-3.5 shrink-0 text-center text-[12px] font-bold" style={{ color }}>
          ↻
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px]" title={habit.title}>
          {habit.title || '未命名习惯'}
        </span>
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
            return (
              <button
                key={d}
                disabled={future}
                onClick={() => toggleHabitDay(d, habit.id)}
                title={future ? '' : on ? '取消' : '完成了'}
                className={`flex items-center justify-center border-l border-neutral-100 ${i === todayIdx ? 'bg-neutral-100/70' : ''} ${future ? '' : 'hover:bg-neutral-50'}`}
              >
                <span
                  className={`rounded-full ${mode === 'week' ? 'h-4 w-4' : 'h-2.5 w-2.5'} ${on ? '' : future ? '' : 'border border-dashed border-neutral-300'}`}
                  style={on ? { backgroundColor: color } : undefined}
                />
              </button>
            )
          })}
        </div>
      </div>
      <div className={`pl-3 text-[11px] tabular-nums ${met ? 'text-emerald-600' : 'text-neutral-500'}`}>
        {met && '✓ '}
        {count}/{target} 次
      </div>
    </div>
  )
}

/** 堆叠条形图：长度 = 完成次数（各角色共用同一个刻度，可以互相比较），每段 = 一件事 */
function StackedBar({
  parts,
  total,
  max,
  color,
}: {
  parts: Array<{ id: string; label: string; count: number }>
  total: number
  max: number
  color: string
}) {
  const shades = [1, 0.6, 0.38, 0.8, 0.5, 0.28]
  const tip = parts.map((p) => `${p.label} ${p.count}`).join('，')
  return (
    <div className="pl-3" title={tip || '还没有完成的事'}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-neutral-100">
        <div className="flex h-full" style={{ width: `${(total / max) * 100}%` }}>
          {parts.map((p, i) => (
            <div
              key={p.id}
              className="h-full border-r border-white last:border-r-0"
              style={{ flex: p.count, backgroundColor: color, opacity: shades[i % shades.length] }}
            />
          ))}
        </div>
      </div>
      <div className="mt-0.5 truncate text-[11px] text-neutral-500">
        {total === 0 ? '还没有' : `完成 ${total}`}
        {parts.length > 0 && (
          <span className="text-neutral-400">
            {' '}
            ·{' '}
            {parts
              .slice(0, 2)
              .map((p) => `${p.label} ${p.count}`)
              .join('，')}
          </span>
        )}
      </div>
    </div>
  )
}
