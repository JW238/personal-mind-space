import { useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import { currentYearMonth, formatYearMonth } from '../data/dates'
import { useActiveRoles, useInboxItems } from '../data/queries'
import { setTitle } from '../ops/nodes'
import { capture, deleteInboxItem, fileInboxItem } from '../ops/inbox'

/** 📥 收集箱：先记下来，有空再放进本月的某个角色下 */
export function InboxPage() {
  const items = useInboxItems()
  const roles = useActiveRoles()
  const [text, setText] = useState('')
  const ym = currentYearMonth()

  if (!items || !roles) return null

  return (
    <div className="mx-auto max-w-2xl px-8 py-10">
      <h1 className="text-xl font-semibold">收集箱</h1>
      <p className="mt-1 text-sm text-neutral-500">
        突然想到的事先记在这里，不用马上分类。在任何页面按{' '}
        <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1 text-xs">⌥ N</kbd> 也能快速记录。
      </p>

      <input
        value={text}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && text.trim()) {
            capture(text)
            setText('')
          }
        }}
        placeholder="记下一件事，按 Enter 保存"
        className="mt-6 w-full rounded-lg border border-neutral-200 px-4 py-2.5 text-sm outline-none focus:border-neutral-400"
      />

      <div className="mt-6 space-y-2">
        {items.length === 0 && <p className="py-6 text-center text-sm text-neutral-400">收集箱是空的 ✨</p>}
        {items.map((item) => (
          <div key={item.id} className="group flex items-center gap-3 rounded-lg border border-neutral-200 px-3 py-2">
            <input
              defaultValue={item.title}
              onChange={(e) => setTitle(item.id, e.currentTarget.value)}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
            <span className="text-xs text-neutral-400">放入{formatYearMonth(ym)}：</span>
            <div className="flex gap-1">
              {roles.map((r) => (
                <button
                  key={r.id}
                  title={`放入「${r.name}」`}
                  onClick={() => fileInboxItem(item.id, ym, r.id)}
                  className="flex h-6 items-center gap-1 rounded-full border border-neutral-200 px-2 text-xs text-neutral-600 hover:border-neutral-400"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ROLE_COLORS[r.color].dot }} />
                  {r.name}
                </button>
              ))}
            </div>
            <button
              onClick={() => deleteInboxItem(item.id)}
              title="删除"
              className="text-neutral-300 hover:text-neutral-600"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {items.length > 0 && (
        <p className="mt-3 text-xs text-neutral-400">放入后会成为该角色下的一个任务，可以去"本月"标记紧急 / 重要。</p>
      )}
    </div>
  )
}
