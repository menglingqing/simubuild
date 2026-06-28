import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  createResearchProject,
  listProjects,
  deleteProject,
  listDataSources,
  uploadDataSource,
  deleteDataSource,
  listSimuPlans,
  listPersonaPools,
  type Project,
  type DataSource,
  type SimuPlan,
  type PersonaPool,
} from '../lib/api'
import { useEffect } from 'react'

const QUICK_STARTS = [
  {
    accent: '#0b7d70',
    title: '新品机会研究',
    question: '下一季该推什么款、价格带和卖点？',
    output: '机会判断 · PLM 访谈 · 商品企划建议',
    prompt: '研究 2026 夏季轻熟通勤女装新品机会：判断消费者是否接受轻机能面料、短外套套装和 399-699 元价格带。请调用仿真顾客池，输出一份可下钻的 HTML 研报，包含执行摘要、研究方法、PLM 样本、关键洞察、产品设计方向、营销表达建议、风险与证据来源。',
    tags: ['企划', '趋势', '价格带'],
  },
  {
    accent: '#3f73ff',
    title: '卖点表达验证',
    question: '同一件商品，怎么说才更容易被理解和购买？',
    output: '标题测试 · 内容平台语气 · 购买阻力',
    prompt: '研究一组轻熟通勤女装商品的卖点表达：比较“显瘦通勤”“轻机能好打理”“高级感套装”三种表达在不同 PLM 人群中的理解、信任和购买阻力。请输出可交互 HTML 研报，包含仿真访谈原声、表达优先级、平台文案建议和风险提示。',
    tags: ['文案', '小红书', '转化'],
  },
  {
    accent: '#c17b12',
    title: '趋势接受度研究',
    question: '流行趋势是真需求，还是只适合种草？',
    output: '趋势假设 · 场景匹配 · 接受度分层',
    prompt: '研究轻熟通勤女性对 2026 夏季女装趋势的接受度：重点分析轻户外、低饱和色、短外套套装、垂感阔腿裤和防晒通勤场景。请用 PLM 仿真顾客池完成访谈，输出可下钻 HTML 研报，区分可立即企划、需要教育和不建议跟进的趋势。',
    tags: ['趋势', '场景', 'PLM'],
  },
]

const STREAM_ITEMS = [
  { time: '19:02', text: '北区A3店：短外套试穿 +3，爆款机信号增强' },
  { time: '19:05', text: '南区B2店：高意向未成交 +2，承接风险信号上升' },
  { time: '19:09', text: '会员触达：晚间邀约打开率 41%，复购窗口信号增强' },
  { time: '19:12', text: '北区A1店：半裙连带成交 +1，套装信号增强' },
  { time: '19:12', text: '北区A1店：织褶M柱实冷%，基款信号增强' },
  { time: '19:23', text: '直播间：爆款连衣裙点击率 +12%，热度上升' },
  { time: '19:20', text: '北区A2店：新客占比 28%，拉新良好' },
  { time: '19:27', text: '南区B3店：退货率异常波动，建议效率关注' },
  { time: '19:31', text: '北区A6店：会员复购率 +6%，客粘性提升' },
]

export function HomePage() {
  const navigate = useNavigate()
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deletingLoading, setDeletingLoading] = useState(false)
  const [showDsModal, setShowDsModal] = useState(false)
  const [dataSources, setDataSources] = useState<DataSource[]>([])
  const [selectedDs, setSelectedDs] = useState<DataSource | null>(null)
  const [dsUploading, setDsUploading] = useState(false)
  const [showSimuModal, setShowSimuModal] = useState(false)
  const [simuPlans, setSimuPlans] = useState<SimuPlan[]>([])
  const [personaPools, setPersonaPools] = useState<PersonaPool[]>([])
  const [selectedPlan, setSelectedPlan] = useState<SimuPlan | null>(null)
  const [selectedPoolIds, setSelectedPoolIds] = useState<string[]>(['pool_commuter_mature_women'])
  const [sampleSize, setSampleSize] = useState(12)
  const [interviewDepth, setInterviewDepth] = useState('标准深访')

  useEffect(() => {
    listProjects().then(setProjects).catch(() => {}).finally(() => setProjectsLoading(false))
  }, [])

  useEffect(() => {
    Promise.all([listSimuPlans(), listPersonaPools()])
      .then(([planResult, poolResult]) => {
        setSimuPlans(planResult.plans)
        const current = planResult.plans.find(plan => plan.id === planResult.current_plan_id) || poolResult.current_plan
        setSelectedPlan(current)
        setSampleSize(Math.min(12, current.sample_limit))
        setPersonaPools(poolResult.pools)
        const defaultSubscribed = poolResult.pools.filter(pool => pool.subscribed).slice(0, 1).map(pool => pool.id)
        if (defaultSubscribed.length) setSelectedPoolIds(defaultSubscribed)
      })
      .catch(() => {})
  }, [])

  async function handleGenerate() {
    if (!prompt.trim() || prompt.trim().length < 5) return
    setLoading(true)
    try {
      const selectedPools = personaPools.filter(pool => selectedPoolIds.includes(pool.id))
      const { project_id } = await createResearchProject(prompt.trim(), {
        dataSourceId: selectedDs?.id,
        simuPlanId: selectedPlan?.id,
        simuPlanName: selectedPlan?.name,
        simuConcurrency: selectedPlan?.concurrency,
        simuSampleSize: selectedPlan ? Math.min(sampleSize, selectedPlan.sample_limit) : sampleSize,
        simuInterviewDepth: interviewDepth,
        personaPoolIds: selectedPools.map(pool => pool.id),
        personaPoolNames: selectedPools.map(pool => pool.name),
      })
      navigate(`/projects/${project_id}/workspace`)
    } catch { alert('创建失败，请重试') }
    finally { setLoading(false) }
  }

  async function handleDeleteClick(id: string) {
    setDeletingId(id)
  }

  async function handleDeleteConfirm() {
    if (!deletingId) return
    setDeletingLoading(true)
    try {
      await deleteProject(deletingId)
      setProjects(prev => prev.filter(p => p.id !== deletingId))
    } catch { alert('删除失败') }
    finally { setDeletingLoading(false); setDeletingId(null) }
  }

  function handleQuickStart(p: string) { setPrompt(p) }

  function togglePool(id: string) {
    setSelectedPoolIds(prev => (
      prev.includes(id) ? prev.filter(poolId => poolId !== id) : [...prev, id]
    ))
  }

  const selectedPools = personaPools.filter(pool => selectedPoolIds.includes(pool.id))
  const effectiveSampleSize = selectedPlan ? Math.min(sampleSize, selectedPlan.sample_limit) : sampleSize
  const estimatedMinutes = selectedPlan
    ? Math.max(2, Math.ceil(effectiveSampleSize / Math.max(1, selectedPlan.concurrency)) * (interviewDepth === '多轮追问' ? 4 : interviewDepth === '快速问答' ? 2 : 3))
    : 8

  async function openDsModal() {
    setShowDsModal(true)
    try { setDataSources(await listDataSources()) } catch {}
  }

  async function handleDsUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setDsUploading(true)
    try {
      const ds = await uploadDataSource(file, file.name.replace('.csv', ''))
      setDataSources(prev => [ds, ...prev])
      setSelectedDs(ds)
    } catch (err: any) { alert(err.message || '上传失败') }
    finally { setDsUploading(false) }
  }

  async function handleDsDelete(id: string) {
    try {
      await deleteDataSource(id)
      setDataSources(prev => prev.filter(d => d.id !== id))
      if (selectedDs?.id === id) setSelectedDs(null)
    } catch { alert('删除失败') }
  }

  return (
    <div className="grid grid-cols-[minmax(680px,1fr)_352px] gap-8 p-8 pr-6 h-full">
      {/* ── Left Column ── */}
      <div className="min-w-0 overflow-y-auto">
        {/* Hero */}
        <section className="relative overflow-hidden min-h-[382px] pt-14 px-4">
          {/* SVG Art */}
          <svg className="absolute top-0 right-6 -z-0 w-[430px] h-[260px] opacity-90" viewBox="0 0 520 300" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="hg1" x1="40" x2="420" y1="60" y2="240">
                <stop stopColor="#e8f0ff" /><stop offset="1" stopColor="#c9d8ff" />
              </linearGradient>
              <linearGradient id="hg2" x1="250" x2="410" y1="40" y2="190">
                <stop stopColor="#a5bcff" /><stop offset="1" stopColor="#f0e9ff" />
              </linearGradient>
              <filter id="hblur" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="6" />
              </filter>
            </defs>
            <path d="M280 40l150 76v172l-150-76V40z" fill="url(#hg2)" opacity=".72" />
            <path d="M318 88l72 38v92l-72-38V88z" fill="#fff" opacity=".52" />
            <path d="M80 120l112 56v112L80 232V120z" fill="url(#hg1)" opacity=".72" />
            <path d="M132 102l116 58v122l-116-58V102z" fill="#dfe8ff" opacity=".74" />
            <circle cx="230" cy="118" r="10" fill="#8757ff" filter="url(#hblur)" />
            <circle cx="368" cy="82" r="8" fill="#7dabff" />
            <circle cx="138" cy="64" r="8" fill="#b899ff" />
            <path d="M366 94c24 5 30 12 35 36 5-24 12-31 36-36-24-5-31-12-36-36-5 24-11 31-35 36z" fill="#9a49ff" />
          </svg>

          <h1 className="text-[30px] font-bold tracking-[-0.04em] text-slate-800">欢迎回来，Admin 👋</h1>
          <p className="mt-3.5 text-[17px] text-[#405074]">用一句话定制你的 PLM 服装调研研报</p>

          {/* Prompt Card */}
          <div className="relative max-w-[860px] mt-9 p-[18px_22px_22px] border border-[#e3eaf7] rounded-[10px] bg-white/80 backdrop-blur-xl shadow-[0_18px_50px_rgba(53,88,153,0.12)]">
            <h2 className="mb-3.5 text-base font-semibold text-slate-700">一句话定制研报</h2>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleGenerate() } }}
              placeholder="例如：研究 2026 夏季轻熟通勤女装新品机会，重点判断价格带、款式方向和小红书卖点表达"
              rows={4}
              className="w-full resize-none p-[18px] border border-[#dce5f4] rounded-lg outline-none bg-white/70 text-[#354263] text-[15px] font-inherit placeholder:text-slate-300 focus:border-blue-300 transition-colors"
            />
            <div className="flex items-center gap-3 mt-3.5">
              <button className="inline-flex items-center gap-2 h-[42px] px-[18px] rounded-[14px] bg-[#f5f7fb] text-slate-700 font-bold text-sm hover:bg-slate-100 transition-colors">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                示例模板
              </button>
              <button
                onClick={openDsModal}
                className="inline-flex items-center gap-2 h-[42px] px-[18px] rounded-[14px] bg-[#f5f7fb] text-slate-700 font-bold text-sm hover:bg-slate-100 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                选择数据源{selectedDs ? ` (${selectedDs.name})` : ''}
              </button>
              <button className="inline-flex items-center gap-2 h-[42px] px-[18px] rounded-[14px] bg-[#f5f7fb] text-slate-700 font-bold text-sm hover:bg-slate-100 transition-colors">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
                知识库
              </button>
              <button
                onClick={() => setShowSimuModal(true)}
                className="inline-flex items-center gap-2 h-[42px] px-[18px] rounded-[14px] bg-[#f5f7fb] text-slate-700 font-bold text-sm hover:bg-slate-100 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/></svg>
                仿真顾客{selectedPools.length ? ` (${selectedPools.length})` : ''}
              </button>
              <button
                onClick={handleGenerate}
                disabled={loading || prompt.trim().length < 5}
                className="ml-auto inline-flex items-center gap-2 h-[42px] px-[18px] rounded-lg bg-[#115cff] text-white font-bold text-sm shadow-[0_12px_24px_rgba(17,92,255,0.25)] hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                {loading ? '创建中...' : <><svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2l2.4 7.2h7.6l-6 4.8 2.4 7.2-6-4.8-6 4.8 2.4-7.2-6-4.8h7.6z"/></svg> 定制研报</>}
              </button>
            </div>
          </div>

          <div className="relative max-w-[860px] mt-3 grid grid-cols-[1fr_auto_auto] gap-3 text-xs">
            <div className="rounded-lg border border-[#e3eaf7] bg-white/70 px-4 py-3 text-slate-500">
              <b className="text-slate-700">{selectedPlan?.name || 'Simu Plan'}</b>
              <span className="mx-2">·</span>
              并发 {selectedPlan?.concurrency || '-'} PLM
              <span className="mx-2">·</span>
              本次 {effectiveSampleSize} 样本
              <span className="mx-2">·</span>
              预计 {estimatedMinutes}-{estimatedMinutes + 2} 分钟
            </div>
            <div className="rounded-lg border border-[#e3eaf7] bg-white/70 px-4 py-3 font-bold text-slate-600">
              {interviewDepth}
            </div>
            <button onClick={() => setShowSimuModal(true)} className="rounded-lg border border-[#cbdcff] bg-[#eaf1ff] px-4 py-3 font-extrabold text-[#2457d6]">
              配置 Simu
            </button>
          </div>
        </section>

        {/* Quick Start */}
        <section className="mt-9">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <div className="mb-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#0b7d70]">First-principles briefs</div>
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-slate-800">快速开始</h2>
            </div>
            <p className="max-w-md text-right text-xs leading-5 text-slate-500">
              不是选择页面模板，而是选择一个高频服装调研问题，自动补齐研究目标、PLM 样本、方法和研报结构。
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3.5">
            {QUICK_STARTS.map(qs => (
              <button
                key={qs.title}
                onClick={() => handleQuickStart(qs.prompt)}
                className="group flex min-h-[248px] flex-col rounded-[10px] border border-[#e3eaf7] bg-white/85 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[#b9ccff] hover:shadow-[0_18px_40px_rgba(53,88,153,0.12)]"
              >
                <div className="mb-5 flex items-center justify-between">
                  <span className="rounded-full px-3 py-1 text-xs font-extrabold text-white" style={{ background: qs.accent }}>
                    Research brief
                  </span>
                  <svg className="h-5 w-5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#2457d6]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </div>
                <h3 className="mb-3 text-[18px] font-extrabold text-slate-800">{qs.title}</h3>
                <p className="min-h-[52px] text-sm font-bold leading-6 text-[#31405f]">{qs.question}</p>
                <div className="mt-4 rounded-lg bg-[#f8fafc] px-3 py-3">
                  <div className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-400">Output</div>
                  <p className="text-xs font-bold leading-5 text-slate-600">{qs.output}</p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  {qs.tags.map(tag => (
                    <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                      {tag}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Recent Projects */}
        <section className="mt-9">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-base font-semibold text-slate-700">最近项目</h2>
            <Link to="/projects" className="text-sm font-bold text-[#075bff]">查看全部 →</Link>
          </div>
          {projectsLoading ? (
            <div className="text-center py-12">
              <div className="w-5 h-5 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin mx-auto" />
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-16">
              <div className="text-3xl mb-3">🚀</div>
              <p className="text-sm text-slate-500">还没有项目</p>
              <p className="text-xs text-slate-400 mt-1">在上方输入需求，创建你的第一个 AI 应用</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5">
              {projects.map(p => (
                <div key={p.id} className="grid grid-cols-[1fr_auto_auto] gap-3.5 items-center min-h-[92px] p-[18px_22px] border border-[#e3eaf7] rounded-lg bg-white/80">
                  <div>
                    <h3 className="mb-2 text-[15px] font-semibold text-slate-700 truncate">{p.name}</h3>
                    <p className="text-[13px] text-slate-400">
                      <span className={`font-extrabold text-xs mr-3.5 ${p.status === 'done' ? 'text-[#04b95f]' : p.status === 'error' ? 'text-red-500' : 'text-[#ff8a00]'}`}>
                        {p.status}
                      </span>
                      {p.updated_at && new Date(p.updated_at).toLocaleString('zh-CN')}
                    </p>
                  </div>
                  {p.preview_url && (
                    <Link to={`/projects/${p.id}/workspace`} className="inline-flex items-center justify-center w-[58px] h-[42px] rounded-lg bg-[#f5f7fb] text-slate-700 font-bold text-sm hover:bg-slate-100">
                      预览
                    </Link>
                  )}
                  <button onClick={() => handleDeleteClick(p.id)} className="text-slate-300 hover:text-red-400 transition-colors">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ── Right Panel: Stream ── */}
      <aside className="h-full overflow-hidden p-6 border border-[#e3eaf7] rounded-[10px] bg-white/80 backdrop-blur-xl shadow-[0_18px_50px_rgba(53,88,153,0.12)] flex flex-col">
        <div className="flex items-center gap-3 pb-3.5 shrink-0">
          <div className="grid place-items-center w-8 h-8 rounded-full bg-blue-50 text-[#1f6bff]">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          </div>
          <h2 className="text-[17px] font-semibold text-slate-700">数据回流</h2>
          <span className="ml-auto text-xs text-[#00b76b]">● 实时更新</span>
        </div>

        {/* Marquee container */}
        <div className="flex-1 overflow-hidden relative">
          <style>{`
            @keyframes marquee-up { 0% { transform: translateY(0) } 100% { transform: translateY(-50%) } }
            .marquee-track { animation: marquee-up 20s linear infinite; }
            .marquee-track:hover { animation-play-state: paused; }
          `}</style>
          <div className="marquee-track">
            <div className="grid gap-2.5 mb-2.5">
              {STREAM_ITEMS.map((item, i) => (
                <div key={i} className="grid grid-cols-[56px_1fr] gap-3.5 items-start min-h-[74px] p-4 rounded-[10px] bg-gradient-to-br from-white/80 to-[#f6faff]/85">
                  <span className="text-sm text-[#075bff]">
                    <i className="inline-block w-[7px] h-[7px] mr-1.5 rounded-full bg-[#2f76ff] shadow-[0_0_0_4px_rgba(47,118,255,0.12)]" />
                    {item.time}
                  </span>
                  <p className="text-sm text-[#243453] leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
            {/* Duplicate for seamless loop */}
            <div className="grid gap-2.5">
              {STREAM_ITEMS.map((item, i) => (
                <div key={`dup-${i}`} className="grid grid-cols-[56px_1fr] gap-3.5 items-start min-h-[74px] p-4 rounded-[10px] bg-gradient-to-br from-white/80 to-[#f6faff]/85">
                  <span className="text-sm text-[#075bff]">
                    <i className="inline-block w-[7px] h-[7px] mr-1.5 rounded-full bg-[#2f76ff] shadow-[0_0_0_4px_rgba(47,118,255,0.12)]" />
                    {item.time}
                  </span>
                  <p className="text-sm text-[#243453] leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Pager dots */}
        <div className="flex justify-center gap-1 pt-3.5 shrink-0">
          <span className="w-[18px] h-[7px] rounded-full bg-[#1f6bff]" />
          <span className="w-[7px] h-[7px] rounded-full bg-[#cdd9ee]" />
          <span className="w-[7px] h-[7px] rounded-full bg-[#cdd9ee]" />
        </div>
      </aside>
      {/* Data source selector modal */}
      {showDsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowDsModal(false)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-[560px] max-h-[80vh] overflow-auto shadow-2xl">
            <h3 className="text-base font-semibold text-slate-800 mb-4">选择数据源</h3>

            {/* Upload area */}
            <label className="block border-2 border-dashed border-[#e3eaf7] rounded-xl p-6 text-center cursor-pointer hover:border-blue-300 transition-colors mb-4">
              <input type="file" accept=".csv" onChange={handleDsUpload} className="hidden" disabled={dsUploading} />
              {dsUploading ? (
                <div className="flex items-center justify-center gap-2 text-slate-400">
                  <div className="w-4 h-4 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin" />
                  <span className="text-sm">上传解析中...</span>
                </div>
              ) : (
                <>
                  <svg className="w-8 h-8 text-slate-300 mx-auto mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  <p className="text-sm text-slate-400">拖拽或点击上传 CSV 文件</p>
                  <p className="text-xs text-slate-300 mt-1">最大 500MB</p>
                </>
              )}
            </label>

            {/* Source list */}
            {dataSources.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">暂无数据源，上传一个 CSV 开始</p>
            ) : (
              <div className="space-y-2">
                {dataSources.map(ds => (
                  <div
                    key={ds.id}
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                      selectedDs?.id === ds.id ? 'border-blue-300 bg-blue-50' : 'border-[#e3eaf7] hover:bg-slate-50'
                    }`}
                    onClick={() => setSelectedDs(ds)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-700">{ds.name}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {ds.columns.length} 列 · {ds.row_count.toLocaleString()} 行 · {(ds.file_size / 1024 / 1024).toFixed(1)}MB
                      </div>
                      {selectedDs?.id === ds.id && ds.columns.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {ds.columns.slice(0, 8).map(c => (
                            <span key={c.name} className="text-[10px] px-1.5 py-0.5 bg-white rounded border border-[#e3eaf7] text-slate-500">{c.name}</span>
                          ))}
                          {ds.columns.length > 8 && <span className="text-[10px] text-slate-400">+{ds.columns.length - 8}</span>}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); handleDsDelete(ds.id) }}
                      className="text-slate-300 hover:text-red-400 transition-colors ml-2 shrink-0"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-[#e3eaf7]">
              <button onClick={() => { setSelectedDs(null); setShowDsModal(false) }} className="px-4 py-2 text-xs text-slate-500 hover:text-slate-700">清除选择</button>
              <button
                onClick={() => setShowDsModal(false)}
                disabled={!selectedDs}
                className="px-6 py-2 text-xs bg-[#115cff] text-white rounded-lg hover:bg-blue-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                确认
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simu Plan and persona pool modal */}
      {showSimuModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowSimuModal(false)} />
          <div className="relative max-h-[84vh] w-[780px] overflow-auto rounded-xl border border-[#e3eaf7] bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <div className="mb-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#0b7d70]">Simu Plan</div>
                <h3 className="text-xl font-extrabold text-slate-800">选择仿真顾客资产与并发计划</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">定制研报会关联你已订阅的 PLM 顾客池，并按 Plan 的并发上限调度访谈。</p>
              </div>
              <button onClick={() => setShowSimuModal(false)} className="text-sm font-bold text-slate-400 hover:text-slate-700">关闭</button>
            </div>

            <div className="grid grid-cols-4 gap-3">
              {simuPlans.map(plan => (
                <button
                  key={plan.id}
                  onClick={() => {
                    setSelectedPlan(plan)
                    setSampleSize(current => Math.min(current, plan.sample_limit))
                  }}
                  className={`rounded-lg border p-4 text-left transition-colors ${
                    selectedPlan?.id === plan.id ? 'border-[#3f73ff] bg-[#eef5ff]' : 'border-[#e3eaf7] hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-extrabold text-slate-800">{plan.name}</div>
                  <div className="mt-1 text-xs font-bold text-[#2457d6]">{plan.price}</div>
                  <div className="mt-3 text-xs leading-5 text-slate-500">并发 {plan.concurrency} · 样本上限 {plan.sample_limit}</div>
                </button>
              ))}
            </div>

            <div className="mt-6 grid grid-cols-[1fr_1fr] gap-4">
              <label className="rounded-lg border border-[#e3eaf7] p-4">
                <span className="text-xs font-extrabold text-slate-500">本次样本数</span>
                <input
                  type="range"
                  min={1}
                  max={selectedPlan?.sample_limit || 30}
                  value={effectiveSampleSize}
                  onChange={e => setSampleSize(Number(e.target.value))}
                  className="mt-4 w-full"
                />
                <div className="mt-2 text-sm font-extrabold text-slate-800">{effectiveSampleSize} 位 PLM</div>
              </label>

              <label className="rounded-lg border border-[#e3eaf7] p-4">
                <span className="text-xs font-extrabold text-slate-500">访谈深度</span>
                <select
                  value={interviewDepth}
                  onChange={e => setInterviewDepth(e.target.value)}
                  className="mt-4 h-10 w-full rounded-lg border border-[#dce5f4] bg-white px-3 text-sm font-bold text-slate-700 outline-none"
                >
                  <option>快速问答</option>
                  <option>标准深访</option>
                  <option>多轮追问</option>
                </select>
                <div className="mt-2 text-sm font-extrabold text-slate-800">预计 {estimatedMinutes}-{estimatedMinutes + 2} 分钟</div>
              </label>
            </div>

            <div className="mt-6">
              <h4 className="mb-3 text-sm font-extrabold text-slate-800">已订阅仿真顾客池</h4>
              <div className="grid grid-cols-2 gap-3">
                {personaPools.map(pool => (
                  <button
                    key={pool.id}
                    onClick={() => pool.subscribed && togglePool(pool.id)}
                    disabled={!pool.subscribed}
                    className={`rounded-lg border p-4 text-left transition-colors ${
                      selectedPoolIds.includes(pool.id)
                        ? 'border-[#0b7d70] bg-[#f0fbf8]'
                        : 'border-[#e3eaf7] bg-white hover:bg-slate-50'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-extrabold text-slate-800">{pool.name}</div>
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-500">
                        {pool.subscribed ? '已订阅' : '需升级'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-500">{pool.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {pool.tags.slice(0, 4).map(tag => (
                        <span key={tag} className="rounded-full bg-white px-2 py-1 text-[11px] font-bold text-slate-500">{tag}</span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-[#e3eaf7] pt-4">
              <div className="text-xs leading-5 text-slate-500">
                本次将调用 {selectedPools.length} 个顾客池 · {effectiveSampleSize} 位 PLM · 并发 {selectedPlan?.concurrency || '-'}
              </div>
              <button
                onClick={() => setShowSimuModal(false)}
                className="rounded-lg bg-[#115cff] px-6 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
              >
                确认配置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeletingId(null)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-80 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-2">确认删除</h3>
            <p className="text-sm text-zinc-400 mb-6">将永久删除该项目，包括所有生成的文件和预览容器。此操作不可撤销。</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeletingId(null)} disabled={deletingLoading} className="px-4 py-2 text-xs text-zinc-500 hover:text-zinc-700">取消</button>
              <button onClick={handleDeleteConfirm} disabled={deletingLoading} className="px-4 py-2 text-xs bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-50">
                {deletingLoading ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
