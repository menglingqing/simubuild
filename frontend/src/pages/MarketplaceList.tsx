import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { listMarketplaceItems, type MarketplaceItem } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { MarketplaceCard } from '../components/MarketplaceCard'

const TYPE_LABELS: Record<string, string> = { skill: 'Skill', agent: 'Agent', tool: 'Tool', template: '模板' }

export function MarketplaceList() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const type = searchParams.get('type') || ''
  const search = searchParams.get('search') || ''
  const [items, setItems] = useState<MarketplaceItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    listMarketplaceItems({ type: type || undefined, search: search || undefined, sort: 'installs' })
      .then(setItems)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [type, search])

  return (
    <div className="min-h-screen bg-white">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">
              {type ? TYPE_LABELS[type] + ' 市场' : '搜索结果'}
            </h1>
            {search && <p className="text-sm text-zinc-500 mt-1">搜索: "{search}" — {items.length} 个结果</p>}
          </div>
          <button onClick={() => navigate('/marketplace')} className="text-sm text-zinc-500 hover:text-zinc-700">
            ← 返回广场
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-zinc-400">加载中...</div>
        ) : items.length === 0 ? (
          <div className="text-center py-12 text-zinc-400">
            <div className="text-4xl mb-3">📭</div>
            <p className="text-sm">暂无内容</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {items.map(item => (
              <MarketplaceCard
                key={item.id}
                item={item}
                onSelect={id => navigate(`/marketplace/detail/${id}`)}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
