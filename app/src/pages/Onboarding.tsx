import { RoleEditor } from '../components/RoleEditor'
import { completeOnboarding } from '../ops/settings'

/** 首次打开时的设置：确认自己的角色 */
export function Onboarding() {
  return (
    <div className="flex min-h-full items-center justify-center bg-neutral-50 p-6">
      <div className="w-full max-w-md">
        <h1 className="text-2xl font-semibold">欢迎 👋</h1>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">
          先确定你生活中的几个<strong>角色</strong>。每周计划时，你会问自己：
          "作为这个角色，这周最重要的事是什么？"
        </p>
        <p className="mt-1 text-sm text-neutral-500">
          下面是推荐的起点，可以改名、换颜色、删减。之后也能在"设置"里修改。
        </p>

        <div className="mt-6">
          <RoleEditor />
        </div>

        <button
          onClick={() => completeOnboarding()}
          className="mt-6 w-full rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white hover:bg-neutral-700"
        >
          开始使用
        </button>
      </div>
    </div>
  )
}
