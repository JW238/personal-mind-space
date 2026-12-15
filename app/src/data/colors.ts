import type { RoleColor } from './types'

/**
 * 角色调色板：7 种颜色对应最多 7 个角色，每个角色颜色都不同。
 * dot = 主色（圆点、方块），soft = 浅底色，text = 在浅底色上的文字颜色。
 *
 * 为什么用色值而不是 Tailwind 类名？
 * 颜色是运行时由数据决定的，Tailwind 只能识别写死在代码里的类名，
 * 所以这里用 style={{ backgroundColor: ... }} 的方式。
 */
export const ROLE_COLORS: Record<RoleColor, { label: string; dot: string; soft: string; text: string }> = {
  violet: { label: '紫', dot: '#8b5cf6', soft: '#ede9fe', text: '#5b21b6' },
  yellow: { label: '黄', dot: '#eab308', soft: '#fef9c3', text: '#854d0e' },
  emerald: { label: '绿', dot: '#10b981', soft: '#d1fae5', text: '#065f46' },
  orange: { label: '橙', dot: '#f97316', soft: '#ffedd5', text: '#9a3412' },
  sky: { label: '蓝', dot: '#0ea5e9', soft: '#e0f2fe', text: '#075985' },
  rose: { label: '红', dot: '#f43f5e', soft: '#ffe4e6', text: '#9f1239' },
  slate: { label: '灰', dot: '#64748b', soft: '#f1f5f9', text: '#334155' },
}

export const COLOR_ORDER: RoleColor[] = ['violet', 'yellow', 'emerald', 'orange', 'sky', 'rose', 'slate']

export const MAX_ROLES = COLOR_ORDER.length
