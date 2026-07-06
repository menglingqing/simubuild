import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUp,
  ClipboardList,
  Database,
  Gem,
  Mic,
  PenLine,
  ScanSearch,
  Sparkles,
  Target,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { createProject, listDatasets, listMarketplaceItems, type Dataset, type MarketplaceItem } from '../lib/api'
import fashionStudioBg from '../assets/plm-fashion-studio-bg.png'

const SERVICES: Array<{ icon: LucideIcon; label: string }> = [
  { icon: Sparkles, label: '新品值不值得做' },
  { icon: ClipboardList, label: '为什么卖不动' },
  { icon: TrendingUp, label: '爆款能否复用' },
  { icon: Target, label: '客群到底是谁' },
  { icon: Gem, label: '价格带怎么定' },
  { icon: PenLine, label: '竞品机会在哪' },
]

const SERVICE_PROMPTS: Record<string, string> = {
  新品值不值得做: '我想判断一个服装新品方向是否值得做。请帮我从目标客群、穿着场景、品类机会、价格带、核心卖点和开发优先级来分析。',
  为什么卖不动: '我想分析一款服装为什么有兴趣但转化不理想。请帮我判断问题可能出在客群匹配、穿着场景、价格带、卖点表达、竞品替代还是上市节奏。',
  爆款能否复用: '我想复盘一个服装爆款还能不能在下一季继续复用。请帮我判断它的爆款原因、可复用元素、过季风险、客群变化和下一季调整方向。',
  客群到底是谁: '我想明确某个服装品类的目标客群到底是谁。请帮我拆解她们的年龄阶段、生活方式、穿着场景、审美偏好、价格敏感度和购买决策因素。',
  价格带怎么定: '我想判断一款服装应该放在哪个价格带。请帮我分析目标客群的价格接受度、竞品价格锚点、品质感知、利润空间和可能的转化风险。',
  竞品机会在哪: '我想分析服装竞品款式，找到我们可以切入的机会。请帮我对比竞品定位、款式结构、面料细节、价格带、用户评价、卖点表达和差异化机会。',
}

const QUICK_TEMPLATE_DISPLAYS: Array<{
  icon: LucideIcon
  title: string
  desc: string
  prompt: string
}> = [
  {
    icon: Sparkles,
    title: '新品企划模板',
    desc: '新品开发判断与企划路径',
    prompt: '我想做一份服装新品企划咨询。请基于我描述的新品方向，帮我判断目标客群、穿着场景、品类机会、价格带、核心卖点、开发优先级和上市验证方式。',
  },
  {
    icon: TrendingUp,
    title: '爆款复盘模板',
    desc: '爆款共性与复用方向',
    prompt: '我想复盘一个服装爆款。请基于我描述的爆款情况，帮我分析爆款原因、目标客群、穿着场景、价格带、卖点表达、生命周期和下一季可复用策略。',
  },
  {
    icon: ScanSearch,
    title: '竞品款式分析',
    desc: '竞品卖点与机会缺口',
    prompt: '我想分析服装竞品款式，找到我们可以切入的机会。请帮我对比竞品定位、款式结构、面料细节、价格带、用户评价、卖点表达和差异化机会。',
  },
]

function getQuickTemplateDisplay(index: number) {
  return QUICK_TEMPLATE_DISPLAYS[index % QUICK_TEMPLATE_DISPLAYS.length]
}

export function HomePage() {
  const navigate = useNavigate()
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [quickTemplates, setQuickTemplates] = useState<MarketplaceItem[]>([])
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [selectedDatasetId, setSelectedDatasetId] = useState('')

  useEffect(() => {
    listMarketplaceItems({ type: 'template', sort: 'installs' })
      .then(items => setQuickTemplates(items.slice(0, 3)))
      .catch(() => setQuickTemplates([]))
    listDatasets()
      .then(items => setDatasets(items))
      .catch(() => setDatasets([]))
  }, [])

  function handleTemplatePrompt(index: number) {
    setPrompt(getQuickTemplateDisplay(index).prompt)
  }

  async function handleGenerate() {
    const requestPrompt = prompt.trim()
    if (requestPrompt.length < 5) return
    setLoading(true)
    try {
      const { project_id } = await createProject(requestPrompt, selectedDatasetId)
      navigate(`/projects/${project_id}/workspace`)
    } catch {
      alert('创建失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-full overflow-hidden bg-[#f6f0e6]">
      <img
        src={fashionStudioBg}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(250,244,235,0.18),rgba(255,252,246,0.34)_42%,rgba(246,238,226,0.12))]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_55%_42%,rgba(255,255,255,0.44),rgba(255,255,255,0.08)_42%,rgba(214,195,164,0.2)_100%)]" />

      <section className="relative z-10 mx-auto flex min-h-screen max-w-[1260px] flex-col items-center justify-center px-8 pb-16 pt-8">
        <div className="w-full max-w-[980px] rounded-[22px] border border-white/70 bg-white/80 px-11 py-12 shadow-[0_34px_90px_rgba(61,48,30,0.18)] backdrop-blur-2xl">
          <div className="text-center">
            <h1 className="text-[42px] font-semibold leading-[1.12] tracking-[-0.06em] text-[#191815]">
              今天想研究什么？
            </h1>
            <p className="mt-4 text-[17px] leading-7 tracking-[-0.01em] text-[#77716a]">
              告诉 PLM 你的目标，我们来拆解路径
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-[15px] border border-[#d8d1c7] bg-white/72 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
            <textarea
              value={prompt}
              onChange={event => setPrompt(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  handleGenerate()
                }
              }}
              placeholder="Ask PLM"
              rows={4}
              className="block min-h-[104px] w-full resize-none bg-transparent px-6 py-5 text-[17px] leading-7 text-[#24221f] outline-none placeholder:text-[#b9b2aa]"
            />

            <div className="flex items-center justify-end gap-3 px-4 pb-4">
              <button
                type="button"
                className="grid h-11 w-11 place-items-center rounded-full border border-[#ded7cc] bg-white/70 text-[#625d55] shadow-[0_10px_24px_rgba(61,48,30,0.06)] transition hover:bg-white hover:text-[#25221e] active:scale-[0.98]"
                aria-label="语音输入"
              >
                <Mic size={19} strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="grid h-11 w-11 place-items-center rounded-full bg-[#7f8060] text-[22px] text-white shadow-[0_12px_28px_rgba(74,75,50,0.2)] transition hover:bg-[#5f6045] disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="开始咨询"
              >
                {loading ? <ScanSearch size={19} className="animate-pulse" /> : <ArrowUp size={21} strokeWidth={2.1} />}
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {SERVICES.map(({ icon: Icon, label }) => (
              <button
                key={label}
                type="button"
                onClick={() => setPrompt(SERVICE_PROMPTS[label])}
                className="flex h-10 items-center gap-2 rounded-[11px] border border-[#ded7cc] bg-white/76 px-4 text-[14px] font-medium tracking-[-0.01em] text-[#4f4a43] transition hover:border-[#d7b36c] hover:bg-[#fff3d9] hover:text-[#3c321d] hover:shadow-[0_8px_20px_rgba(187,131,29,0.08)] active:scale-[0.99]"
              >
                <Icon size={16} strokeWidth={1.9} className="text-[#7b7b5b]" />
                {label}
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center justify-center gap-3 text-sm">
            <span className="inline-flex items-center gap-2 text-[#6f695f]">
              <Database size={16} className="text-[#7b7b5b]" />
              业务数据
            </span>
            <select
              value={selectedDatasetId}
              onChange={event => setSelectedDatasetId(event.target.value)}
              className="h-9 max-w-[360px] rounded-[9px] border border-[#ded7cc] bg-white/78 px-3 text-sm font-medium text-[#4f4a43] outline-none transition hover:border-[#d7b36c] focus:border-[#caa24d]"
            >
              <option value="">未选择，使用仿真顾客咨询</option>
              {datasets.map(dataset => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.name}（{dataset.table_count}张表）
                </option>
              ))}
            </select>
          </div>
        </div>

        {quickTemplates.length > 0 && (
          <div className="mt-8 grid w-full max-w-[980px] grid-cols-3 gap-3">
            {quickTemplates.map((template, index) => {
              const display = getQuickTemplateDisplay(index)
              const TemplateIcon = display.icon
              return (
            <button
              key={template.id}
              type="button"
              onClick={() => handleTemplatePrompt(index)}
              className="group flex min-h-[132px] items-center gap-5 rounded-[16px] border border-white/72 bg-white/76 p-6 text-left shadow-[0_18px_50px_rgba(61,48,30,0.12)] backdrop-blur-2xl transition hover:-translate-y-0.5 hover:bg-white"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[13px] bg-[#f1eee7] text-[24px] text-[#727257]">
                <TemplateIcon size={23} strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold tracking-[-0.03em] text-[#24221f]">{display.title}</span>
                <span className="mt-2 block line-clamp-1 text-[13px] leading-5 text-[#7c766e]">{display.desc}</span>
              </span>
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#efede8] text-[18px] text-[#5d574e] transition group-hover:bg-[#24221f] group-hover:text-white">
                <ArrowRight size={17} strokeWidth={1.9} />
              </span>
            </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
