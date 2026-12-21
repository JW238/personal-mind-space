import type { MindNode, Role } from './types'

/** 健身的默认选项：习惯名里有"健身 / 训练 / 撸铁 / 锻炼"时自动使用 */
export const FITNESS_OPTIONS = ['核心', '有氧', '胸', '背', '腿', '小肌群']

/** 这个习惯打卡时可以选哪些选项（设过就用设的，空数组 = 不要选项） */
export function habitOptionsOf(h: MindNode): string[] {
  if (h.habitOptions) return h.habitOptions
  return /健身|训练|撸铁|锻炼|gym/i.test(h.title) ? FITNESS_OPTIONS : []
}

/** 角色的 emoji 图标：设过就用设的，否则按名称猜 */
export function roleIcon(role: Pick<Role, 'name' | 'icon'>): string {
  if (role.icon) return role.icon
  const n = role.name
  if (/学/.test(n)) return '🎓'
  if (/职|工作|事业/.test(n)) return '💼'
  if (/自我|自己|健康/.test(n)) return '🌱'
  if (/朋友|伴侣|恋/.test(n)) return '❤️'
  if (/儿女|家/.test(n)) return '🏠'
  return n.slice(0, 1)
}
