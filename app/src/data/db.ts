import Dexie, { type EntityTable } from 'dexie'
import type { Day, MetaRecord, MindNode, Month, Role, Settings, WeekPlan } from './types'

/**
 * 本地数据库（浏览器 IndexedDB，通过 Dexie 操作）。
 *
 * 规则：页面组件可以"读"这里的数据，但"写"必须通过 src/ops/ 里的函数。
 * 这样所有修改都有统一入口，以后做撤销、AI、同步都只需要改 ops 层。
 */
export const db = new Dexie('personal-mind-space') as Dexie & {
  roles: EntityTable<Role, 'id'>
  months: EntityTable<Month, 'id'>
  nodes: EntityTable<MindNode, 'id'>
  weekPlans: EntityTable<WeekPlan, 'id'>
  days: EntityTable<Day, 'id'>
  settings: EntityTable<Settings, 'id'>
  meta: EntityTable<MetaRecord, 'key'>
}

// 第一个字符串是主键，后面是"索引"：只有需要按它查询的字段才建索引。
// & 表示唯一（比如每个月只能有一条 Month）。
// 以后要改结构时，新增 db.version(2)，不要修改 version(1)。
db.version(1).stores({
  roles: 'id, order',
  months: 'id, &yearMonth',
  nodes: 'id, monthId, parentId, status',
  weekPlans: 'id, &weekStart',
  days: 'id, &date',
  settings: 'id',
})

// 第 2 版：新增 meta 表，存放备份设置。旧数据会自动保留。
db.version(2).stores({
  meta: 'key',
})

export const SETTINGS_ID = 'settings'

/**
 * 数据库第一次被创建时运行一次（之后永远不会再运行）。
 * 在这里放入默认角色和设置，比在页面里"检查有没有角色再创建"更可靠，
 * 不会因为页面渲染两次而创建出两套角色。
 */
db.on('populate', (tx) => {
  const now = Date.now()
  const defaults: Array<Pick<Role, 'name' | 'color'>> = [
    { name: '学生', color: 'violet' },
    { name: '职业起步者', color: 'yellow' },
    { name: '儿女', color: 'emerald' },
    { name: '朋友 / 伴侣', color: 'orange' },
    { name: '自我', color: 'sky' },
  ]
  tx.table('roles').bulkAdd(
    defaults.map((r, i) => ({
      ...r,
      id: crypto.randomUUID(),
      order: i,
      archived: false,
      createdAt: now,
      updatedAt: now,
    })),
  )
  tx.table('settings').add({
    id: SETTINGS_ID,
    mission: '',
    onboarded: false,
    createdAt: now,
    updatedAt: now,
  })
})

/**
 * 请求"持久化存储"：告诉浏览器不要在空间紧张时自动清理这些数据。
 * （PRODUCT.md 第 6 节"数据安全"第 1 层）
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
