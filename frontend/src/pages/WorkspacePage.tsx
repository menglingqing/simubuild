import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { getStepStreamUrl, stepBack, getProject, publishTemplate } from '../lib/api'

type StepName = 'understand' | 'architect' | 'generate' | 'sandbox'
type Mode = 'generating' | 'modifying'

interface StepDoc {
  type: 'step'
  step: StepName
  label: string
  status: 'running' | 'done' | 'error'
  output: any
  error?: string
}

interface ChatMsg {
  type: 'user' | 'agent' | 'system'
  text: string
}

type Message = StepDoc | ChatMsg

const STEPS: StepName[] = ['understand', 'architect', 'generate', 'sandbox']
const STEP_LABEL: Record<StepName, string> = {
  understand: '研究计划',
  architect: '报告结构',
  generate: '研报生成',
  sandbox: '发布预览',
}

const STEP_HELP: Record<StepName, string> = {
  understand: '拆解研究问题、目标样本、数据源与核心假设。',
  architect: '组织执行摘要、方法、样本、洞察、建议和风险章节。',
  generate: '生成交互式 HTML 研报与可下钻内容模块。',
  sandbox: '准备研报预览环境，支持继续追问与导出。',
}

function isStepDoc(m: Message): m is StepDoc {
  return m.type === 'step'
}

export function WorkspacePage() {
  const { id } = useParams<{ id: string }>()

  const [messages, setMessages] = useState<Message[]>([])
  const [currentStepIdx, setCurrentStepIdx] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('generating')
  const [chatInput, setChatInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPublish, setShowPublish] = useState(false)
  const [publishName, setPublishName] = useState('')
  const [publishDesc, setPublishDesc] = useState('')
  const [publishTags, setPublishTags] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [subagentProgress, setSubagentProgress] = useState<{ persona: string; completed: number; total: number } | null>(null)
  const [reportTitleOverride, setReportTitleOverride] = useState<string | null>(null)
  const [reportEdits, setReportEdits] = useState<string[]>([])

  const consoleScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = consoleScrollRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    })
  }, [messages, subagentProgress])

  const runStep = useCallback(async (stepIdx: number) => {
    if (!id) return

    const step = STEPS[stepIdx]
    setCurrentStepIdx(stepIdx)
    setBusy(true)
    setSubagentProgress(null)

    setMessages(prev => [
      ...prev,
      { type: 'system', text: `正在执行：${STEP_LABEL[step]}` } as ChatMsg,
      { type: 'step', step, label: STEP_LABEL[step], status: 'running', output: null } as StepDoc,
    ])

    if (step === 'understand') {
      const url = getStepStreamUrl(id, step)
      const es = new EventSource(url)
      let resolved = false

      es.addEventListener('subagent_progress', (e: MessageEvent) => {
        const data = JSON.parse(e.data)
        setSubagentProgress({ persona: data.persona, completed: data.completed, total: data.total })
      })

      es.addEventListener('done', (e: MessageEvent) => {
        resolved = true
        const data = JSON.parse(e.data)
        setMessages(prev => prev.map(m =>
          isStepDoc(m) && m.step === step && m.status === 'running'
            ? { ...m, status: 'done', output: data.output }
            : m
        ))
        setBusy(false)
        setSubagentProgress(null)
        es.close()
      })

      es.addEventListener('error', (e: MessageEvent) => {
        resolved = true
        try {
          const data = JSON.parse(e.data)
          setMessages(prev => prev.map(m =>
            isStepDoc(m) && m.step === step && m.status === 'running'
              ? { ...m, status: 'error', error: data.message }
              : m
          ))
        } catch {
          setMessages(prev => prev.map(m =>
            isStepDoc(m) && m.step === step && m.status === 'running'
              ? { ...m, status: 'error', error: '连接失败' }
              : m
          ))
        }
        setBusy(false)
        setSubagentProgress(null)
        es.close()
      })

      es.onerror = () => {
        if (!resolved) return
        setBusy(false)
        setSubagentProgress(null)
        es.close()
      }
    } else {
      try {
        const url = getStepStreamUrl(id, step)
        const res = await fetch(url)
        if (!res.ok) {
          const err = await res.json().catch(() => ({ detail: { message: '请求失败' } }))
          throw new Error(err.detail?.message || `HTTP ${res.status}`)
        }
        const data = await res.json()

        if (data.error) {
          setMessages(prev => prev.map(m =>
            isStepDoc(m) && m.step === step && m.status === 'running'
              ? { ...m, status: 'error', error: data.error }
              : m
          ))
        } else {
          setMessages(prev => prev.map(m =>
            isStepDoc(m) && m.step === step && m.status === 'running'
              ? { ...m, status: 'done', output: data.output }
              : m
          ))
          if (step === 'sandbox' && data.output?.preview_url) {
            setPreviewUrl(data.output.preview_url)
          }
        }
      } catch (e: any) {
        setMessages(prev => prev.map(m =>
          isStepDoc(m) && m.step === step && m.status === 'running'
            ? { ...m, status: 'error', error: e.message || '连接失败' }
            : m
        ))
      }
      setBusy(false)
    }
  }, [id])

  const startedRef = useRef(false)
  useEffect(() => {
    if (!id || startedRef.current) return
    startedRef.current = true

    getProject(id).then(project => {
      if (project.preview_url) {
        setPreviewUrl(project.preview_url)
        setMode('modifying')
        if (project.requirement_spec) {
          setMessages([
            { type: 'system', text: '已加载历史研报' } as ChatMsg,
            { type: 'step', step: 'understand', label: '研究计划', status: 'done', output: project.requirement_spec } as StepDoc,
            { type: 'step', step: 'architect', label: '报告结构', status: 'done', output: project.page_blueprint } as StepDoc,
            { type: 'step', step: 'generate', label: '研报生成', status: 'done', output: { file_count: '?', files: [] } } as StepDoc,
            { type: 'step', step: 'sandbox', label: '发布预览', status: 'done', output: { preview_url: project.preview_url } } as StepDoc,
            { type: 'system', text: '研报预览已就绪，可继续追问或调整。' } as ChatMsg,
          ])
          setCurrentStepIdx(3)
        }
      } else {
        runStep(0)
      }
    }).catch(() => {
      runStep(0)
    })
  }, [id, runStep])

  const handleConfirm = () => {
    const next = currentStepIdx + 1
    if (next < STEPS.length) {
      runStep(next)
    } else {
      setMode('modifying')
      setMessages(prev => [...prev, { type: 'system', text: '交互式研报已生成，可继续追问或导出。' } as ChatMsg])
    }
  }

  async function handlePublish() {
    if (!id || !publishName.trim()) return
    setPublishing(true)
    try {
      const result = await publishTemplate(
        id,
        publishName.trim(),
        publishDesc.trim(),
        publishTags.split(/[,，]/).map(t => t.trim()).filter(Boolean),
      )
      setShowPublish(false)
      setPublishName('')
      setPublishDesc('')
      setPublishTags('')
      setMessages(prev => [...prev, {
        type: 'agent',
        text: `${result.message}（ID: ${result.item_id}）`,
      } as ChatMsg])
    } catch (e: any) {
      alert(e.message || '发布失败')
    }
    setPublishing(false)
  }

  const handleChatSubmit = async () => {
    if (!id || !chatInput.trim() || busy) return
    const text = chatInput.trim()
    setChatInput('')
    setMessages(prev => [...prev, { type: 'user', text } as ChatMsg])
    setBusy(true)

    if (mode === 'generating') {
      try {
        const result = await stepBack(id, text)
        setMessages(prev => {
          const idx = prev.findLastIndex(m => isStepDoc(m) && (m as StepDoc).step === STEPS[currentStepIdx])
          return idx >= 0 ? prev.slice(0, idx) : prev
        })
        const backIdx = STEPS.indexOf(result.back_to as StepName)
        runStep(backIdx)
      } catch {
        setMessages(prev => [...prev, { type: 'agent', text: '操作失败，请重试' } as ChatMsg])
      }
    } else {
      const titleUpdate = extractReportTitleEdit(text)
      if (titleUpdate) {
        setReportTitleOverride(titleUpdate)
      }
      setReportEdits(prev => [...prev, text])
      setMessages(prev => [...prev, { type: 'agent', text: '已更新右侧研报。中间资源不会因为本次意见被重新生成。' } as ChatMsg])
    }
    setBusy(false)
  }

  const currentStep = STEPS[currentStepIdx]
  const requirementSpec = (messages.find(m => isStepDoc(m) && m.step === 'understand') as StepDoc | undefined)?.output
  const reportBlueprint = (messages.find(m => isStepDoc(m) && m.step === 'architect') as StepDoc | undefined)?.output
  const generatedOutput = (messages.find(m => isStepDoc(m) && m.step === 'generate') as StepDoc | undefined)?.output
  const reportReady = mode === 'modifying' || Boolean(previewUrl)

  return (
    <div className="h-screen overflow-hidden bg-[#f4f7fb] text-[#152033]">
      <div className="grid h-full grid-cols-[390px_minmax(0,1fr)]">
        <aside className="flex h-screen min-w-0 flex-col overflow-hidden border-r border-[#e1e8f1] bg-[#f8fafc] px-6 py-6">
          <div className="mb-5 flex shrink-0 items-center justify-between">
            <div>
              <h1 className="text-base font-extrabold">Research Console</h1>
              <p className="mt-1 text-xs text-slate-500">PLM 仿真调研执行流</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => consoleScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                className="text-xs font-bold text-slate-400 hover:text-[#3f73ff]"
              >
                顶部
              </button>
              <span className="text-xs font-extrabold text-emerald-600">{busy ? '正在执行' : '待确认'}</span>
            </div>
          </div>

          <div ref={consoleScrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
            <div className="space-y-3">
              {STEPS.map((stepName, index) => {
                const doc = messages.find(m => isStepDoc(m) && m.step === stepName) as StepDoc | undefined
                const active = index === currentStepIdx && busy
                const status = doc?.status || (index < currentStepIdx ? 'done' : 'pending')
                return (
                  <section
                    key={stepName}
                    className={`rounded-lg border p-4 ${
                      active
                        ? 'border-[#b9ccff] bg-white shadow-[0_0_0_3px_rgba(63,115,255,0.08)]'
                        : status === 'done'
                          ? 'border-[#c7eadf] bg-[#fbfffd]'
                          : status === 'error'
                            ? 'border-red-200 bg-red-50'
                            : 'border-[#e1e8f1] bg-white'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <h2 className="text-sm font-extrabold">{STEP_LABEL[stepName]}</h2>
                      <span className="text-xs font-bold text-slate-500">
                        {active ? '执行中' : status === 'done' ? '完成' : status === 'error' ? '异常' : '等待中'}
                      </span>
                    </div>
                    <p className="mb-3 text-xs leading-5 text-slate-500">{STEP_HELP[stepName]}</p>
                    {doc?.status === 'done' && doc.output && <StepOutput step={doc.step} output={doc.output} />}
                    {doc?.status === 'error' && doc.error && <p className="text-xs text-red-500">{doc.error}</p>}
                    {doc?.status === 'done' && doc.step === currentStep && mode === 'generating' && (
                      <button
                        onClick={handleConfirm}
                        disabled={busy}
                        className="mt-3 h-8 w-full rounded-lg bg-[#3f73ff] text-xs font-bold text-white disabled:opacity-50"
                      >
                        {currentStepIdx < STEPS.length - 1 ? '确认，继续下一步' : '完成，查看研报'}
                      </button>
                    )}
                  </section>
                )
              })}
            </div>

            <div className="mt-3 space-y-2">
              {messages.filter(m => !isStepDoc(m)).slice(-4).map((m, i) => {
                const chat = m as ChatMsg
                return (
                  <div
                    key={`${chat.type}-${i}-${chat.text}`}
                    className={`rounded-lg px-3 py-2 text-xs leading-5 ${
                      chat.type === 'user'
                        ? 'ml-8 bg-[#eaf1ff] text-[#2457d6]'
                        : 'bg-white text-slate-500'
                    }`}
                  >
                    {chat.text}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mt-4 shrink-0 border-t border-[#e1e8f1] pt-4">
            <div className="mb-2 min-h-4 text-xs text-slate-500">
              {busy && subagentProgress
                ? `仿真顾客访谈中 (${subagentProgress.completed}/${subagentProgress.total}) - ${subagentProgress.persona}`
                : busy
                  ? `${STEP_LABEL[currentStep]} 正在执行...`
                  : '继续追问：如主推小红书，卖点应该怎么改？'}
            </div>
            <form onSubmit={e => { e.preventDefault(); handleChatSubmit() }}>
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="继续追问或输入调整意见..."
                disabled={busy}
                className="h-10 w-full rounded-lg border border-[#d8e1ee] bg-white px-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#3f73ff] disabled:opacity-50"
              />
            </form>
          </div>
        </aside>

        <main className="min-w-0 overflow-y-auto p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-extrabold">轻熟通勤女装新品机会研究</h1>
              <p className="mt-1 text-xs text-slate-500">交互式 HTML 研报 · 可下钻、可追问、可导出</p>
            </div>
            <div className="flex items-center gap-2">
              <button className="h-9 rounded-lg border border-[#d8e1ee] bg-white px-4 text-xs font-bold text-slate-700">查看溯源</button>
              <button className="h-9 rounded-lg border border-[#d8e1ee] bg-white px-4 text-xs font-bold text-slate-700">导出 PDF</button>
              <button
                onClick={() => setShowPublish(true)}
                disabled={mode !== 'modifying'}
                className="h-9 rounded-lg bg-[#3f73ff] px-4 text-xs font-bold text-white disabled:opacity-40"
              >
                发布
              </button>
            </div>
          </div>

          <ReportPreview
            previewUrl={previewUrl}
            ready={reportReady}
            requirementSpec={requirementSpec}
            reportBlueprint={reportBlueprint}
            generatedOutput={generatedOutput}
            titleOverride={reportTitleOverride}
            reportEdits={reportEdits}
          />
        </main>
      </div>

      {showPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setShowPublish(false)} />
          <div className="relative w-96 rounded-xl border border-[#e1e8f1] bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-sm font-extrabold text-slate-800">发布为研报模板</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500">模板名称 *</label>
                <input
                  value={publishName}
                  onChange={e => setPublishName(e.target.value)}
                  placeholder="例如：新品机会研究报告"
                  className="mt-1 w-full rounded-lg border border-[#d8e1ee] bg-white px-3 py-2 text-sm outline-none focus:border-[#3f73ff]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">描述</label>
                <textarea
                  value={publishDesc}
                  onChange={e => setPublishDesc(e.target.value)}
                  placeholder="描述这个研报模板的适用场景..."
                  rows={2}
                  className="mt-1 w-full resize-none rounded-lg border border-[#d8e1ee] bg-white px-3 py-2 text-sm outline-none focus:border-[#3f73ff]"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">标签（逗号分隔）</label>
                <input
                  value={publishTags}
                  onChange={e => setPublishTags(e.target.value)}
                  placeholder="服装, 研报, 企划"
                  className="mt-1 w-full rounded-lg border border-[#d8e1ee] bg-white px-3 py-2 text-sm outline-none focus:border-[#3f73ff]"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowPublish(false)} className="px-4 py-2 text-xs font-bold text-slate-500">取消</button>
              <button
                onClick={handlePublish}
                disabled={publishing || !publishName.trim()}
                className="rounded-lg bg-[#3f73ff] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {publishing ? '提交中...' : '提交审核'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function asArray(value: any): any[] {
  return Array.isArray(value) ? value : []
}

function compactText(value: any, fallback = '待生成') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback
}

function sectionNames(requirementSpec: any, reportBlueprint: any) {
  const specSections = asArray(requirementSpec?.sections).filter(Boolean)
  if (specSections.length) return specSections.map(String)

  return asArray(reportBlueprint?.sections)
    .map((section: any) => section?.name)
    .filter(Boolean)
    .map(String)
}

function extractReportTitleEdit(feedback: string) {
  const normalized = feedback.trim()
  const match = normalized.match(/(?:改成|改为|修改为|改名为)\s*[「《“"]?([^」》”"。，,]+)[」》”"]?/)
  return match?.[1]?.trim() || null
}

function ReportPreview({
  previewUrl,
  ready,
  requirementSpec,
  reportBlueprint,
  generatedOutput,
  titleOverride,
  reportEdits,
}: {
  previewUrl: string | null
  ready: boolean
  requirementSpec?: any
  reportBlueprint?: any
  generatedOutput?: any
  titleOverride?: string | null
  reportEdits: string[]
}) {
  if (!ready) {
    return (
      <section className="flex min-h-[calc(100vh-112px)] items-center justify-center rounded-lg border border-[#dfe6ef] bg-white px-10 shadow-[0_18px_48px_rgba(39,58,92,0.08)]">
        <div className="max-w-xl text-center">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-[#eef6ff] text-[#2457d6]">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              <path d="M9 7h7M9 11h7M9 15h4" />
            </svg>
          </div>
          <div className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-[#0b7d70]">Interactive Research Report</div>
          <h2 className="text-2xl font-extrabold text-[#152033]">等待研报生成结果</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            研报会在研究计划、仿真顾客访谈、数据分析和报告生成完成后展示。这里不会提前渲染示例结论，也不会把中间生成的看板当作最终报告。
          </p>
          <div className="mt-7 grid gap-3 text-left">
            {[
              ['1', '等待 Research Console 完成调研流程'],
              ['2', '汇总真实输出的研究计划、访谈结果和数据证据'],
              ['3', '生成可交互 HTML 研报后在此展示'],
            ].map(([no, text]) => (
              <div key={no} className="flex items-center gap-3 rounded-lg border border-[#e5ebf3] bg-[#f8fafc] px-4 py-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eaf1ff] text-xs font-extrabold text-[#2457d6]">{no}</span>
                <span className="text-sm font-bold text-slate-600">{text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    )
  }

  const sections = sectionNames(requirementSpec, reportBlueprint)
  const interviews = asArray(requirementSpec?.customer_insights?.interviews)
  const researchQuestions = asArray(requirementSpec?.research_questions || requirementSpec?.customer_insights?.research_questions)
  const personaPools = asArray(requirementSpec?.persona_pools)
  const simuPlan = requirementSpec?.simu_plan || {}
  const files = asArray(generatedOutput?.files)
  const title = compactText(titleOverride || reportBlueprint?.title || requirementSpec?.product_type, '交互式研究报告')
  const coreProblem = compactText(requirementSpec?.core_problem, '已完成研究流程，正在沉淀为可下钻、可追问、可导出的 HTML 研报。')
  const targetUser = compactText(requirementSpec?.target_user)
  const summaryCards = [
    {
      no: '01',
      title: '研究问题',
      body: coreProblem,
    },
    {
      no: '02',
      title: '目标用户',
      body: targetUser,
    },
    {
      no: '03',
      title: '研报结构',
      body: sections.length
        ? `已规划 ${sections.length} 个模块：${sections.slice(0, 3).join('、')}${sections.length > 3 ? '等。' : '。'}`
        : '报告结构已完成，等待结构化章节数据接入。'
    },
  ]

  return (
    <article className="overflow-hidden rounded-lg border border-[#dfe6ef] bg-white shadow-[0_18px_48px_rgba(39,58,92,0.08)]">
      <header className="border-b border-[#e5ebf3] px-10 py-11">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-[#0b7d70]">Interactive Research Report</div>
          <div className="rounded-full bg-[#f1f5f9] px-4 py-1 text-xs font-extrabold text-slate-500">Draft v0.8 · 2026.06</div>
        </div>
        <h2 className="max-w-5xl text-4xl font-extrabold leading-tight tracking-tight text-[#152033]">{title}</h2>
        <p className="mt-5 max-w-5xl text-base font-medium leading-8 text-slate-600">
          基于 PLM 仿真顾客池、研究计划、报告结构与已生成资源，整理为可交互 HTML 研报。中间资源仅作为证据与下钻入口，最终阅读以本研报为主。
        </p>
        {(simuPlan?.name || personaPools.length > 0) && (
          <div className="mt-6 flex flex-wrap gap-2">
            {simuPlan?.name && (
              <span className="rounded-full bg-[#eaf1ff] px-3 py-1 text-xs font-extrabold text-[#2457d6]">
                {simuPlan.name} · 并发 {simuPlan.concurrency || '-'} PLM
              </span>
            )}
            {personaPools.map((pool: any) => (
              <span key={pool.id || pool.name} className="rounded-full bg-[#f0fbf8] px-3 py-1 text-xs font-extrabold text-[#0b7d70]">
                {pool.name}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="grid gap-8 px-10 py-9 lg:grid-cols-[minmax(0,1fr)_290px]">
        <main className="min-w-0">
          <section>
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">Executive Summary</div>
                <h3 className="mt-2 text-2xl font-extrabold text-[#152033]">本次研报已沉淀的核心内容</h3>
              </div>
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-[#d8e1ee] bg-white px-4 text-xs font-extrabold text-slate-700 hover:border-[#3f73ff] hover:text-[#2457d6]"
                >
                  查看中间资源
                </a>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {summaryCards.map(card => (
                <div key={card.no} className="rounded-lg border border-[#e1e8f1] bg-white p-5">
                  <div className="mb-5 text-3xl font-black text-[#3f73ff]">{card.no}</div>
                  <h4 className="mb-3 text-base font-extrabold leading-6 text-[#152033]">{card.title}</h4>
                  <p className="text-sm font-medium leading-7 text-slate-600">{card.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-8 rounded-lg border border-[#e1e8f1] bg-white p-6">
            <div className="mb-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">Exhibit 1</div>
                <h3 className="mt-2 text-xl font-extrabold text-[#152033]">研报资产与章节结构</h3>
              </div>
              <span className="rounded-full bg-[#edf4ff] px-3 py-1 text-xs font-extrabold text-[#2457d6]">
                {interviews.length ? `样本 n=${interviews.length} PLM` : '样本待汇总'}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {[
                ['研究模块', sections.length],
                ['仿真访谈', interviews.length],
                ['研报资源', files.length || generatedOutput?.file_count || 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg bg-[#f8fafc] p-4">
                  <div className="text-xs font-bold text-slate-400">{label}</div>
                  <div className="mt-2 text-2xl font-black text-[#152033]">{value}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-3">
              {(sections.length ? sections : ['研究计划', '报告结构', '研报生成']).slice(0, 5).map((name, index) => (
                <div key={`${name}-${index}`} className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4">
                  <span className="text-xs font-extrabold text-slate-500">{name}</span>
                  <div className="h-3 overflow-hidden rounded-full bg-[#edf2f7]">
                    <div
                      className="h-full rounded-full bg-[#0b7d70]"
                      style={{ width: `${Math.max(32, 92 - index * 12)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {reportEdits.length > 0 && (
            <section className="mt-8 rounded-lg border border-[#b9ccff] bg-[#f8fbff] p-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#2457d6]">Report Revisions</div>
              <h3 className="mt-2 text-xl font-extrabold text-[#152033]">已应用到右侧研报的修改意见</h3>
              <div className="mt-5 space-y-3">
                {reportEdits.slice(-4).map((edit, index) => (
                  <div key={`${edit}-${index}`} className="rounded-lg border border-[#d8e5ff] bg-white px-4 py-3 text-sm font-bold leading-6 text-slate-600">
                    {edit}
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#e1e8f1] bg-white p-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">PLM Voices</div>
              <h3 className="mt-2 text-xl font-extrabold text-[#152033]">仿真顾客访谈摘要</h3>
              <div className="mt-5 space-y-3">
                {interviews.length ? interviews.slice(0, 3).map((item: any, index: number) => (
                  <div key={`${item?.persona_type || 'persona'}-${index}`} className="rounded-lg bg-[#f8fafc] p-4">
                    <div className="text-sm font-extrabold text-[#152033]">{compactText(item?.persona_type, `PLM 样本 ${index + 1}`)}</div>
                    <p className="mt-2 text-xs leading-6 text-slate-600">{compactText(item?.summary, '访谈摘要待整理。')}</p>
                  </div>
                )) : (
                  <p className="rounded-lg bg-[#f8fafc] p-4 text-sm leading-7 text-slate-600">
                    仿真顾客访谈结果会在研究计划完成后汇总到这里；当前不会用示例顾客替代真实输出。
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-[#e1e8f1] bg-white p-6">
              <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">Research Questions</div>
              <h3 className="mt-2 text-xl font-extrabold text-[#152033]">可继续追问的问题</h3>
              <div className="mt-5 space-y-3">
                {(researchQuestions.length ? researchQuestions : ['针对某一章节继续下钻', '追问某类 PLM 样本的判断依据', '查看某项结论对应的中间资源']).slice(0, 4).map((question, index) => (
                  <div key={`${question}-${index}`} className="flex gap-3 rounded-lg bg-[#f8fafc] p-4">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#eaf1ff] text-xs font-extrabold text-[#2457d6]">{index + 1}</span>
                    <span className="text-sm font-bold leading-6 text-slate-600">{String(question)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>

        <aside className="space-y-5">
          <section className="rounded-lg border border-[#e1e8f1] bg-[#f8fafc] p-5">
            <div className="mb-4 text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">At A Glance</div>
            {[
              ['目标用户', targetUser],
              ['Simu Plan', simuPlan?.name || '未配置'],
              ['研究模块', `${sections.length || 0} 个`],
              ['仿真样本', interviews.length ? `${interviews.length} 位` : '待汇总'],
              ['研报调整', `${reportEdits.length} 条`],
              ['中间资源', previewUrl ? '已生成' : '未生成'],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 border-b border-[#e1e8f1] py-3 last:border-b-0">
                <span className="text-xs font-extrabold text-slate-500">{label}</span>
                <span className="text-sm font-extrabold text-[#152033]">{value}</span>
              </div>
            ))}
          </section>

          <section className="rounded-lg border border-[#e1e8f1] bg-white p-5">
            <div className="mb-4 text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">Method</div>
            <div className="space-y-3 text-sm font-medium leading-7 text-slate-600">
              <p>调用已有 PLM 仿真顾客池与研究问题。</p>
              <p>结合需求规格、报告结构与生成资源。</p>
              <p>输出可下钻、可追问、可导出的 HTML 研报。</p>
            </div>
          </section>
        </aside>
      </div>
    </article>
  )
}

function StepOutput({ step, output }: { step: StepName; output: any }) {
  if (step === 'understand') {
    const rows: [string, string][] = ([
      ['研究类型', output?.product_type],
      ['目标用户', output?.target_user],
      ['核心问题', output?.core_problem],
      ['研究模块', Array.isArray(output?.sections) ? output.sections.join(' · ') : output?.sections],
      ['报告风格', output?.style],
    ] as [string, string][]).filter(([, v]) => v)

    return (
      <div className="max-h-36 space-y-1 overflow-y-auto rounded-md bg-white/60 pr-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2 text-xs">
            <span className="w-16 shrink-0 text-slate-400">{k}</span>
            <span className="text-slate-700">{v}</span>
          </div>
        ))}
      </div>
    )
  }

  if (step === 'architect') {
    const sections = output?.sections || []
    return (
      <div className="max-h-36 space-y-1 overflow-y-auto rounded-md bg-white/60 pr-1">
        <div className="text-xs text-slate-500">结构：{output?.layout}，{sections.length} 个章节</div>
        {sections.slice(0, 5).map((s: any) => (
          <div key={s.id} className="flex gap-2 text-xs text-slate-600">
            <span className="text-slate-400">{s.position}</span>
            <span>{s.name}</span>
            <span className="ml-auto text-slate-300">{s.component_type}</span>
          </div>
        ))}
      </div>
    )
  }

  if (step === 'generate') {
    const files: string[] = output?.files || []
    return (
      <div className="max-h-36 overflow-y-auto rounded-md bg-white/60 pr-1">
        <div className="mb-1 text-xs text-slate-500">已生成 {output?.file_count || 0} 个研报资源</div>
        <div className="max-h-32 space-y-0.5 overflow-y-auto">
          {files.map((f: string) => (
            <div key={f} className="truncate font-mono text-xs text-slate-500">{f}</div>
          ))}
        </div>
      </div>
    )
  }

  if (step === 'sandbox') {
    return <div className="font-mono text-xs text-[#3f73ff]">{output?.preview_url || '准备中...'}</div>
  }

  return null
}
