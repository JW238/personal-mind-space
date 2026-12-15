import { DataSettings } from '../components/DataSettings'
import { RoleEditor } from '../components/RoleEditor'
import { useSettings } from '../data/queries'
import { setMission } from '../ops/settings'

export function SettingsPage() {
  const settings = useSettings()
  if (!settings) return null

  return (
    <div className="mx-auto max-w-xl space-y-10 px-8 py-10">
      <h1 className="text-xl font-semibold">设置</h1>

      <section>
        <h2 className="text-sm font-medium">角色</h2>
        <p className="mt-1 mb-3 text-xs text-neutral-500">
          最多 7 个。思维导图的一级分支就是角色，子节点会继承它的颜色。
        </p>
        <RoleEditor />
      </section>

      <section>
        <h2 className="text-sm font-medium">个人使命（可选）</h2>
        <p className="mt-1 mb-3 text-xs text-neutral-500">
          会显示在"本周"页面顶部，提醒自己这些事是为了什么。
        </p>
        <textarea
          defaultValue={settings.mission}
          onBlur={(e) => setMission(e.currentTarget.value)}
          rows={4}
          placeholder="比如：成为一个身体健康、持续学习、让家人安心的人。"
          className="w-full resize-none rounded-lg border border-neutral-200 p-3 text-sm outline-none focus:border-neutral-400"
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium">数据与备份</h2>
        <DataSettings />
      </section>
    </div>
  )
}
