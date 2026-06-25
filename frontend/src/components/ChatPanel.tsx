import { useState, useRef, useEffect, type FormEvent } from 'react'
import { submitModification } from '../lib/api'

interface Message {
  role: 'user' | 'agent'
  content: string
}

interface Props {
  projectId: string
  onPreviewUrlChange: (url: string) => void
}

export function ChatPanel({ projectId, onPreviewUrlChange }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [modifying, setModifying] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!input.trim() || modifying) return

    const feedback = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: feedback }])
    setModifying(true)

    try {
      const result = await submitModification(projectId, feedback)
      setModifying(false)

      if (result.error) {
        setMessages(prev => [...prev, { role: 'agent', content: `修改失败：${result.error}` }])
      } else {
        setMessages(prev => [...prev, { role: 'agent', content: '已完成修改，预览已更新' }])
        if (result.preview_url) {
          // Force iframe refresh by appending timestamp
          onPreviewUrlChange(result.preview_url + '?t=' + Date.now())
        }
      }
    } catch {
      setMessages(prev => [...prev, { role: 'agent', content: '修改失败，请重试' }])
      setModifying(false)
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-sm text-zinc-500 text-center py-8">
            在下方输入修改意见，AI 将实时修改页面代码
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`text-sm ${msg.role === 'user' ? 'text-zinc-200' : 'text-zinc-400'}`}>
            <span className="text-xs text-zinc-600 mr-2">
              {msg.role === 'user' ? '你' : 'AI'}
            </span>
            {msg.content}
          </div>
        ))}
        {modifying && (
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <div className="w-3 h-3 border border-zinc-600 border-t-zinc-300 rounded-full animate-spin" />
            修改中...
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-zinc-800 p-4">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="输入修改意见，例如：把商品列表改成5列卡片..."
          disabled={modifying}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm
                     text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-500
                     disabled:opacity-50"
        />
      </form>
    </div>
  )
}
