import { db } from '../data/db'
import { todayString } from '../data/dates'
import { OpError } from './base'

/**
 * 数据安全（PRODUCT.md 第 6 节）：
 * 1. 持久化存储（db.ts 里的 requestPersistentStorage）
 * 2. 自动备份到用户选择的文件夹：每天一份 JSON，保留最近 30 份
 * 3. 手动导出 / 导入 JSON
 */

const CONTENT_TABLES = ['roles', 'months', 'nodes', 'weekPlans', 'days', 'settings'] as const
type ContentTable = (typeof CONTENT_TABLES)[number]
const KEEP_FILES = 30
const FILE_PREFIX = 'mind-space-'

export interface BackupFile {
  app: 'personal-mind-space'
  version: 1
  exportedAt: string
  data: Record<ContentTable, unknown[]>
}

// ---------- meta：小的键值存储 ----------

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

// ---------- 导出 / 导入 ----------

export async function buildBackup(): Promise<BackupFile> {
  const data = {} as Record<ContentTable, unknown[]>
  await db.transaction(
    'r',
    CONTENT_TABLES.map((t) => db.table(t)),
    async () => {
      for (const t of CONTENT_TABLES) data[t] = await db.table(t).toArray()
    },
  )
  return { app: 'personal-mind-space', version: 1, exportedAt: new Date().toISOString(), data }
}

/** 下载一份 JSON 备份到"下载"文件夹 */
export async function downloadBackup() {
  const json = JSON.stringify(await buildBackup())
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${FILE_PREFIX}${todayString()}.json`
  a.click()
  URL.revokeObjectURL(url)
  await setMeta('lastExportAt', Date.now())
}

/** 从 JSON 文件恢复：会覆盖当前所有数据 */
export async function importBackup(file: File) {
  let parsed: BackupFile
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new OpError('文件不是有效的 JSON')
  }
  if (parsed?.app !== 'personal-mind-space' || !parsed.data) throw new OpError('这不是 Personal Mind Space 的备份文件')
  for (const t of CONTENT_TABLES) {
    if (!Array.isArray(parsed.data[t])) throw new OpError(`备份文件缺少 ${t} 数据`)
  }
  await db.transaction(
    'rw',
    CONTENT_TABLES.map((t) => db.table(t)),
    async () => {
      for (const t of CONTENT_TABLES) {
        await db.table(t).clear()
        await db.table(t).bulkPut(parsed.data[t])
      }
    },
  )
}

// ---------- 自动备份到文件夹（Chrome / Edge） ----------

// 浏览器的文件夹权限 API 还没有进入 TypeScript 的内置类型，这里补上需要的部分
type PermissionMode = { mode: 'readwrite' }
interface DirHandle extends FileSystemDirectoryHandle {
  queryPermission(opts: PermissionMode): Promise<PermissionState>
  requestPermission(opts: PermissionMode): Promise<PermissionState>
}
type PickerWindow = Window & { showDirectoryPicker?: (opts: { mode: 'readwrite'; id?: string }) => Promise<DirHandle> }

export type FolderStatus = 'unsupported' | 'none' | 'granted' | 'needs-permission'

export function folderBackupSupported() {
  return typeof (window as PickerWindow).showDirectoryPicker === 'function'
}

export async function folderStatus(): Promise<FolderStatus> {
  if (!folderBackupSupported()) return 'unsupported'
  const dir = await getMeta<DirHandle>('backupDir')
  if (!dir) return 'none'
  return (await dir.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'granted' : 'needs-permission'
}

/** 让用户选择备份文件夹（必须由点击触发），选好后立即备份一次 */
export async function chooseBackupFolder() {
  const picker = (window as PickerWindow).showDirectoryPicker
  if (!picker) throw new OpError('当前浏览器不支持自动备份到文件夹，请使用 Chrome 或 Edge')
  let dir: DirHandle
  try {
    dir = await picker({ mode: 'readwrite', id: 'mind-space-backup' })
  } catch {
    return // 用户取消
  }
  await setMeta('backupDir', dir)
  await setMeta('backupDirName', dir.name)
  await writeBackupToFolder()
}

/** 浏览器重启后文件夹权限会失效，需要用户点一下重新授权（必须由点击触发） */
export async function regrantFolder() {
  const dir = await getMeta<DirHandle>('backupDir')
  if (!dir) return
  if ((await dir.requestPermission({ mode: 'readwrite' })) === 'granted') await writeBackupToFolder()
}

/** 写入今天的备份文件（同一天重复写入会覆盖），并删除 30 份以前的旧文件。没有权限时返回 false */
export async function writeBackupToFolder(): Promise<boolean> {
  if (!folderBackupSupported()) return false
  const dir = await getMeta<DirHandle>('backupDir')
  if (!dir || (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') return false

  const file = await dir.getFileHandle(`${FILE_PREFIX}${todayString()}.json`, { create: true })
  const writable = await file.createWritable()
  await writable.write(JSON.stringify(await buildBackup()))
  await writable.close()

  const names: string[] = []
  for await (const entry of dir.values()) {
    if (entry.kind === 'file' && entry.name.startsWith(FILE_PREFIX) && entry.name.endsWith('.json'))
      names.push(entry.name)
  }
  names.sort()
  for (const old of names.slice(0, Math.max(0, names.length - KEEP_FILES))) await dir.removeEntry(old)

  await setMeta('lastBackupAt', Date.now())
  return true
}

/** 应用启动后调用：有权限就定时自动备份（每 30 分钟，以及切到别的窗口时） */
export function startAutoBackup(): () => void {
  const run = () => {
    writeBackupToFolder().catch((e) => console.warn('自动备份失败', e))
  }
  run()
  const timer = window.setInterval(run, 30 * 60 * 1000)
  const onHide = () => document.visibilityState === 'hidden' && run()
  document.addEventListener('visibilitychange', onHide)
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onHide)
  }
}
