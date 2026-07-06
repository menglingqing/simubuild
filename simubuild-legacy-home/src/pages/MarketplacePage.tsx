import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { listMarketplaceItems, type MarketplaceItem } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { MarketplaceCard } from '../components/MarketplaceCard'

const CATEGORIES = [
  { type: 'skill', label: 'Skill', desc: '顾问工作流技能', icon: '🎯', count: 0 },
  { type: 'agent', label: 'Agent', desc: '可插拔的 AI Agent', icon: '🧠', count: 0 },
  { type: 'tool', label: 'Tool', desc: '可调用的工具', icon: '🔧', count: 0 },
  { type: 'template', label: '模板', desc: '页面 & 报告模板', icon: '📄', count: 0 },
]

export function MarketplacePage() {
  const navigate = useNavigate()
  const [featured, setFeatured] = useState<MarketplaceItem[]>([])
  const [search, setSearch] = useState('')

  useEffect(() => {
    listMarketplaceItems({ sort: 'installs' }).then(setFeatured).catch(() => {})
  }, [])

  const handleSearch = () => {
    if (search.trim()) {
      navigate(`/marketplace/list?search=${encodeURIComponent(search)}`)
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-8">
        <div className="text-center space-y-3">
          <h1 className="text-3xl font-bold text-zinc-900">SimuBuild 广场</h1>
          <p className="text-sm text-zinc-500">发现 Agent、模板和组件，扩展你的 AI 应用生成能力</p>
        </div>

        {/* Search */}
        <form
          onSubmit={e => { e.preventDefault(); handleSearch() }}
          className="max-w-xl mx-auto"
        >
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="搜索 Agent、模板、组件..."
            className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 text-sm text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </form>

        {/* Categories */}
        <div className="grid grid-cols-3 gap-4">
          {CATEGORIES.map(cat => (
            <button
              key={cat.type}
              onClick={() => navigate(`/marketplace/list?type=${cat.type}`)}
              className="p-5 bg-zinc-50 border border-zinc-200 rounded-xl hover:border-zinc-400 hover:shadow-sm transition-all text-left"
            >
              <div className="text-2xl mb-2">{cat.icon}</div>
              <div className="text-sm font-medium text-zinc-800">{cat.label}</div>
              <div className="text-xs text-zinc-500 mt-1">{cat.desc}</div>
            </button>
          ))}
        </div>

        {/* Featured */}
        {featured.length > 0 && (
          <section>
            <h2 className="text-sm font-medium text-zinc-500 mb-3">热门推荐</h2>
            <div className="grid grid-cols-2 gap-3">
              {featured.slice(0, 6).map(item => (
                <MarketplaceCard
                  key={item.id}
                  item={item}
                  onSelect={id => navigate(`/marketplace/detail/${id}`)}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
