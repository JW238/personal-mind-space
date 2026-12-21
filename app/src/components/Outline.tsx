import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { formatShortDate, todayString } from '../data/dates'
import { QuadrantBadge } from './QuadrantBadge'
import { isRoleBranch, type Progress, quadrantOf, rootRoleId, type Row, type Tree } from '../data/derive'
import type { ID, Role } from '../data/types'
import { OpError } from '../ops/base'
import {
  createChild,
  createSiblingAfter,
  deleteNode,
  indent,
  moveAmongSiblings,
  outdent,
  setDue,
  setTitle,
  toggleDone,
  toggleImportant,
  toggleTask,
  toggleUrgent,
  toggleHabit,
  setHabitKind,
  setHabitOptions,
  setHabitPerWeek,
} from '../ops/nodes'
import type { HabitStat } from '../data/useHabitStats'
import { HABIT_KIND_LABEL, HABIT_KINDS, habitKindOf, habitOptionsOf } from '../data/habits'

/**
 * 大纲编辑器。
 *
 * 有两种模式（参考 Linear 等工具）：
 * - 编辑模式：光标在输入框里，正常打字。Enter 新建、Tab 缩进、Esc 退出编辑。
 * - 选中模式：某一行被高亮，单个字母就是快捷键（U / I / T / 空格 / D）。
 *   因为在编辑模式下按 U 会打出字母 u，所以需要这两种模式区分开。
 */
export function Outline({
  tree,
  rows,
  progress,
  habitStats,
  roleMap,
  collapsed,
  setCollapsed,
}: {
  tree: Tree
  rows: Row[]
  progress: Map<ID, Progress>
  habitStats?: Map<ID, HabitStat>
  roleMap: Map<ID, Role>
  collapsed: Set<ID>
  setCollapsed: (id: ID, value: boolean) => void
}) {
  const [selectedId, setSelectedId] = useState<ID | null>(null)
  const [editingId, setEditingId] = useState<ID | null>(null)
  const [dateId, setDateId] = useState<ID | null>(null)
  const [optsId, setOptsId] = useState<ID | null>(null)
  const [message, setMessage] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const inputs = useRef(new Map<ID, HTMLInputElement>())
  // 新建节点需要约 20 毫秒才出现。这期间暂停处理按键，避免打的字落到上一行
  const waitingForNewRow = useRef(false)

  // 新建节点后，它要等数据库更新、重新渲染后才出现。
  // 所以每次渲染后检查：正在编辑的那一行有没有获得焦点，没有就补上。
  useLayoutEffect(() => {
    if (!editingId) return
    const el = inputs.current.get(editingId)
    if (el && document.activeElement !== el) {
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    }
    if (el) waitingForNewRow.current = false
  })

  const currentIndex = rows.findIndex((r) => r.node.id === (editingId ?? selectedId))

  /** 执行操作；操作层报出的"可理解的错误"显示在底部 */
  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setMessage('')
    try {
      return await action()
    } catch (e) {
      if (e instanceof OpError) setMessage(e.message)
      else throw e
    }
  }

  function startEditing(id: ID) {
    setSelectedId(id)
    setEditingId(id)
  }

  function selectOnly(id: ID | null) {
    setEditingId(null)
    setSelectedId(id)
    containerRef.current?.focus()
  }

  /** 移动到第 i 行。角色分支没有输入框，只能选中 */
  function goToRow(i: number, mode: 'edit' | 'select') {
    const row = rows[i]
    if (!row) return
    if (mode === 'edit' && !isRoleBranch(row.node)) startEditing(row.node.id)
    else selectOnly(row.node.id)
  }

  async function doIndent(id: ID) {
    const newParent = await run(() => indent(id))
    if (newParent) setCollapsed(newParent, false) // 缩进到折叠的节点下时，自动展开
  }

  /** 在某行下方新建：如果它有展开的子节点，就新建为第一个子节点（和常见大纲工具一致） */
  async function createBelow(row: Row) {
    const id = row.node.id
    const intoChildren = isRoleBranch(row.node) || (row.hasChildren && !collapsed.has(id))
    waitingForNewRow.current = true
    setEditingId(null) // 不再把焦点还给当前行
    containerRef.current?.focus() // 先把焦点移出当前输入框
    const newId = await run(() => (intoChildren ? createChild(id, 'start') : createSiblingAfter(id)))
    if (newId) {
      setCollapsed(id, false)
      startEditing(newId)
    } else {
      waitingForNewRow.current = false
    }
  }

  // ---------- 编辑模式的按键 ----------
  /** 点击角色下方的"+ 写点什么"：在这个角色最后加一行，并直接进入编辑 */
  async function addUnder(branchId: ID) {
    setCollapsed(branchId, false)
    setEditingId(null)
    waitingForNewRow.current = true
    const newId = await run(() => createChild(branchId, 'end'))
    if (newId) startEditing(newId)
    else waitingForNewRow.current = false
  }

  async function onEditKeyDown(e: React.KeyboardEvent<HTMLInputElement>, row: Row) {
    // 中文输入法正在选字时，Enter 是"确认候选词"，不能当成新建节点
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    const id = row.node.id
    const mod = e.metaKey || e.ctrlKey

    if (e.key === 'Enter' && mod) {
      e.preventDefault()
      run(() => toggleDone(id))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      createBelow(row)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      if (e.shiftKey) run(() => outdent(id))
      else doIndent(id)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      selectOnly(id)
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const d = e.key === 'ArrowUp' ? -1 : 1
      if (e.altKey) run(() => moveAmongSiblings(id, d))
      else goToRow(currentIndex + d, 'edit')
    } else if (e.key === 'Backspace' && e.currentTarget.value === '' && !row.hasChildren) {
      // 空行按退格：删除这一行，回到上一行
      e.preventDefault()
      await run(() => deleteNode(id))
      goToRow(currentIndex - 1, 'edit')
    }
  }

  // ---------- 选中模式的按键 ----------
  function onSelectKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.target !== containerRef.current) return // 来自输入框的按键已经在上面处理了
    if (waitingForNewRow.current) return e.preventDefault()
    if (e.metaKey || e.ctrlKey) return // 不拦截浏览器快捷键（比如 Cmd+R 刷新）

    const row = rows[currentIndex]
    if (!row) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        goToRow(0, 'select')
      }
      return
    }
    const id = row.node.id
    const handled = () => e.preventDefault()

    switch (e.key) {
      case 'ArrowUp':
      case 'ArrowDown': {
        handled()
        const d = e.key === 'ArrowUp' ? -1 : 1
        if (e.altKey) run(() => moveAmongSiblings(id, d))
        else goToRow(currentIndex + d, 'select')
        return
      }
      case 'ArrowLeft':
        handled()
        if (row.hasChildren && !collapsed.has(id)) setCollapsed(id, true)
        else if (row.node.parentId) selectOnly(row.node.parentId)
        return
      case 'ArrowRight':
        handled()
        if (collapsed.has(id)) setCollapsed(id, false)
        return
      case 'Enter':
        handled()
        if (isRoleBranch(row.node)) createBelow(row)
        else startEditing(id)
        return
      case 'Tab':
        handled()
        if (e.shiftKey) run(() => outdent(id))
        else doIndent(id)
        return
      case 'Escape':
        handled()
        setSelectedId(null)
        return
      case 'Backspace':
      case 'Delete': {
        handled()
        if (isRoleBranch(row.node)) return
        if (row.hasChildren && !confirm(`删除"${row.node.title || '未命名'}"及其所有子节点？`)) return
        run(() => deleteNode(id)).then(() => {
          const next = rows[currentIndex - 1] ?? rows[currentIndex + 1]
          selectOnly(next?.node.id ?? null)
        })
        return
      }
    }

    if (e.altKey) return
    switch (e.key.toLowerCase()) {
      case 'u':
        handled()
        run(() => toggleUrgent(id))
        return
      case 'i':
        handled()
        run(() => toggleImportant(id))
        return
      case 't':
        handled()
        run(() => toggleTask(id))
        return
      case 'h':
        handled()
        run(() => toggleHabit(id))
        return
      case ' ':
        handled()
        run(() => toggleDone(id))
        return
      case 'd':
        handled()
        if (row.node.isTask) setDateId(id)
        else setMessage('只有任务能设置截止日期')
        return
    }
  }

  // 每个角色分组的最后一行之后，放一个"+ 写点什么"入口
  const addAfter = new Map<number, ID>()
  let branch: ID | null = null
  rows.forEach((row, i) => {
    if (isRoleBranch(row.node)) branch = row.node.id
    const next = rows[i + 1]
    if (branch && (!next || isRoleBranch(next.node))) addAfter.set(i, branch)
  })

  return (
    <div ref={containerRef} tabIndex={0} onKeyDown={onSelectKeyDown} className="outline-none">
      {rows.map((row, index) => {
        const { node, depth, hasChildren } = row
        const id = node.id
        const role = roleMap.get(isRoleBranch(node) ? node.roleId! : (rootRoleId(tree, id) ?? ''))
        const color = role ? ROLE_COLORS[role.color] : ROLE_COLORS.slate
        const isSelected = selectedId === id
        const isEditing = editingId === id
        const done = node.status === 'done'
        const closed = node.status === 'migrated' || node.status === 'dropped'
        const p = progress.get(id)
        const overdue = node.due && !done && node.due < todayString()

        const addBranch = addAfter.get(index)
        return (
          <Fragment key={id}>
            <div
              onMouseDown={(e) => {
                // 点输入框以外的地方 = 选中这一行
                const tag = (e.target as HTMLElement).tagName
                if (tag !== 'INPUT') {
                  e.preventDefault()
                  selectOnly(id)
                }
              }}
              className={`group flex h-8 items-center gap-1.5 rounded-md pr-2 ${
                isSelected && !isEditing ? 'bg-neutral-100 ring-1 ring-neutral-300' : isEditing ? 'bg-neutral-50' : ''
              } ${isRoleBranch(node) ? 'mt-3 first:mt-0' : ''}`}
              style={{ paddingLeft: 4 + depth * 22 }}
            >
              {/* 折叠箭头 */}
              <button
                tabIndex={-1}
                onClick={() => hasChildren && setCollapsed(id, !collapsed.has(id))}
                className={`flex h-4 w-4 shrink-0 items-center justify-center text-[10px] text-neutral-400 ${hasChildren ? 'hover:text-neutral-700' : 'invisible'}`}
              >
                {collapsed.has(id) ? '▶' : '▼'}
              </button>

              {isRoleBranch(node) ? (
                <>
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color.dot }} />
                  <span className="text-sm font-semibold">
                    {role?.name ?? '未知角色'}
                    {role?.deletedAt && <span className="ml-1 font-normal text-neutral-400">（已删除）</span>}
                  </span>
                </>
              ) : (
                <div className={`flex min-w-0 flex-1 items-center gap-1.5 ${done || closed ? 'opacity-40' : ''}`}>
                  {node.isTask ? (
                    <button
                      tabIndex={-1}
                      title="完成（空格）"
                      onClick={() => run(() => toggleDone(id))}
                      className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] text-[9px] leading-none text-white"
                      style={{
                        borderColor: color.dot,
                        backgroundColor: done ? color.dot : 'transparent',
                      }}
                    >
                      {done && '✓'}
                    </button>
                  ) : node.habitPerWeek ? (
                    <span
                      title="习惯"
                      className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[12px] leading-none font-bold"
                      style={{ color: color.dot }}
                    >
                      ↻
                    </span>
                  ) : (
                    <span title="想法" className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color.dot }} />
                    </span>
                  )}
                  <input
                    ref={(el) => {
                      if (el) inputs.current.set(id, el)
                      else inputs.current.delete(id)
                    }}
                    defaultValue={node.title}
                    placeholder={node.isTask ? '任务' : node.habitPerWeek ? '习惯' : '想法'}
                    onChange={(e) => setTitle(id, e.currentTarget.value)}
                    onFocus={() => startEditing(id)}
                    onBlur={() => {
                      // 焦点离开整个大纲时，退出编辑模式
                      setTimeout(() => {
                        if (!containerRef.current?.contains(document.activeElement)) {
                          setEditingId((cur) => (cur === id ? null : cur))
                        }
                      })
                    }}
                    onKeyDown={(e) => onEditKeyDown(e, row)}
                    className={`min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-300 ${done ? 'line-through' : ''}`}
                  />
                </div>
              )}

              {/* 鼠标悬停时显示的按钮：不记快捷键也能用 */}
              {!isRoleBranch(node) && !closed && (
                <div
                  className={`flex shrink-0 items-center gap-1 ${isSelected || isEditing ? 'flex' : 'hidden group-hover:flex'}`}
                >
                  {node.isTask ? (
                    <>
                      <Pill on={node.important} title="重要（I）" onClick={() => run(() => toggleImportant(id))}>
                        重要
                      </Pill>
                      <Pill on={node.urgent} title="紧急（U）" onClick={() => run(() => toggleUrgent(id))}>
                        紧急
                      </Pill>
                      <Pill title="截止日期（D）" onClick={() => setDateId(id)}>
                        日期
                      </Pill>
                      <Pill title="改回想法（T）" onClick={() => run(() => toggleTask(id))}>
                        ×任务
                      </Pill>
                    </>
                  ) : node.habitPerWeek ? (
                    <>
                      <Pill title="每周少一次" onClick={() => run(() => setHabitPerWeek(id, node.habitPerWeek! - 1))}>
                        −
                      </Pill>
                      <span className="text-[11px] text-neutral-500">每周 {node.habitPerWeek} 次</span>
                      <Pill title="每周多一次" onClick={() => run(() => setHabitPerWeek(id, node.habitPerWeek! + 1))}>
                        +
                      </Pill>
                      <Pill
                        title="打卡方式：选项（自己定）/ 餐食（健康餐、放纵餐）/ 投递（数量 + networking）。点一下换下一种"
                        onClick={() => {
                          const i = HABIT_KINDS.indexOf(habitKindOf(node))
                          run(() => setHabitKind(id, HABIT_KINDS[(i + 1) % HABIT_KINDS.length]))
                        }}
                      >
                        ⇄ {HABIT_KIND_LABEL[habitKindOf(node)]}
                      </Pill>
                      {habitKindOf(node) === 'options' && (
                        <Pill title="打卡时可以选的选项，比如健身部位" onClick={() => setOptsId(id)}>
                          编辑
                        </Pill>
                      )}
                      <Pill title="取消习惯（H）" onClick={() => run(() => toggleHabit(id))}>
                        ×习惯
                      </Pill>
                    </>
                  ) : (
                    <>
                      <Pill title="一次性要做完的事（T）" onClick={() => run(() => toggleTask(id))}>
                        设为任务
                      </Pill>
                      <Pill title="每周重复几次的事（H）" onClick={() => run(() => toggleHabit(id))}>
                        设为习惯
                      </Pill>
                    </>
                  )}
                </div>
              )}

              {/* 右侧信息：截止日期、象限、进度 */}
              <div className="ml-auto flex shrink-0 items-center gap-2 text-xs text-neutral-400">
                {node.status === 'migrated' && <span>→ 已带到下月</span>}
                {node.status === 'dropped' && <span>已放下</span>}
                {optsId === id && (
                  <input
                    autoFocus
                    defaultValue={habitOptionsOf(node).join('、')}
                    placeholder="用顿号或空格分开，比如：胸、背、腿"
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') setOptsId(null)
                    }}
                    onBlur={(e) => {
                      const value = e.currentTarget.value
                      setOptsId(null)
                      run(() => setHabitOptions(id, value.split(/[、,，\s]+/)))
                    }}
                    className="w-56 rounded border border-neutral-300 px-1.5 py-0.5 text-xs text-neutral-700"
                  />
                )}
                {dateId === id ? (
                  <input
                    type="date"
                    autoFocus
                    defaultValue={node.due}
                    onFocus={(e) => {
                      try {
                        e.currentTarget.showPicker()
                      } catch {
                        /* 有些浏览器不支持自动弹出，手动点击即可 */
                      }
                    }}
                    onChange={(e) => setDue(id, e.currentTarget.value || undefined)}
                    onBlur={() => setDateId(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault()
                        setDateId(null)
                        selectOnly(id)
                      }
                    }}
                    className="rounded border border-neutral-300 px-1 text-xs text-neutral-700"
                  />
                ) : (
                  node.due &&
                  node.isTask && (
                    <span className={overdue ? 'text-rose-500' : ''} title={overdue ? '已过截止日期' : '截止日期'}>
                      {formatShortDate(node.due)}
                    </span>
                  )
                )}
                {node.isTask && !isRoleBranch(node) && <QuadrantBadge q={quadrantOf(node)} faded={done || closed} />}
                {node.habitPerWeek && habitStats?.get(id) && (
                  <HabitProgress stat={habitStats.get(id)!} color={color.dot} faded={closed} />
                )}
                {p && p.total > 0 && (
                  <Bar done={p.done} total={p.total} color={color.dot} label={`${p.done}/${p.total}`} />
                )}
              </div>
            </div>
            {addBranch && (
              <button
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addUnder(addBranch)}
                className="flex h-7 w-full items-center gap-1.5 rounded-md text-left text-sm text-neutral-300 hover:bg-neutral-50 hover:text-neutral-600"
                style={{ paddingLeft: 4 + 22 + 20 }}
              >
                + 写点什么…
              </button>
            )}
          </Fragment>
        )
      })}

      {message && <p className="mt-3 text-sm text-rose-600">{message}</p>}
    </div>
  )
}

function Pill({
  on,
  title,
  onClick,
  children,
}: {
  on?: boolean
  title: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      tabIndex={-1}
      title={title}
      onMouseDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onClick={onClick}
      className={`rounded px-1.5 py-0.5 text-[11px] leading-none ${
        on
          ? 'bg-neutral-800 text-white'
          : 'border border-neutral-200 text-neutral-500 hover:border-neutral-400 hover:text-neutral-800'
      }`}
    >
      {children}
    </button>
  )
}

/** 进度条 + 数字：父节点看子任务完成了多少 */
function Bar({
  done,
  total,
  color,
  label,
  title,
}: {
  done: number
  total: number
  color: string
  label: string
  title?: string
}) {
  const full = done >= total
  return (
    <span className="flex items-center gap-1.5" title={title}>
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-neutral-200">
        <span
          className="block h-full rounded-full"
          style={{ width: `${Math.min(100, (done / total) * 100)}%`, backgroundColor: full ? '#10b981' : color }}
        />
      </span>
      <span className={`tabular-nums ${full ? 'text-emerald-600' : ''}`}>
        {full ? '✓ ' : ''}
        {label}
      </span>
    </span>
  )
}

/** 习惯：本周进度条 + 本月次数 */
function HabitProgress({ stat, color, faded }: { stat: HabitStat; color: string; faded: boolean }) {
  return (
    <span className={`flex items-center gap-2 ${faded ? 'opacity-40' : ''}`}>
      <Bar
        done={stat.week}
        total={stat.perWeek}
        color={color}
        label={`本周 ${stat.week}/${stat.perWeek}`}
        title="本周（周一到周日）完成次数 / 每周目标"
      />
      <span className="tabular-nums" title="这个月完成次数 / 大约目标">
        本月 {stat.month}/{stat.monthTarget}
      </span>
    </span>
  )
}
