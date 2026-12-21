import { COLOR_ORDER, MAX_ROLES } from '../data/colors'
import { db } from '../data/db'
import type { ID, Role, RoleColor } from '../data/types'
import { newRecord, OpError, touch } from './base'

/**
 * 角色相关的所有修改。页面只调用这些函数，不直接写数据库。
 */

async function activeRoles(): Promise<Role[]> {
  const roles = await db.roles.orderBy('order').toArray()
  return roles.filter((r) => !r.deletedAt && !r.archived)
}

export async function addRole(name = '新角色'): Promise<ID> {
  // transaction：里面的读和写作为一个整体完成，中途不会被别的操作插队
  return db.transaction('rw', db.roles, async () => {
    const roles = await activeRoles()
    if (roles.length >= MAX_ROLES) {
      throw new OpError(`最多 ${MAX_ROLES} 个角色`)
    }
    // 选第一个还没被使用的颜色，保证每个角色颜色不同
    const used = new Set(roles.map((r) => r.color))
    const color = COLOR_ORDER.find((c) => !used.has(c))!
    const order = roles.length ? roles[roles.length - 1].order + 1 : 0
    const role: Role = { ...newRecord(), name, color, order, archived: false }
    await db.roles.add(role)
    return role.id
  })
}

export async function renameRole(id: ID, name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new OpError('角色名称不能为空')
  await db.roles.update(id, touch({ name: trimmed }))
}

export async function setRoleIcon(id: ID, icon: string) {
  await db.roles.update(id, touch({ icon: icon.trim() || undefined }))
}

export async function setRoleColor(id: ID, color: RoleColor) {
  await db.transaction('rw', db.roles, async () => {
    const roles = await activeRoles()
    const taken = roles.find((r) => r.color === color && r.id !== id)
    const self = roles.find((r) => r.id === id)
    if (!self) return
    // 颜色被别的角色占用时，两者交换颜色，而不是报错
    if (taken) await db.roles.update(taken.id, touch({ color: self.color }))
    await db.roles.update(id, touch({ color }))
  })
}

/** 上移（-1）或下移（+1）一位：与相邻角色交换 order */
export async function moveRole(id: ID, direction: -1 | 1) {
  await db.transaction('rw', db.roles, async () => {
    const roles = await activeRoles()
    const i = roles.findIndex((r) => r.id === id)
    const j = i + direction
    if (i < 0 || j < 0 || j >= roles.length) return
    const a = roles[i]
    const b = roles[j]
    await db.roles.update(a.id, touch({ order: b.order }))
    await db.roles.update(b.id, touch({ order: a.order }))
  })
}

/**
 * 删除角色（软删除）。
 * 以后角色下有节点时，这里要改成"归档"而不是删除，避免旧月份的颜色丢失。
 */
export async function deleteRole(id: ID) {
  await db.transaction('rw', db.roles, async () => {
    const roles = await activeRoles()
    if (roles.length <= 1) throw new OpError('至少保留 1 个角色')
    await db.roles.update(id, touch({ deletedAt: Date.now() }))
  })
}
