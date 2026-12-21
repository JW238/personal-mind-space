import { useState } from 'react'
import { COLOR_ORDER, MAX_ROLES, ROLE_COLORS } from '../data/colors'
import { useActiveRoles } from '../data/queries'
import type { Role } from '../data/types'
import { OpError } from '../ops/base'
import { addRole, deleteRole, moveRole, renameRole, setRoleColor, setRoleIcon } from '../ops/roles'
import { roleIcon } from '../data/habits'

/**
 * 角色编辑器：首次设置和"设置"页面共用。
 * 组件只负责展示和收集操作，真正的修改都交给 ops/roles.ts。
 */
export function RoleEditor() {
  const roles = useActiveRoles()
  const [error, setError] = useState('')

  // 统一处理操作层的错误：可理解的错误显示出来，其他错误继续抛出
  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
    } catch (e) {
      if (e instanceof OpError) setError(e.message)
      else throw e
    }
  }

  if (!roles) return null

  return (
    <div className="space-y-2">
      {roles.map((role, i) => (
        <RoleRow key={role.id} role={role} isFirst={i === 0} isLast={i === roles.length - 1} run={run} />
      ))}

      <div className="flex items-center justify-between pt-1">
        <button
          onClick={() => run(() => addRole())}
          disabled={roles.length >= MAX_ROLES}
          className="rounded-md px-2 py-1 text-sm text-neutral-600 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
        >
          + 添加角色
        </button>
        <span className="text-xs text-neutral-400">
          {roles.length} / {MAX_ROLES}
        </span>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
    </div>
  )
}

function RoleRow({
  role,
  isFirst,
  isLast,
  run,
}: {
  role: Role
  isFirst: boolean
  isLast: boolean
  run: (action: () => Promise<unknown>) => Promise<void>
}) {
  const [picking, setPicking] = useState(false)
  const color = ROLE_COLORS[role.color]

  return (
    <div className="rounded-lg border border-neutral-200 bg-white">
      <div className="group flex items-center gap-2 px-3 py-2">
        <button
          onClick={() => setPicking((v) => !v)}
          title="更换颜色"
          className="h-4 w-4 shrink-0 rounded-full ring-offset-2 hover:ring-2 hover:ring-neutral-300"
          style={{ backgroundColor: color.dot }}
        />
        <input
          key={'icon' + (role.icon ?? '')}
          defaultValue={roleIcon(role)}
          title="图标：换成任意一个 emoji"
          aria-label="角色图标"
          maxLength={4}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => {
            const v = e.currentTarget.value.trim()
            if (v !== roleIcon(role)) run(() => setRoleIcon(role.id, v))
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="w-8 shrink-0 rounded px-1 py-0.5 text-center text-sm outline-none hover:bg-neutral-50 focus:bg-neutral-100"
        />
        {/* key 包含名称：名称在别处被修改时，输入框会重新读取 */}
        <input
          key={role.name}
          defaultValue={role.name}
          maxLength={12}
          onBlur={(e) => {
            const value = e.currentTarget.value
            if (value.trim() === role.name) return
            const input = e.currentTarget
            run(async () => {
              try {
                await renameRole(role.id, value)
              } catch (err) {
                input.value = role.name // 改名失败时恢复原名
                throw err
              }
            })
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="min-w-0 flex-1 rounded px-1 py-0.5 text-sm outline-none focus:bg-neutral-50"
        />
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label="上移" disabled={isFirst} onClick={() => run(() => moveRole(role.id, -1))}>
            ↑
          </IconButton>
          <IconButton label="下移" disabled={isLast} onClick={() => run(() => moveRole(role.id, 1))}>
            ↓
          </IconButton>
          <IconButton label="删除" onClick={() => run(() => deleteRole(role.id))}>
            ×
          </IconButton>
        </div>
      </div>

      {picking && (
        <div className="flex gap-2 border-t border-neutral-100 px-3 py-2">
          {COLOR_ORDER.map((c) => (
            <button
              key={c}
              title={ROLE_COLORS[c].label}
              onClick={() => {
                setPicking(false)
                run(() => setRoleColor(role.id, c))
              }}
              className={`h-5 w-5 rounded-full ring-offset-2 ${c === role.color ? 'ring-2 ring-neutral-400' : 'hover:ring-2 hover:ring-neutral-200'}`}
              style={{ backgroundColor: ROLE_COLORS[c].dot }}
            />
          ))}
          <span className="ml-auto self-center text-xs text-neutral-400">已被使用的颜色会互换</span>
        </div>
      )}
    </div>
  )
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded text-sm text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
    >
      {children}
    </button>
  )
}
