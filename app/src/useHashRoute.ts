import { useEffect, useState } from 'react'

/**
 * 极简路由：用网址里 # 后面的部分记住当前页面（比如 #/week）。
 * 刷新后仍停留在同一页。页面少，不需要引入路由库。
 */
export const PAGES = ['today', 'week', 'month', 'journal', 'inbox', 'settings', 'review'] as const
export type PageKey = (typeof PAGES)[number]

function read(): PageKey {
  const key = location.hash.replace('#/', '').split('?')[0]
  return (PAGES as readonly string[]).includes(key) ? (key as PageKey) : 'today'
}

export function useHashRoute(): [PageKey, (p: PageKey) => void] {
  const [page, setPage] = useState<PageKey>(read)
  useEffect(() => {
    const onChange = () => setPage(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return [page, (p) => (location.hash = `/${p}`)]
}

/** 读取网址 # 后面的参数，比如 #/review?from=2026-11 里的 from */
export function hashParam(name: string): string | null {
  const query = location.hash.split('?')[1] ?? ''
  return new URLSearchParams(query).get(name)
}
