const EXAMPLES = [
  {
    title: '爆款决策看板',
    prompt: '帮我做一个服装品牌爆款基因分析看板。左侧商品池展示5×2商品卡片，中间是基因链路分析，右侧是仿真顾客原声，风格参考金融交易看板',
  },
  {
    title: '库存分析报表',
    prompt: '帮我做一个库存周转分析报表。顶部是核心指标卡片，中间是品类库存明细表格，底部是库存预警列表',
  },
  {
    title: '顾客洞察面板',
    prompt: '帮我做一个仿真顾客洞察面板。顶部筛选条件，左侧是顾客标签分布，中间是顾客原声流，右侧是洞察建议',
  },
]

interface Props {
  onSelect: (prompt: string) => void
}

export function ExampleCards({ onSelect }: Props) {
  return (
    <div className="grid grid-cols-3 gap-3 max-w-2xl mx-auto">
      {EXAMPLES.map((ex) => (
        <button
          key={ex.title}
          onClick={() => onSelect(ex.prompt)}
          className="text-left p-4 bg-zinc-900 border border-zinc-800 rounded-xl
                     hover:border-zinc-600 transition-colors group"
        >
          <div className="text-sm font-medium text-zinc-200 group-hover:text-zinc-100">
            {ex.title}
          </div>
          <div className="text-xs text-zinc-500 mt-1 line-clamp-2">
            {ex.prompt.slice(0, 60)}...
          </div>
        </button>
      ))}
    </div>
  )
}
