import { useEffect, useState } from 'react'
import { listMarketplaceItems, type MarketplaceItem } from '../lib/api'

const TABS = ['全部', '行业 Agent', '报告模板', '顾客池', '数据连接器', '分析模型']

type CapabilityCard = {
  category: string
  title: string
  desc: string
  tags: string[]
  source?: 'marketplace' | 'preset'
  status?: string
}

const CAPABILITIES: CapabilityCard[] = [
  {
    category: '行业 Agent',
    title: '服装趋势研究员',
    desc: '将趋势资料、评论语料和商品数据转为款式、色彩、版型与卖点假设。',
    tags: ['趋势', '款式', '企划'],
  },
  {
    category: '仿真顾客池',
    title: '轻熟通勤女性样本库',
    desc: '覆盖质感通勤、显瘦优先、理性复购与内容种草等典型人群。',
    tags: ['28-40', '通勤', '中高客单'],
  },
  {
    category: '报告模板',
    title: '新品机会研究报告',
    desc: '包含执行摘要、方法、样本、洞察、建议、风险和仿真人原声。',
    tags: ['PDF', 'Word', '可追问'],
  },
  {
    category: '分析模型',
    title: '购买阻力归因',
    desc: '把不购买原因拆成价格、信任、场景、版型、面料和品牌表达。',
    tags: ['阻力', '转化', '证据链'],
  },
  {
    category: '数据连接器',
    title: '第三方聚合报表导入',
    desc: '支持千瓜、蝉妈妈、生意参谋等导出表的字段映射与脱敏标签化。',
    tags: ['合规', '聚合', 'CSV'],
  },
  {
    category: '营销 Agent',
    title: '卖点表达测试员',
    desc: '模拟不同人群对标题、主图文案、直播话术和小红书笔记角度的反馈。',
    tags: ['卖点', '文案', '内容平台'],
  },
]

function categoryFromType(item: MarketplaceItem) {
  if (item.type === 'persona_pool') return '顾客池'
  if (item.type === 'template') return '报告模板'
  if (item.type === 'agent') return '行业 Agent'
  return '分析模型'
}

function normalizeMarketplaceItem(item: MarketplaceItem): CapabilityCard {
  return {
    category: categoryFromType(item),
    title: item.name,
    desc: item.description,
    tags: item.tags?.length ? item.tags : [item.type === 'template' ? '研报模板' : '能力'],
    source: 'marketplace',
    status: item.schema?.status,
  }
}

export function MarketplacePage() {
  const [activeTab, setActiveTab] = useState('全部')
  const [search, setSearch] = useState('')
  const [publishedItems, setPublishedItems] = useState<CapabilityCard[]>([])

  useEffect(() => {
    listMarketplaceItems({ sort: 'newest' })
      .then(items => setPublishedItems(items.map(normalizeMarketplaceItem)))
      .catch(() => setPublishedItems([]))
  }, [])

  const capabilities = [...publishedItems, ...CAPABILITIES]

  const filtered = capabilities.filter(item => {
    const matchTab = activeTab === '全部' || item.category === activeTab
    const q = search.trim().toLowerCase()
    const matchSearch = !q || [item.category, item.title, item.desc, ...item.tags].join(' ').toLowerCase().includes(q)
    return matchTab && matchSearch
  })

  return (
    <div className="min-h-full bg-[#fbfaf7]">
      <main className="mx-auto max-w-6xl px-8 py-9">
        <section className="mb-9 grid grid-cols-[minmax(0,1fr)_360px] items-end gap-8">
          <div>
            <div className="mb-3 text-xs font-extrabold uppercase tracking-[0.12em] text-[#0b7d70]">
              Research Capability Marketplace
            </div>
            <h1 className="mb-4 text-[34px] font-extrabold leading-tight text-[#152033]">为服装调研装配专业能力</h1>
            <p className="max-w-3xl text-sm leading-7 text-slate-600">
              选择行业 Agent、报告模板、分析模型、仿真顾客池和数据连接器，把一次研究从“生成内容”升级为可复核的商业调研流程。
            </p>
          </div>

          <label className="block rounded-lg border border-[#e1e8f1] bg-white px-4 py-3">
            <span className="sr-only">搜索能力</span>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索：小红书热词、通勤女装、Kano、顾客池"
              className="h-9 w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-500"
            />
          </label>
        </section>

        <div className="mb-5 flex flex-wrap gap-2">
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`h-10 rounded-lg border px-4 text-sm font-extrabold transition-colors ${
                activeTab === tab
                  ? 'border-[#cbdcff] bg-[#eaf1ff] text-[#2457d6]'
                  : 'border-[#e1e8f1] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <section className="grid grid-cols-3 gap-4">
          {filtered.map(item => (
            <article key={`${item.source || 'preset'}-${item.category}-${item.title}`} className="min-h-[170px] rounded-lg border border-[#e1e8f1] bg-white p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="text-xs font-extrabold text-[#0b7d70]">{item.category}</span>
                {item.source === 'marketplace' && (
                  <span className="rounded-full bg-[#eaf1ff] px-2 py-1 text-[11px] font-extrabold text-[#2457d6]">
                    {item.status === 'pending_review' ? '待审核' : '已发布'}
                  </span>
                )}
              </div>
              <h2 className="mb-3 text-lg font-extrabold text-[#152033]">{item.title}</h2>
              <p className="min-h-[42px] text-sm leading-6 text-slate-600">{item.desc}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {item.tags.map(tag => (
                  <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </section>

        <section className="mt-4 grid grid-cols-[1.05fr_0.95fr] gap-4">
          <article className="rounded-lg border border-[#d7e7fb] bg-[#eef6ff] p-5">
            <h2 className="mb-3 text-lg font-extrabold text-[#152033]">推荐组合：通勤新品研究包</h2>
            <p className="mb-4 text-sm leading-6 text-[#52637a]">
              服装趋势研究员 + 轻熟通勤女性样本库 + 新品机会研究报告 + 购买阻力归因，适合快速验证下一季商品企划。
            </p>
            <div className="divide-y divide-[#d7e7fb] text-sm">
              <div className="flex justify-between py-3 text-[#52637a]"><span>预计研究时长</span><b>18-25 分钟</b></div>
              <div className="flex justify-between py-3 text-[#52637a]"><span>建议样本</span><b>12-20 位 PLM</b></div>
              <div className="flex justify-between py-3 text-[#52637a]"><span>输出格式</span><b>报告 + 溯源面板</b></div>
            </div>
          </article>

          <article className="rounded-lg border border-[#e1e8f1] bg-white p-5">
            <h2 className="mb-4 text-base font-extrabold text-[#152033]">能力市场改版重点</h2>
            <ul className="space-y-3 text-sm leading-6 text-slate-600">
              <li className="grid grid-cols-[8px_1fr] gap-3"><span className="mt-2 h-2 w-2 rounded-full bg-[#0f8f72]" />从“Agent/模板/组件”改为“研究能力组件”。</li>
              <li className="grid grid-cols-[8px_1fr] gap-3"><span className="mt-2 h-2 w-2 rounded-full bg-[#0f8f72]" />突出顾客池、合规数据、报告模板和分析模型。</li>
              <li className="grid grid-cols-[8px_1fr] gap-3"><span className="mt-2 h-2 w-2 rounded-full bg-[#0f8f72]" />每张卡片说明适用研究场景，而不是安装量优先。</li>
            </ul>
          </article>
        </section>
      </main>
    </div>
  )
}
