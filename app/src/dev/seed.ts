/**
 * 开发用：填入一些示例数据，方便测试。应用本身不会引用这个文件。
 * 在开发模式的浏览器控制台运行：
 *   await (await import('/src/dev/seed.ts')).seed()
 */
import { db } from '../data/db'
import { currentYearMonth } from '../data/dates'
import { createMonth } from '../ops/months'
import { createChild, setQuadrant, setTitle, toggleDone } from '../ops/nodes'
import { completeOnboarding } from '../ops/settings'

export async function seed(ym = currentYearMonth()) {
  await completeOnboarding()
  const monthId = await createMonth(ym)
  const tops = (await db.nodes.where('monthId').equals(monthId).toArray())
    .filter((n) => n.parentId === null)
    .sort((a, b) => a.order - b.order)
  const [student, career, family, friend, self] = tops.map((t) => t.id)

  async function add(parent: string, title: string, urgent: boolean, important: boolean, task = true) {
    const id = await createChild(parent, 'end')
    await setTitle(id, title)
    if (task) await setQuadrant(id, urgent, important)
    return id
  }

  const paper = await add(student, '论文', false, false, false)
  await add(paper, '写第三章', true, true)
  await add(paper, '查资料', false, true)
  const exam = await add(student, '期末考试复习', true, true)
  await add(career, '更新简历', false, true)
  await add(career, '投 3 份实习', true, true)
  await add(career, '回 HR 邮件', true, false)
  await add(family, '周末给爸妈打电话', false, true)
  const dinner = await add(friend, '约老王吃饭', false, true)
  await add(self, '健身 3 次', false, true)
  await add(self, '背单词', false, true)
  await add(self, '整理桌面', false, false)
  await add(self, '要不要换个城市？', false, false, false)
  await toggleDone(exam)
  await toggleDone(dinner)
  return monthId
}

/** 清空所有数据，回到首次打开的状态 */
export async function reset() {
  localStorage.clear()
  db.close()
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('personal-mind-space')
    req.onsuccess = req.onblocked = resolve
  })
  location.hash = ''
  location.reload()
}
