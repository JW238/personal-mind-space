import { useEffect, useState } from 'react'
import { capture } from '../ops/inbox'

/**
 * 快速记录：在任何页面按 ⌥N（Windows 上是 Alt+N）弹出，输入一行按 Enter 存进收集箱。
 * （⌘⇧N 会被浏览器用来打开无痕窗口，所以用 ⌥N）
 */
export function QuickCapture() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 用 e.code 判断按键位置：Mac 上 ⌥N 产生的字符不是 "n"
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyN') {
        e.preventDefault()
        setOpen(true)
        setSaved(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 pt-[20vh]"
      onMouseDown={() => setOpen(false)}
    >
      <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-2 text-xs text-neutral-400">记到收集箱</div>
        <input
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.currentTarget.value)
            setSaved(false)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape') setOpen(false)
            if (e.key === 'Enter' && text.trim()) {
              capture(text)
              setText('')
              setSaved(true)
            }
          }}
          placeholder="想到什么就写下来"
          className="w-full text-base outline-none"
        />
        <div className="mt-3 text-xs text-neutral-400">
          {saved ? '✓ 已保存，可以继续输入，按 Esc 关闭' : 'Enter 保存 · Esc 关闭'}
        </div>
      </div>
    </div>
  )
}
