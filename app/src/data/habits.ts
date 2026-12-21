import type { HabitKind, HabitLog, MindNode, Role } from './types'

/** 健身的默认选项：习惯名里有"健身 / 训练 / 撸铁 / 锻炼"时自动使用 */
export const FITNESS_OPTIONS = ['核心', '有氧', '胸', '背', '腿', '小肌群']

export const HEALTHY_MEAL = '健康餐'
export const CHEAT_MEAL = '放纵餐'
export const MEAL_COLORS: Record<string, string> = { [HEALTHY_MEAL]: '#257de0', [CHEAT_MEAL]: '#ec4647' }

export const HABIT_KINDS: HabitKind[] = ['options', 'meal', 'apply']
export const HABIT_KIND_LABEL: Record<HabitKind, string> = { options: '选项', meal: '餐食', apply: '投递' }

/** 打卡方式：设过就用设的，否则按名称猜。先判断"餐"，因为"健身餐"里也有"健身" */
export function habitKindOf(h: MindNode): HabitKind {
  if (h.habitKind) return h.habitKind
  if (/餐|饮食/.test(h.title)) return 'meal'
  if (/co-?op|投递|投简历|求职|找工作|找实习/i.test(h.title)) return 'apply'
  return 'options'
}

/** 这次打卡算不算进每周目标：放纵餐会记录，但不算完成 */
export function countsTowardGoal(h: MindNode, log: HabitLog | undefined): boolean {
  return !(habitKindOf(h) === 'meal' && log?.tags?.includes(CHEAT_MEAL))
}

/** 一次打卡写成一行字，比如"胸、背：卧推 5 组"；没有内容时是空字符串 */
export function formatHabitLog(log: HabitLog | undefined): string {
  if (!log) return ''
  const head = [...(log.tags ?? []), log.count ? `投递 ${log.count} 份` : '', log.networking ? 'networking' : '']
  return [head.filter(Boolean).join('、'), log.note].filter(Boolean).join('：')
}

/** 这个习惯打卡时可以选哪些选项（设过就用设的，空数组 = 不要选项） */
export function habitOptionsOf(h: MindNode): string[] {
  const kind = habitKindOf(h)
  if (kind === 'meal') return [HEALTHY_MEAL, CHEAT_MEAL]
  if (kind === 'apply') return []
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
