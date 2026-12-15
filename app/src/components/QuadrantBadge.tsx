import { type Quadrant, QUADRANT_NAME } from '../data/derive'

/**
 * 象限角标。按"不用颜色表示象限"的规则，只用深浅区分：
 * ① 实心深色（最该先做）→ ② 深色描边 → ③④ 浅灰。
 */
const BADGE_STYLE: Record<Quadrant, string> = {
  1: 'bg-neutral-800 text-white border-neutral-800',
  2: 'border-neutral-700 text-neutral-700',
  3: 'border-neutral-300 text-neutral-400',
  4: 'border-neutral-200 text-neutral-300',
}

export function QuadrantBadge({ q, faded = false }: { q: Quadrant; faded?: boolean }) {
  return (
    <span
      title={QUADRANT_NAME[q]}
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[11px] font-medium ${BADGE_STYLE[q]} ${faded ? 'opacity-30' : ''}`}
    >
      {q}
    </span>
  )
}
