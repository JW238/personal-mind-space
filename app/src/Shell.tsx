import { useEffect } from 'react'
import { QuickCapture } from './components/QuickCapture'
import { Home } from './pages/Home'
import { InboxPage } from './pages/InboxPage'
import { ReviewPage } from './pages/ReviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { useHashRoute } from './useHashRoute'

/** 应用外框：一个主界面；设置、收集箱、月末回顾作为弹窗盖在上面 */
export function Shell() {
  const [page, go] = useHashRoute()
  const close = () => go('home')

  useEffect(() => {
    if (page === 'home') return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="h-full">
      <Home />
      {page !== 'home' && (
        <div
          className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/30 py-10"
          onClick={close}
        >
          <div
            className="relative w-full max-w-3xl rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={close}
              title="关闭（Esc）"
              className="absolute top-4 right-4 z-10 rounded px-2 text-xl leading-none text-neutral-400 hover:bg-neutral-100"
            >
              ×
            </button>
            {page === 'settings' && <SettingsPage />}
            {page === 'inbox' && <InboxPage />}
            {page === 'review' && <ReviewPage />}
          </div>
        </div>
      )}
      <QuickCapture />
    </div>
  )
}
