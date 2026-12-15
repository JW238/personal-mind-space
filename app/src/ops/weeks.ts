import { db } from '../data/db'
import type { ID, WeekPlan } from '../data/types'
import { newRecord, touch } from './base'

/**
 * 周计划只保存节点 ID（大石头 rockIds / 其他 otherIds），不复制任务内容。
 */

async function getOrCreateWeek(weekStart: string): Promise<WeekPlan> {
  const existing = await db.weekPlans.where('weekStart').equals(weekStart).first()
  if (existing) return existing
  const plan: WeekPlan = { ...newRecord(), weekStart, rockIds: [], otherIds: [] }
  await db.weekPlans.add(plan)
  return plan
}

export async function addToWeek(weekStart: string, id: ID, asRock: boolean) {
  await db.transaction('rw', db.weekPlans, async () => {
    const plan = await getOrCreateWeek(weekStart)
    const rockIds = plan.rockIds.filter((x) => x !== id)
    const otherIds = plan.otherIds.filter((x) => x !== id)
    if (asRock) rockIds.push(id)
    else otherIds.push(id)
    await db.weekPlans.update(plan.id, touch({ rockIds, otherIds }))
  })
}

export async function removeFromWeek(weekStart: string, id: ID) {
  await db.transaction('rw', db.weekPlans, async () => {
    const plan = await getOrCreateWeek(weekStart)
    await db.weekPlans.update(
      plan.id,
      touch({ rockIds: plan.rockIds.filter((x) => x !== id), otherIds: plan.otherIds.filter((x) => x !== id) }),
    )
  })
}

/** 在"大石头"和"其他"之间切换 */
export async function toggleRock(weekStart: string, id: ID) {
  await db.transaction('rw', db.weekPlans, async () => {
    const plan = await getOrCreateWeek(weekStart)
    const isRock = plan.rockIds.includes(id)
    await db.weekPlans.update(
      plan.id,
      touch({
        rockIds: isRock ? plan.rockIds.filter((x) => x !== id) : [...plan.rockIds, id],
        otherIds: isRock ? [...plan.otherIds, id] : plan.otherIds.filter((x) => x !== id),
      }),
    )
  })
}
