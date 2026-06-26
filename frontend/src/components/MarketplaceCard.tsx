import type { MarketplaceItem } from '../lib/api'

export function MarketplaceCard({ item, onSelect }: {
  item: MarketplaceItem
  onSelect: (id: string) => void
}) {
  const stars = item.rating?.avg || 0
  const count = item.rating?.count || 0

  return (
    <button
      onClick={() => onSelect(item.id)}
      className="text-left p-4 bg-white border border-zinc-200 rounded-xl hover:border-zinc-400 hover:shadow-sm transition-all w-full"
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl">{item.icon || '🧩'}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-800 truncate">{item.name}</div>
          <div className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{item.description}</div>
          <div className="flex items-center gap-3 mt-2 text-xs text-zinc-400">
            <span>{item.author}</span>
            {count > 0 && <span>★ {stars.toFixed(1)} ({count})</span>}
            <span>{item.installs || 0} 安装</span>
          </div>
          {item.tags.length > 0 && (
            <div className="flex gap-1 mt-2">
              {item.tags.slice(0, 3).map(t => (
                <span key={t} className="text-[10px] px-1.5 py-0.5 bg-zinc-100 text-zinc-500 rounded">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </button>
  )
}
