import { useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSSE } from '../hooks/useSSE'
import { getStreamUrl } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { GenerationSteps } from '../components/GenerationSteps'

export function GeneratingPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const { messages, isDone, error, previewUrl } = useSSE(
    id ? getStreamUrl(id) : null
  )

  useEffect(() => {
    if (isDone && previewUrl && id) {
      const timer = setTimeout(() => {
        navigate(`/projects/${id}/preview`)
      }, 1500)
      return () => clearTimeout(timer)
    }
  }, [isDone, previewUrl, id, navigate])

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {isDone ? '✅ 生成完成' : error ? '⚠️ 生成失败' : '🔄 正在生成你的页面...'}
          </h1>
          {!isDone && !error && (
            <p className="text-sm text-zinc-500">Agent 正在工作中，请稍候</p>
          )}
        </div>

        <GenerationSteps messages={messages} isDone={isDone} error={error} />

        {/* Log area */}
        <div className="max-w-lg mx-auto mt-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 max-h-48 overflow-y-auto">
            {messages.flatMap(m => m.logs || []).map((log, i) => (
              <p key={i} className="text-xs text-zinc-500 font-mono">{log}</p>
            ))}
          </div>
        </div>

        {isDone && previewUrl && (
          <div className="text-center">
            <button
              onClick={() => navigate(`/projects/${id}/preview`)}
              className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium hover:bg-zinc-200 transition-colors"
            >
              查看预览
            </button>
          </div>
        )}

        {error && (
          <div className="text-center">
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 border border-zinc-700 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              返回首页
            </button>
          </div>
        )}
      </main>
    </>
  )
}
