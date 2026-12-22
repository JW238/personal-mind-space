import Mention from '@tiptap/extension-mention'
import { Placeholder } from '@tiptap/extensions'
import { EditorContent, ReactRenderer, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type { SuggestionKeyDownProps, SuggestionProps } from '@tiptap/suggestion'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ROLE_COLORS } from '../data/colors'
import type { RoleColor } from '../data/types'

/** @ 提及时可选的任务 */
export interface MentionItem {
  id: string
  label: string
  color: RoleColor
  done: boolean
}

/**
 * 日记编辑器：自由长文 + 输入 @ 提到某件任务。
 * 停止输入 0.5 秒后自动保存；切换日期或离开页面时也会立即保存。
 * 原稿和优化版本各用一个，存到哪里由 onSave 决定。
 */
export function JournalEditor({
  label,
  onSave,
  initialContent,
  mentionItems,
  placeholder = '今天过得怎么样？输入 @ 可以提到某件任务',
}: {
  label: string
  onSave: (doc: unknown, text: string) => void
  initialContent: unknown
  mentionItems: MentionItem[]
  placeholder?: string
}) {
  // 编辑器只创建一次，所以用 ref 让它总能拿到最新的任务列表
  const itemsRef = useRef(mentionItems)
  useEffect(() => {
    itemsRef.current = mentionItems
  }, [mentionItems])
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef<(() => void) | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Placeholder.configure({ placeholder }),
      Mention.configure({
        HTMLAttributes: { class: 'mention' },
        renderText: ({ node }) => `@${node.attrs.label}`,
        renderHTML: ({ node, options }) => ['span', options.HTMLAttributes, `@${node.attrs.label}`],
        suggestion: {
          char: '@',
          items: ({ query }) =>
            itemsRef.current.filter((t) => t.label.toLowerCase().includes(query.toLowerCase())).slice(0, 8),
          render: renderSuggestionPopup,
        },
      }),
    ],
    editorProps: { attributes: { 'aria-label': label } },
    content: (initialContent as object) ?? '',
    onUpdate: ({ editor }) => {
      // 防抖：连续打字时不每个字都写数据库
      pending.current = () => onSave(editor.getJSON(), editor.getText())
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(flush, 500)
    },
  })

  function flush() {
    window.clearTimeout(timer.current)
    pending.current?.()
    pending.current = null
  }

  // 组件卸载（离开页面、切换日期）时，把还没保存的内容立刻保存
  useEffect(() => {
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  return <EditorContent editor={editor} className="journal flex flex-1 flex-col" />
}

// ---------- @ 提及的弹出列表 ----------

interface ListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean
}

const MentionList = forwardRef<ListHandle, SuggestionProps<MentionItem>>(function MentionList(props, ref) {
  const [index, setIndex] = useState(0)
  useEffect(() => setIndex(0), [props.items])

  const choose = (i: number) => {
    const item = props.items[i]
    if (item) props.command({ id: item.id, label: item.label })
  }

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (event.isComposing) return false // 中文输入法选字时不拦截
      if (event.key === 'ArrowDown') {
        setIndex((i) => (i + 1) % Math.max(props.items.length, 1))
        return true
      }
      if (event.key === 'ArrowUp') {
        setIndex((i) => (i - 1 + props.items.length) % Math.max(props.items.length, 1))
        return true
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        choose(index)
        return props.items.length > 0
      }
      return false
    },
  }))

  return (
    <div className="w-64 overflow-hidden rounded-lg border border-neutral-200 bg-white py-1 text-sm shadow-lg">
      {props.items.length === 0 ? (
        <div className="px-3 py-1.5 text-xs text-neutral-400">没有匹配的任务</div>
      ) : (
        props.items.map((item, i) => (
          <button
            key={item.id}
            onMouseDown={(e) => {
              e.preventDefault()
              choose(i)
            }}
            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${i === index ? 'bg-neutral-100' : ''}`}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: ROLE_COLORS[item.color].dot }} />
            <span className={`truncate ${item.done ? 'text-neutral-400 line-through' : ''}`}>{item.label}</span>
          </button>
        ))
      )}
    </div>
  )
})

function renderSuggestionPopup() {
  let renderer: ReactRenderer<ListHandle, SuggestionProps<MentionItem>> | null = null

  const place = (props: SuggestionProps<MentionItem>) => {
    const rect = props.clientRect?.()
    if (!renderer || !rect) return
    const el = renderer.element as HTMLElement
    // 靠近窗口右边时往左挪，避免弹出列表（宽 256px）被切掉
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - 264))
    Object.assign(el.style, { position: 'fixed', zIndex: '50', top: `${rect.bottom + 6}px`, left: `${left}px` })
  }

  return {
    onStart: (props: SuggestionProps<MentionItem>) => {
      renderer = new ReactRenderer(MentionList, { props, editor: props.editor })
      document.body.appendChild(renderer.element)
      place(props)
    },
    onUpdate: (props: SuggestionProps<MentionItem>) => {
      renderer?.updateProps(props)
      place(props)
    },
    onKeyDown: ({ event }: SuggestionKeyDownProps) => {
      if (event.key === 'Escape') {
        renderer?.element.remove()
        return true
      }
      return renderer?.ref?.onKeyDown(event) ?? false
    },
    onExit: () => {
      renderer?.element.remove()
      renderer?.destroy()
      renderer = null
    },
  }
}
