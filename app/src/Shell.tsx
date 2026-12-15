import { ROLE_COLORS } from './data/colors'
import { useActiveRoles, useInboxItems } from './data/queries'
import { QuickCapture } from './components/QuickCapture'
import { InboxPage } from './pages/InboxPage'
import { JournalPage } from './pages/JournalPage'
import { MonthPage } from './pages/MonthPage'
import { ReviewPage } from './pages/ReviewPage'
import { SettingsPage } from './pages/SettingsPage'
import { TodayPage } from './pages/TodayPage'
import { WeekPage } from './pages/WeekPage'
import { type PageKey, useHashRoute } from './useHashRoute'

const NAV: Array<{ key: PageKey; icon: string; label: string }> = [
  { key: 'today', icon: '📅', label: '今天' },
  { key: 'week', icon: '📆', label: '本周' },
  { key: 'month', icon: '🧠', label: '本月' },
  { key: 'journal', icon: '📔', label: '日记' },
  { key: 'inbox', icon: '📥', label: '收集箱' },
]

/** 应用外框：左侧边栏 + 右侧页面 */
export function Shell() {
  const [page, go] = useHashRoute()
  const roles = useActiveRoles()
  const inbox = useInboxItems()

  return (
    <div className="flex h-full">
      <aside className="flex w-52 shrink-0 flex-col border-r border-neutral-200 bg-neutral-50 px-3 py-4">
        <div className="mb-6 px-2 text-sm font-semibold tracking-tight">Personal Mind Space</div>

        <nav className="space-y-0.5">
          {NAV.map((item) => (
            <NavItem key={item.key} active={page === item.key} onClick={() => go(item.key)}>
              <span className="w-5">{item.icon}</span>
              {item.label}
              {item.key === 'inbox' && !!inbox?.length && (
                <span className="ml-auto rounded-full bg-neutral-200 px-1.5 text-[11px] text-neutral-600">{inbox.length}</span>
              )}
            </NavItem>
          ))}
        </nav>

        {/* 角色一览：让颜色和角色的对应关系一直可见 */}
        <div className="mt-8 px-2">
          <div className="mb-2 text-xs text-neutral-400">角色</div>
          <ul className="space-y-1.5">
            {roles?.map((r) => (
              <li key={r.id} className="flex items-center gap-2 text-xs text-neutral-600">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ROLE_COLORS[r.color].dot }} />
                {r.name}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-auto">
          <NavItem active={page === 'settings'} onClick={() => go('settings')}>
            <span className="w-5">⚙️</span>
            设置
          </NavItem>
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-auto">
        <Page page={page} />
      </main>
      <QuickCapture />
    </div>
  )
}

function Page({ page }: { page: PageKey }) {
  switch (page) {
    case 'today':
      return <TodayPage />
    case 'week':
      return <WeekPage />
    case 'month':
      return <MonthPage />
    case 'journal':
      return <JournalPage />
    case 'inbox':
      return <InboxPage />
    case 'settings':
      return <SettingsPage />
    case 'review':
      return <ReviewPage />
  }
}

function NavItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
        active ? 'bg-white font-medium text-neutral-900 shadow-sm' : 'text-neutral-600 hover:bg-neutral-100'
      }`}
    >
      {children}
    </button>
  )
}
