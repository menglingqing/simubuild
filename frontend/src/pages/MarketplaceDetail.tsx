import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getMarketplaceItem, installItem, uninstallItem, type MarketplaceItem } from '../lib/api'
import { AppHeader } from '../components/AppHeader'

export function MarketplaceDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [item, setItem] = useState<MarketplaceItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    if (!id) return
    getMarketplaceItem(id)
      .then(setItem)
      .catch(() => navigate('/marketplace'))
      .finally(() => setLoading(false))
  }, [id, navigate])

  async function handleInstall() {
    if (!id || installing) return
    setInstalling(true)
    try {
      if (installed) {
        await uninstallItem(id)
        setInstalled(false)
      } else {
        await installItem(id)
        setInstalled(true)
      }
    } catch {
      alert('操作失败，请重试')
    }
    setInstalling(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <p className="text-zinc-400">加载中...</p>
      </div>
    )
  }

  if (!item) return null

  return (
    <div className="min-h-screen bg-white">
      <AppHeader />
      <main className="max-w-3xl mx-auto px-6 py-12 space-y-6">
        <button onClick={() => navigate(-1)} className="text-sm text-zinc-400 hover:text-zinc-600">
          ← 返回
        </button>

        <div className="flex items-start gap-4">
          <span className="text-4xl">{item.icon || '🧩'}</span>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-0.5 bg-zinc-100 text-zinc-500 rounded-full">
                {item.type === 'agent' ? 'Agent' : item.type === 'template' ? '模板' : '组件'}
              </span>
              <span className="text-xs text-zinc-400">v{item.version}</span>
            </div>
            <h1 className="text-2xl font-bold text-zinc-900 mt-1">{item.name}</h1>
            <p className="text-sm text-zinc-500 mt-1">{item.author}</p>
          </div>
        </div>

        <p className="text-sm text-zinc-600 leading-relaxed">{item.description}</p>

        <div className="flex items-center gap-6 text-sm text-zinc-500">
          <span>★ {item.rating?.avg?.toFixed(1) || '0.0'} ({item.rating?.count || 0} 评分)</span>
          <span>{item.installs || 0} 次安装</span>
        </div>

        {item.tags.length > 0 && (
          <div className="flex gap-1.5">
            {item.tags.map(t => (
              <span key={t} className="text-xs px-2 py-1 bg-zinc-100 text-zinc-500 rounded-full">{t}</span>
            ))}
          </div>
        )}

        {item.schema && (
          <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4">
            <h3 className="text-xs font-medium text-zinc-500 mb-2">接口定义</h3>
            <div className="text-xs text-zinc-600 space-y-1">
              {item.schema.input_fields?.length > 0 && (
                <p>输入: {item.schema.input_fields.join(', ')}</p>
              )}
              {item.schema.output_fields?.length > 0 && (
                <p>输出: {item.schema.output_fields.join(', ')}</p>
              )}
            </div>
          </div>
        )}

        <button
          onClick={handleInstall}
          disabled={installing}
          className={`px-6 py-2.5 rounded-lg font-medium text-sm transition-colors ${
            installed
              ? 'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100'
              : 'bg-zinc-900 text-white hover:bg-zinc-800'
          } disabled:opacity-50`}
        >
          {installing ? '处理中...' : installed ? '卸载' : '安装'}
        </button>
      </main>
    </div>
  )
}
