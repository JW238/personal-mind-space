import { useEffect, useState } from 'react'

/**
 * 极简路由：主界面只有一个；设置、收集箱、月末回顾用 # 网址打开成弹窗（比如 #/settings）。
 * 刷新后仍停留在同一个弹窗。
 */
export const PAGES = ['home', 'inbox', 'settings', 'review'] as const
export type PageKey = (typeof PAGES)[number]

function read(): PageKey {
  const key = location.hash.replace('#/', '').split('?')[0]
  return (PAGES as readonly string[]).includes(key) ? (key as PageKey) : 'home'
}

export function useHashRoute(): [PageKey, (p: PageKey) => void] {
  const [page, setPage] = useState<PageKey>(read)
  useEffect(() => {
    const onChange = () => setPage(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return [page, (p) => (location.hash = p === 'home' ? '/' : `/${p}`)]
}

/** 读取网址 # 后面的参数，比如 #/review?from=2026-11 里的 from */
export function hashParam(name: string): string | null {
  const query = location.hash.split('?')[1] ?? ''
  return new URLSearchParams(query).get(name)
}
