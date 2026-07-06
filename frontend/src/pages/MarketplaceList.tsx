import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { deleteMarketplaceItem, listMarketplaceItems, type MarketplaceItem } from '../lib/api'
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
  const [deleteTarget, setDeleteTarget] = useState<MarketplaceItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    setLoading(true)
    listMarketplaceItems({ type: type || undefined, search: search || undefined, sort: 'installs' })
      .then(setItems)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [type, search])

  async function handleDeleteConfirm() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteMarketplaceItem(deleteTarget.id)
      setItems(prev => prev.filter(item => item.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (e: any) {
      alert(e.message || '删除失败')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="min-h-screen bg-white">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-6 py-12 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">
              {type ? TYPE_LABELS[type] + ' 市场' : '搜索结果'}
            </h1>
            {search && <p className="text-sm text-zinc-500 mt-1">搜索: "{search}"，{items.length} 个结果</p>}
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
                onDelete={type === 'template' ? setDeleteTarget : undefined}
              />
            ))}
          </div>
        )}
      </main>
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => !deleting && setDeleteTarget(null)} />
          <div className="relative w-[360px] rounded-xl border border-zinc-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-zinc-900">彻底删除模板？</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              删除后模板会从市场中物理移除，不能从当前列表恢复。
            </p>
            <div className="mt-5 rounded-lg bg-zinc-50 px-3 py-2 text-sm font-medium text-zinc-700">
              {deleteTarget.name}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-sm font-medium text-zinc-500 hover:text-zinc-800 disabled:opacity-50"
              >
                取消
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
