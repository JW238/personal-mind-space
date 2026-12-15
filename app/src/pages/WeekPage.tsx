import { useState } from 'react'
import { HabitList } from '../components/HabitList'
import { useHabitStats } from '../data/useHabitStats'
import { BackupReminder } from '../components/BackupReminder'
import { TaskItem } from '../components/TaskItem'
import { ROLE_COLORS } from '../data/colors'
import { addDays, formatWeekRange, todayString, weekStartOf, yearMonthOf } from '../data/dates'
import { quadrantOf } from '../data/derive'
import { useActiveRoles, useAllMonths, useAllWeekPlans, useSettings, useWeekPlan } from '../data/queries'
import type { ID, MindNode, Role } from '../data/types'
import { byPriority, useTaskContext } from '../data/useTaskContext'
import { addToWeek, removeFromWeek, toggleRock } from '../ops/weeks'

interface Entry {
  storedId: ID // 周计划里保存的 ID（可能是迁移前的旧 ID）
  node: MindNode // 解析后的当前节点
  rock: boolean
}

/**
 * 📆 本周（周日做计划）
 * 左边：待选任务（含上周未完成）。右边：按角色列出本周要做的事，每个角色挑 1–2 块大石头。
 */
export function WeekPage() {
  const thisWeek = weekStartOf(todayString())
  const [ws, setWs] = useState(thisWeek)
  const ctx = useTaskContext()
  const week = useWeekPlan(ws)
  const prevWeek = useWeekPlan(addDays(ws, -7))
  const allWeeks = useAllWeekPlans()
  const months = useAllMonths()
  const roles = useActiveRoles()
  const settings = useSettings()
  const habitStats = useHabitStats()

  if (
    !ctx ||
    week === undefined ||
    prevWeek === undefined ||
    !allWeeks ||
    !months ||
    !roles ||
    !settings ||
    !habitStats
  )
    return null

  const usable = (n: MindNode | undefined): n is MindNode => !!n && !n.deletedAt && n.isTask
  const toEntries = (ids: ID[], rock: boolean): Entry[] =>
    ids.flatMap((storedId) => {
      const node = ctx.resolve(storedId)
      return usable(node) ? [{ storedId, node, rock }] : []
    })
  const entries = week ? [...toEntries(week.rockIds, true), ...toEntries(week.otherIds, false)] : []
  const inWeek = new Set(entries.map((e) => e.node.id))

  // 这一周跨越的月份（比如 12/29 – 1/4 同时属于 12 月和 1 月）
  const yms = new Set([yearMonthOf(ws), yearMonthOf(addDays(ws, 6))])
  const monthIds = new Set(months.filter((m) => yms.has(m.yearMonth)).map((m) => m.id))
  const candidates = ctx.nodes
    .filter((n) => monthIds.has(n.monthId) && n.isTask && n.status === 'open' && !n.inInbox && !inWeek.has(n.id))
    .sort(byPriority(ctx))

  const habits = ctx.nodes.filter((n) => monthIds.has(n.monthId) && n.habitPerWeek && n.status === 'open')
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(ws, i))

  // 上周未完成：上周计划里还没完成、也没放进本周的任务
  const carryover = prevWeek
    ? [...toEntries(prevWeek.rockIds, true), ...toEntries(prevWeek.otherIds, false)].filter(
        (e) => e.node.status === 'open' && !inWeek.has(e.node.id),
      )
    : []
  const carryIds = new Set(carryover.map((e) => e.node.id))

  /** 推迟次数：这件事出现在之前多少个周计划里 */
  const postponed = (nodeId: ID) =>
    allWeeks.filter(
      (w) => w.weekStart < ws && [...w.rockIds, ...w.otherIds].some((id) => ctx.resolve(id)?.id === nodeId),
    ).length

  const doneCount = entries.filter((e) => e.node.status === 'done').length
  const roleList: Role[] = [...roles]
  for (const e of entries) {
    const r = ctx.roleOf(e.node.id)
    if (r && !roleList.some((x) => x.id === r.id)) roleList.push(r)
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-6 flex items-center gap-2">
        <button
          onClick={() => setWs(addDays(ws, -7))}
          className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
          title="上一周"
        >
          ‹
        </button>
        <h1 className="text-xl font-semibold">{formatWeekRange(ws)}</h1>
        <button
          onClick={() => setWs(addDays(ws, 7))}
          className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-100"
          title="下一周"
        >
          ›
        </button>
        {ws !== thisWeek && (
          <button
            onClick={() => setWs(thisWeek)}
            className="ml-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs text-neutral-600 hover:bg-neutral-200"
          >
            回到本周
          </button>
        )}
        {entries.length > 0 && (
          <span className="ml-auto text-xs text-neutral-500">
            本周完成 {doneCount} / {entries.length}
          </span>
        )}
      </header>

      <BackupReminder />

      {settings.mission ? (
        <blockquote className="mb-8 rounded-xl bg-neutral-50 px-5 py-4 text-sm leading-relaxed text-neutral-600">
          <span className="mb-1 block text-xs text-neutral-400">我的使命</span>
          {settings.mission}
        </blockquote>
      ) : (
        <p className="mb-8 text-xs text-neutral-400">
          💡 可以在
          <a href="#/settings" className="mx-1 underline">
            设置
          </a>
          里写下个人使命，每周计划前先看一眼。
        </p>
      )}

      {habits.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 text-sm font-medium">
            本周习惯 <span className="font-normal text-neutral-400">· 漏记的可以在这里补上</span>
          </h2>
          <HabitList habits={habits} dates={weekDates} stats={habitStats} roleOf={ctx.roleOf} />
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-8">
        {/* 左：待选 */}
        <section>
          {carryover.length > 0 && (
            <div className="mb-6">
              <h2 className="mb-2 text-sm font-medium">上周未完成</h2>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-1">
                {carryover.map((e) => (
                  <TaskItem key={e.node.id} node={e.node} role={ctx.roleOf(e.node.id)}>
                    <span className="text-xs text-amber-700">已推迟 {postponed(e.node.id)} 次</span>
                    <AddButton onClick={() => addToWeek(ws, e.node.id, e.rock)} />
                  </TaskItem>
                ))}
              </div>
            </div>
          )}

          <h2 className="mb-2 text-sm font-medium">待选任务</h2>
          {monthIds.size === 0 ? (
            <p className="text-sm text-neutral-500">
              这周所在的月份还没有计划，先去
              <a href="#/month" className="mx-1 underline">
                本月
              </a>
              拆解任务。
            </p>
          ) : candidates.filter((n) => !carryIds.has(n.id)).length === 0 ? (
            <p className="text-sm text-neutral-400">没有更多未完成的任务了。</p>
          ) : (
            <div className="rounded-xl border border-neutral-200 px-3 py-1">
              {candidates
                .filter((n) => !carryIds.has(n.id))
                .map((n) => (
                  <TaskItem key={n.id} node={n} role={ctx.roleOf(n.id)}>
                    <AddButton onClick={() => addToWeek(ws, n.id, quadrantOf(n) === 2)} />
                  </TaskItem>
                ))}
            </div>
          )}
          <p className="mt-2 text-xs text-neutral-400">点 + 加入本周。② 象限的任务会默认成为大石头 🪨。</p>
        </section>

        {/* 右：本周要做，按角色 */}
        <section>
          <h2 className="mb-2 text-sm font-medium">本周要做</h2>
          <div className="space-y-3">
            {roleList.map((role) => {
              const mine = entries.filter((e) => ctx.roleOf(e.node.id)?.id === role.id)
              const rocks = mine.filter((e) => e.rock)
              return (
                <div key={role.id} className="rounded-xl border border-neutral-200 px-4 py-3">
                  <div className="mb-1 flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: ROLE_COLORS[role.color].dot }}
                    />
                    <span className="text-sm font-medium">{role.name}</span>
                    {rocks.length === 0 && <span className="ml-auto text-xs text-amber-700">⚠️ 本周还没有大石头</span>}
                  </div>
                  {[...rocks, ...mine.filter((e) => !e.rock)].map((e) => (
                    <TaskItem key={e.storedId} node={e.node} role={role}>
                      <button
                        onClick={() => toggleRock(ws, e.storedId)}
                        title={e.rock ? '取消大石头' : '设为大石头'}
                        className={`text-sm ${e.rock ? '' : 'opacity-0 grayscale group-hover:opacity-40'}`}
                      >
                        🪨
                      </button>
                      <button
                        onClick={() => removeFromWeek(ws, e.storedId)}
                        title="移出本周"
                        className="text-neutral-300 opacity-0 hover:text-neutral-600 group-hover:opacity-100"
                      >
                        ×
                      </button>
                    </TaskItem>
                  ))}
                  {mine.length === 0 && (
                    <p className="py-1 text-xs text-neutral-300">作为{role.name}，这周最重要的事是什么？</p>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}

function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title="加入本周"
      className="flex h-5 w-5 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-900 hover:text-white"
    >
      +
    </button>
  )
}
