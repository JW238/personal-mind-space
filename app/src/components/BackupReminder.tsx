import { useAllMonths } from '../data/queries'
import { daysSince, useBackupState } from '../data/useBackupState'
import { downloadBackup, regrantFolder } from '../ops/backup'

/**
 * 备份提醒：
 * - 设置了自动备份但浏览器重启后权限失效 → 提示点一下恢复（今天页面、本周页面都显示）
 * - 没有设置自动备份，且超过 7 天没导出 → 周计划时提醒一次（只在本周页面显示）
 */
export function BackupReminder({ weekly = true }: { weekly?: boolean }) {
  const state = useBackupState()
  const months = useAllMonths()
  if (!state || !months) return null

  if (state.status === 'needs-permission') {
    return (
      <Banner>
        <span className="flex-1">自动备份已暂停（浏览器重启后需要重新授权）。</span>
        <button
          onClick={() => regrantFolder().then(state.refresh)}
          className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
        >
          恢复自动备份
        </button>
      </Banner>
    )
  }

  const days = daysSince(state.lastExportAt)
  if (weekly && state.status !== 'granted' && months.length > 0 && (days === null || days >= 7)) {
    return (
      <Banner>
        <span className="flex-1">
          {days === null ? '还没有备份过数据。' : `已经 ${days} 天没有备份了。`}数据只存在这台电脑的浏览器里。
        </span>
        <button
          onClick={() => downloadBackup()}
          className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
        >
          导出备份
        </button>
        <a href="#/settings" className="text-xs text-amber-900 underline">
          设置自动备份
        </a>
      </Banner>
    )
  }
  return null
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      💾 {children}
    </div>
  )
}
