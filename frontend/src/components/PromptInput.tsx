import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { createProject } from '../lib/api'

export function PromptInput({ initialValue = '' }: { initialValue?: string }) {
  const [prompt, setPrompt] = useState(initialValue)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!prompt.trim() || prompt.trim().length < 5) return
    setLoading(true)
    try {
      const { project_id } = await createProject(prompt.trim())
      navigate(`/projects/${project_id}/workspace`)
    } catch (err) {
      alert('创建失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto space-y-4">
      <h1 className="text-3xl font-bold text-center">用一句话生成你的 AI 决策页面</h1>
      <div className="relative">
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              const form = e.currentTarget.form
              if (form) form.requestSubmit()
            }
          }}
          placeholder="例如：帮我做一个服装品牌的仿真顾客决策看板，左边商品池，右边顾客原声"
          rows={3}
          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-4 py-3 text-zinc-900
                     placeholder-zinc-500 resize-none focus:outline-none focus:border-zinc-500
                     transition-colors"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading || prompt.trim().length < 5}
          className="px-6 py-2.5 bg-zinc-900 text-white rounded-lg font-medium
                     hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed
                     transition-all"
        >
          {loading ? '创建中...' : '定制研报'}
        </button>
      </div>
    </form>
  )
}
