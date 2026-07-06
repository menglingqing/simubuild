import type { MarketplaceItem } from '../lib/api'

const TYPE_META: Record<string, { label: string; mark: string; tone: string }> = {
  skill: { label: 'Skill', mark: 'Sk', tone: 'bg-slate-950 text-white' },
  agent: { label: 'Agent', mark: 'Ag', tone: 'bg-teal-700 text-white' },
  tool: { label: 'Tool', mark: 'Tl', tone: 'bg-blue-700 text-white' },
  template: { label: '模板', mark: 'Tp', tone: 'bg-orange-800 text-white' },
}

export function MarketplaceCard({ item, onSelect, onDelete }: {
  item: MarketplaceItem
  onSelect: (id: string) => void
  onDelete?: (item: MarketplaceItem) => void
}) {
  const stars = item.rating?.avg || 0
  const count = item.rating?.count || 0
  const meta = TYPE_META[item.type] || { label: item.type, mark: item.type.slice(0, 2).toUpperCase(), tone: 'bg-slate-800 text-white' }

  return (
    <div
      onClick={() => onSelect(item.id)}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') onSelect(item.id)
      }}
      className="group relative w-full cursor-pointer overflow-hidden rounded-[24px] border border-white/80 bg-white p-5 text-left shadow-[0_16px_46px_rgba(15,23,42,.055)] transition-all hover:-translate-y-0.5 hover:shadow-[0_26px_70px_rgba(15,23,42,.10)] focus:outline-none focus:ring-2 focus:ring-slate-950/15 active:translate-y-px"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-slate-300 to-transparent opacity-70" />
      {onDelete && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation()
            onDelete(item)
          }}
          className="absolute right-4 top-4 z-10 rounded-full border border-slate-200 bg-white/90 px-2.5 py-1 text-xs font-bold text-slate-400 shadow-sm transition-colors hover:border-red-100 hover:bg-red-50 hover:text-red-600"
          title="删除模板"
          aria-label={`删除${item.name}`}
        >
          删除
        </button>
      )}
      <div className="flex min-h-[170px] flex-col">
        <div className="flex items-start justify-between gap-5">
          <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-[18px] ${meta.tone} text-sm font-black shadow-[0_14px_34px_rgba(15,23,42,.16)]`}>
            {meta.mark}
          </div>
          <div className="mr-10 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-500">
            {meta.label}
          </div>
        </div>

        <div className="mt-7 min-w-0 flex-1">
          <div className="text-xl font-black leading-tight tracking-[-0.035em] text-slate-950 line-clamp-2">{item.name}</div>
          <div className="mt-3 line-clamp-2 text-sm font-medium leading-6 text-slate-500">{item.description}</div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-400">
          <span className="text-slate-500">{item.author}</span>
          {count > 0 && <span>{stars.toFixed(1)} 分 ({count})</span>}
          <span>{item.installs || 0} 安装</span>
        </div>

        {item.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {item.tags.slice(0, 3).map(t => (
              <span key={t} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="text-xs font-bold text-slate-300">打开详情</span>
          <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-950 text-xs font-black text-white transition-transform group-hover:translate-x-1">
            Go
          </span>
        </div>
      </div>
    </div>
  )
}
