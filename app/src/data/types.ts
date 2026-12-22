/**
 * 数据模型：对应 PRODUCT.md 第 4 节。
 *
 * 所有记录都有 id / createdAt / updatedAt，删除时只写 deletedAt（软删除）。
 * 这些字段现在看起来多余，但以后接入云同步时，就靠它们判断"哪条更新"。
 */

export type ID = string

export interface BaseRecord {
  id: ID
  createdAt: number // 毫秒时间戳
  updatedAt: number
  deletedAt?: number // 有值 = 已删除
}

/** 角色颜色的代号，具体色值见 colors.ts */
export type RoleColor = 'violet' | 'yellow' | 'emerald' | 'orange' | 'sky' | 'rose' | 'slate'

/** 角色：跨月份长期存在，最多 7 个（未归档） */
export interface Role extends BaseRecord {
  name: string
  color: RoleColor
  icon?: string // emoji 图标；没有就按名称猜一个（见 roleIcon）
  order: number
  archived: boolean
}

/** 月份：每月一张图 */
export interface Month extends BaseRecord {
  yearMonth: string // "2026-12"
  title: string
}

export type NodeStatus = 'open' | 'done' | 'migrated' | 'dropped'

/**
 * 节点：整个应用的核心。
 * 大纲 / 四象限 / 本周 / 今天，看的都是这张表。
 * （不叫 Node 是为了避免和浏览器自带的 DOM Node 重名）
 */
export interface MindNode extends BaseRecord {
  monthId: ID
  parentId: ID | null // null = 月份的一级分支，或收集箱里的条目
  order: number
  title: string
  note?: string
  roleId?: ID // 只有一级分支填写；子节点向上查找继承
  isTask: boolean // false = 想法（或习惯）
  habitPerWeek?: number // 有值 = 习惯：每周目标次数（1–7）。习惯不是任务，不进四象限
  habitKind?: HabitKind // 打卡方式；没设过时按名称猜（见 habitKindOf）
  habitOptions?: string[] // 习惯打卡时可选的选项（比如健身部位）；没设过时按名称给默认值（见 habitOptionsOf）
  urgent: boolean
  important: boolean
  status: NodeStatus
  doneAt?: number
  start?: string // 排进时间线的开始日期；没有 = 还没排
  due?: string // "2026-12-20"，排期后也是时间线上线段的结束日期
  carriedFrom?: ID // 从上个月哪个节点迁移来
  inInbox?: boolean
}

/** 周计划：只存节点 ID，不复制节点 */
export interface WeekPlan extends BaseRecord {
  weekStart: string // 周一的日期 "2026-12-14"
  rockIds: ID[] // 大石头
  otherIds: ID[]
}

/** 每日记录 */
export interface Day extends BaseRecord {
  date: string // "2026-12-15"
  focusIds: ID[] // 今日聚焦，最多 3 个
  habitIds?: ID[] // 这一天打了勾的习惯
  habitLogs?: Record<ID, HabitLog> // 打卡时选的选项和写的话（按习惯 id）
  journal?: unknown // TipTap 编辑器的文档 JSON
  journalText?: string // 日记的纯文本版本，用于判断"写没写"、以后做搜索
  revision?: unknown // 优化版本（右栏），格式同 journal
  revisionText?: string // 优化版本的纯文本
}

/** 一次习惯打卡的记录 */
export interface HabitLog {
  tags?: string[]
  note?: string
  count?: number // 投递类：这天投了几份
  networking?: boolean // 投递类：这天有没有 networking
}

/** 打卡方式：options = 选项 + 文字；meal = 健康餐 / 放纵餐；apply = 投递数量 + networking */
export type HabitKind = 'options' | 'meal' | 'apply'

/** 全局设置：整个数据库只有一条，id 固定为 "settings" */
export interface Settings extends BaseRecord {
  mission: string // 个人使命
  onboarded: boolean // 是否完成了首次设置
}

/** 杂项键值（备份文件夹、上次备份时间等），不属于"内容"，不会被导出 */
export interface MetaRecord {
  key: string
  value: unknown
}
