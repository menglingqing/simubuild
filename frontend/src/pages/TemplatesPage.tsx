import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { listMarketplaceItems, type MarketplaceItem } from '../lib/api'

function TemplateCard({ item, onOpen }: { item: MarketplaceItem; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item.id)}
      className="flex min-h-[254px] flex-col items-center justify-center rounded-[18px] border border-[#e8e4dc] bg-white px-7 py-6 text-center transition hover:-translate-y-0.5 hover:border-[#ded4c6] hover:shadow-[0_18px_46px_rgba(61,48,30,0.07)] active:translate-y-0"
    >
      <span className="grid h-[68px] w-[68px] place-items-center rounded-[13px] border border-[#eee9e1] bg-white text-[34px] shadow-[0_10px_24px_rgba(61,48,30,0.04)]">
        {item.icon || '📄'}
      </span>
      <h2 className="mt-5 text-[19px] font-medium tracking-[-0.02em] text-[#42403c]">{item.name}</h2>
      <p className="mt-4 line-clamp-3 text-[14px] leading-6 text-[#66615b]">{item.description}</p>
      <div className="mt-5 text-xs font-medium text-[#8b867f]">By PLM</div>
      <span className="mt-4 rounded-[9px] border border-[#e8e4dc] px-4 py-1.5 text-sm font-medium text-[#2b2926] transition hover:bg-[#fbfaf8]">
        查看
      </span>
    </button>
  )
}

export function TemplatesPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<MarketplaceItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    listMarketplaceItems({ type: 'template', sort: 'installs' })
      .then(setItems)
      .catch(() => setError('模板加载失败，请稍后重试'))
      .finally(() => setLoading(false))
  }, [])

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return items
    return items.filter(item =>
      `${item.name} ${item.description} ${item.tags.join(' ')}`.toLowerCase().includes(keyword),
    )
  }, [items, search])

  return (
    <div className="mx-auto max-w-[1180px] px-7 py-7">
      <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#1f1e1b]">模板</h1>

      <label className="mt-6 flex h-11 items-center gap-3 rounded-full border border-[#e8e4dc] bg-white px-4 text-[#64615c]">
        <Search size={18} strokeWidth={2} />
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-[#2b2926] outline-none placeholder:text-[#b9b2aa]"
          placeholder="Search templates"
          aria-label="Search templates"
        />
      </label>

      {loading ? (
        <section className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="min-h-[254px] rounded-[18px] border border-[#e8e4dc] bg-white p-7">
              <div className="mx-auto h-[68px] w-[68px] rounded-[13px] bg-[#f4f2ee]" />
              <div className="mx-auto mt-6 h-5 w-1/2 rounded bg-[#f4f2ee]" />
              <div className="mx-auto mt-5 h-4 w-4/5 rounded bg-[#f4f2ee]" />
              <div className="mx-auto mt-3 h-4 w-3/5 rounded bg-[#f4f2ee]" />
            </div>
          ))}
        </section>
      ) : error ? (
        <section className="mt-7 rounded-[18px] border border-[#ead7d2] bg-white p-8 text-sm text-[#9a4b42]">
          {error}
        </section>
      ) : filteredItems.length === 0 ? (
        <section className="mt-7 rounded-[18px] border border-[#e8e4dc] bg-white p-8 text-sm text-[#77716a]">
          暂无模板
        </section>
      ) : (
        <section className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map(item => (
            <TemplateCard key={item.id} item={item} onOpen={id => navigate(`/marketplace/detail/${id}`)} />
          ))}
        </section>
      )}
    </div>
  )
}
