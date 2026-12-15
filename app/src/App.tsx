import { useEffect } from 'react'
import { requestPersistentStorage } from './data/db'
import { useSettings } from './data/queries'
import { startAutoBackup } from './ops/backup'
import { Onboarding } from './pages/Onboarding'
import { Shell } from './Shell'

export default function App() {
  const settings = useSettings()

  useEffect(() => {
    requestPersistentStorage()
    return startAutoBackup()
  }, [])

  if (!settings) return null // 数据库加载中（通常只有几毫秒）
  if (!settings.onboarded) return <Onboarding />
  return <Shell />
}
