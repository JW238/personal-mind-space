import { useEffect, useRef, useState } from 'react'
import { formatTime, useBackupState } from '../data/useBackupState'
import { OpError } from '../ops/base'
import { chooseBackupFolder, downloadBackup, importBackup, writeBackupToFolder } from '../ops/backup'

/** 设置页里的"数据与备份" */
export function DataSettings() {
  const state = useBackupState()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [message, setMessage] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  async function run(action: () => Promise<unknown>, success?: string) {
    setMessage('')
    try {
      await action()
      if (success) setMessage(success)
      state?.refresh()
    } catch (e) {
      setMessage(e instanceof OpError ? e.message : `出错了：${(e as Error).message}`)
    }
  }

  if (!state) return null
  const btn = 'rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50'

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-neutral-200 p-4">
        <div className="text-sm font-medium">自动备份到文件夹</div>
        {state.status === 'unsupported' ? (
          <p className="mt-1 text-xs text-neutral-500">当前浏览器不支持。请用 Chrome 或 Edge 打开，或定期手动导出。</p>
        ) : (
          <>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">
              每天自动保存一份 JSON，保留最近 30 份。💡 把文件夹选在 iCloud Drive / OneDrive / Dropbox
              里，就有了免费的云端备份。
            </p>
            <div className="mt-3 text-xs text-neutral-600">
              {state.status === 'none' && '还没有设置。'}
              {state.status === 'granted' && `✓ 正在备份到「${state.folderName}」`}
              {state.status === 'needs-permission' && `「${state.folderName}」需要重新授权`}
              {state.lastBackupAt && ` · 上次备份：${formatTime(state.lastBackupAt)}`}
            </div>
            <div className="mt-3 flex gap-2">
              <button className={btn} onClick={() => run(chooseBackupFolder)}>
                {state.status === 'none' ? '选择备份文件夹' : '更换文件夹'}
              </button>
              {state.status === 'granted' && (
                <button className={btn} onClick={() => run(writeBackupToFolder, '✓ 已备份')}>
                  立即备份
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="rounded-lg border border-neutral-200 p-4">
        <div className="text-sm font-medium">导出 / 导入</div>
        <p className="mt-1 text-xs text-neutral-500">
          导出一份完整的 JSON 文件。换电脑或更换网址时，用导入恢复。
          {state.lastExportAt && ` 上次导出：${formatTime(state.lastExportAt)}`}
        </p>
        <div className="mt-3 flex gap-2">
          <button className={btn} onClick={() => run(downloadBackup)}>
            导出 JSON
          </button>
          <button className={btn} onClick={() => fileInput.current?.click()}>
            从 JSON 导入…
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file && confirm('导入会用备份文件覆盖当前的所有数据，确定继续吗？')) {
                run(() => importBackup(file), '✓ 导入完成')
              }
            }}
          />
        </div>
      </div>

      <p className="text-xs text-neutral-400">
        浏览器持久化存储：
        {persisted === null
          ? '未知'
          : persisted
            ? '✓ 已开启（浏览器不会自动清理数据）'
            : '未开启（安装成应用后通常会开启）'}
      </p>
      {message && <p className="text-sm text-neutral-700">{message}</p>}
    </div>
  )
}
