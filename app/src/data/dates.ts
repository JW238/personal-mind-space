/** 日期工具。月份统一用 "2026-12" 这种字符串表示，方便比较和做索引。 */

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function currentYearMonth(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** shiftYearMonth("2026-12", 1) → "2027-01" */
export function shiftYearMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  return currentYearMonth(new Date(y, m - 1 + delta, 1))
}

export function formatYearMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${y}年${m}月`
}

export function todayString(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "2026-12-20" → "12/20" */
export function formatShortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number)
  return `${m}/${d}`
}

/** "2026-12-15" → 本地时间的 Date 对象（避免时区导致差一天） */
export function parseDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(date: string, n: number): string {
  const d = parseDate(date)
  d.setDate(d.getDate() + n)
  return todayString(d)
}

/** 这一周的周一（柯维的周计划从周一开始算） */
export function weekStartOf(date: string): string {
  const d = parseDate(date)
  const offset = (d.getDay() + 6) % 7 // 周一=0 … 周日=6
  return addDays(date, -offset)
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** "2026-12-15" → "12月15日 周二" */
export function formatDayCN(date: string): string {
  const d = parseDate(date)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`
}

/** "2026-12-14" → "12月14日 – 12月20日" */
export function formatWeekRange(weekStart: string): string {
  const a = parseDate(weekStart)
  const b = parseDate(addDays(weekStart, 6))
  return `${a.getMonth() + 1}月${a.getDate()}日 – ${b.getMonth() + 1}月${b.getDate()}日`
}

export function yearMonthOf(date: string): string {
  return date.slice(0, 7)
}

/** 两个日期相差几天（b − a） */
export function diffDays(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000)
}

/** 某个月的所有日期 */
export function monthDates(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number)
  const n = new Date(y, m, 0).getDate()
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)
}

/** 周一到周日的单字："一" … "日" */
export function weekdayShort(date: string): string {
  return '日一二三四五六'[parseDate(date).getDay()]
}
