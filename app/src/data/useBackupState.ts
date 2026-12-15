import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { type FolderStatus, folderStatus } from '../ops/backup'
import { db } from './db'

/** 备份状态：文件夹权限、上次备份 / 导出时间。meta 表变化时自动刷新 */
export function useBackupState() {
  const meta = useLiveQuery(async () => new Map((await db.meta.toArray()).map((m) => [m.key, m.value])))
  const [status, setStatus] = useState<FolderStatus | undefined>()

  useEffect(() => {
    folderStatus().then(setStatus)
  }, [meta])

  if (!meta || !status) return undefined
  return {
    status,
    folderName: meta.get('backupDirName') as string | undefined,
    lastBackupAt: meta.get('lastBackupAt') as number | undefined,
    lastExportAt: meta.get('lastExportAt') as number | undefined,
    refresh: () => folderStatus().then(setStatus),
  }
}

export function daysSince(ts: number | undefined): number | null {
  return ts ? Math.floor((Date.now() - ts) / 86_400_000) : null
}

export function formatTime(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
