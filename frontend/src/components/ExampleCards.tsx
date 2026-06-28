const EXAMPLES = [
  {
    title: '新品机会研究',
    prompt: '研究 2026 夏季轻熟通勤女装新品机会：判断消费者是否接受轻机能面料、短外套套装和 399-699 元价格带。请调用仿真顾客池，输出一份可下钻的 HTML 研报。',
  },
  {
    title: '卖点表达验证',
    prompt: '研究一组轻熟通勤女装商品的卖点表达：比较“显瘦通勤”“轻机能好打理”“高级感套装”三种表达在不同 PLM 人群中的理解、信任和购买阻力。',
  },
  {
    title: '趋势接受度研究',
    prompt: '研究轻熟通勤女性对 2026 夏季女装趋势的接受度：重点分析轻户外、低饱和色、短外套套装、垂感阔腿裤和防晒通勤场景。',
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
          className="text-left p-4 bg-zinc-50 border border-zinc-200 rounded-xl
                     hover:border-zinc-600 transition-colors group"
        >
          <div className="text-sm font-medium text-zinc-800 group-hover:text-zinc-900">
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
