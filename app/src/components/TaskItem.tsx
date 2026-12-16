import { ROLE_COLORS } from '../data/colors'
import { formatShortDate, todayString } from '../data/dates'
import { quadrantOf } from '../data/derive'
import type { MindNode, Role } from '../data/types'
import { toggleDone } from '../ops/nodes'
import { QuadrantBadge } from './QuadrantBadge'

/**
 * 一行任务：勾选框（角色颜色）+ 标题 + 截止日期 + 象限角标。
 * 四象限、本周、今天这几个页面共用，保证任务在哪里看起来都一样。
 * children 放在最右侧，用于各页面自己的按钮。
 */
export function TaskItem({
  node,
  role,
  showBadge = true,
  readOnly = false,
  children,
  className = '',
}: {
  node: MindNode
  role?: Role
  showBadge?: boolean
  /** 只展示、不能勾选（比如放在挑选列表里时） */
  readOnly?: boolean
  children?: React.ReactNode
  className?: string
}) {
  const color = ROLE_COLORS[role?.color ?? 'slate']
  const done = node.status === 'done'
  const overdue = node.due && !done && node.due < todayString()

  return (
    <div className={`group flex min-h-8 items-center gap-2 ${className}`}>
      {readOnly ? (
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color.dot }} />
      ) : (
        <button
          title={done ? '标记为未完成' : '标记完成'}
          onClick={(e) => {
            e.stopPropagation()
            toggleDone(node.id)
          }}
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] text-[10px] leading-none text-white"
          style={{ borderColor: color.dot, backgroundColor: done ? color.dot : 'transparent' }}
        >
          {done && '✓'}
        </button>
      )}
      <span
        className={`min-w-0 flex-1 truncate text-sm ${done ? 'text-neutral-400 line-through' : ''}`}
        title={node.title}
      >
        {node.title || <span className="text-neutral-300">未命名任务</span>}
      </span>
      {node.due && (
        <span className={`shrink-0 text-xs ${overdue ? 'text-rose-500' : 'text-neutral-400'}`}>
          {formatShortDate(node.due)}
        </span>
      )}
      {showBadge && <QuadrantBadge q={quadrantOf(node)} faded={done} />}
      {children}
    </div>
  )
}
