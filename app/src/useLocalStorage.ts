import { useState } from 'react'

/**
 * 像 useState 一样用，但值会保存在浏览器里，刷新后还在。
 * 只用来保存"界面偏好"（比如折叠了哪些节点），真正的数据放在数据库里。
 */
export function useLocalStorage<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  return [
    value,
    (v: T) => {
      setValue(v)
      localStorage.setItem(key, JSON.stringify(v))
    },
  ]
}
