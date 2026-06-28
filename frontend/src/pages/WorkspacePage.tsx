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

function blueprintSections(reportBlueprint: any) {
  return asArray(reportBlueprint?.sections)
    .map((section: any, index: number) => ({
      id: section?.id || `section_${index + 1}`,
      name: compactText(section?.name, `研究章节 ${index + 1}`),
      description: compactText(section?.description, '该章节由研究结构生成，等待进一步归纳。'),
      type: compactText(section?.component_type, 'analysis'),
      dataBinding: compactText(section?.data_binding, 'PLM 访谈与研究资料'),
    }))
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
  const [activeSection, setActiveSection] = useState('executive-summary')
  const [openEvidence, setOpenEvidence] = useState('evidence-method')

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
  const structuredSections = blueprintSections(reportBlueprint)
  const interviews = asArray(requirementSpec?.customer_insights?.interviews)
  const researchQuestions = asArray(requirementSpec?.research_questions || requirementSpec?.customer_insights?.research_questions)
  const personaPools = asArray(requirementSpec?.persona_pools)
  const simuPlan = requirementSpec?.simu_plan || {}
  const files = asArray(generatedOutput?.files)
  const title = compactText(titleOverride || reportBlueprint?.title || requirementSpec?.product_type, '交互式研究报告')
  const coreProblem = compactText(requirementSpec?.core_problem, '已完成研究流程，正在沉淀为可下钻、可追问、可导出的 HTML 研报。')
  const targetUser = compactText(requirementSpec?.target_user)
  const dataEntities = asArray(requirementSpec?.data_entities)
  const keyInteractions = asArray(requirementSpec?.key_interactions)
  const reportSections = [
    {
      id: 'executive-summary',
      nav: '结论',
      eyebrow: 'Executive Summary',
      title: '先回答：这项研究要帮助团队判断什么',
      thesis: coreProblem,
    },
    {
      id: 'research-design',
      nav: '方法',
      eyebrow: 'Research Design',
      title: '研究设计：从业务问题到 PLM 访谈任务',
      thesis: `目标使用者是${targetUser}。系统将研究问题拆解为可访谈、可验证、可追问的结构化任务。`,
    },
    {
      id: 'plm-panel',
      nav: '样本',
      eyebrow: 'Synthetic Consumer Panel',
      title: 'PLM 样本：用已订阅顾客池生成可追问消费者视角',
      thesis: interviews.length
        ? `本次已完成 ${interviews.length} 位 PLM 仿真顾客访谈，下面保留样本摘要和可展开原声。`
        : '仿真顾客访谈结果会在研究计划完成后汇总到这里；不会用示例顾客替代真实输出。',
    },
    ...structuredSections.slice(0, 5).map((section, index) => ({
      id: section.id,
      nav: `洞察${index + 1}`,
      eyebrow: 'Insight Chapter',
      title: section.name,
      thesis: section.description,
    })),
    {
      id: 'evidence-map',
      nav: '证据',
      eyebrow: 'Evidence Map',
      title: '证据地图：中间资源不是最终报告，而是可下钻依据',
      thesis: '生成的 HTML 资源、章节结构和 PLM 原声共同构成本研报的证据层。用户可以在这里进入中间资源继续核查。',
    },
  ]
  const active = reportSections.find(section => section.id === activeSection) || reportSections[0]
  const evidenceItems = [
    {
      id: 'evidence-method',
      title: '研究方法与配置',
      body: `${simuPlan?.name ? `${simuPlan.name}，并发 ${simuPlan.concurrency || '-'} PLM。` : '未配置 Simu Plan。'}${personaPools.length ? `调用顾客池：${personaPools.map((pool: any) => pool.name).join('、')}。` : ''}`,
    },
    {
      id: 'evidence-questions',
      title: '研究问题',
      body: researchQuestions.length ? researchQuestions.join(' / ') : '研究问题待结构化输出。',
    },
    {
      id: 'evidence-assets',
      title: '生成资源',
      body: files.length ? files.slice(0, 8).join('、') : '暂无生成资源清单。',
    },
  ]

  return (
    <article className="overflow-hidden rounded-lg border border-[#dfe6ef] bg-white shadow-[0_18px_48px_rgba(39,58,92,0.08)]">
      <header className="border-b border-[#e5ebf3] px-10 py-11">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div className="text-xs font-extrabold uppercase tracking-[0.22em] text-[#0b7d70]">Structured Interactive Research Report</div>
          <div className="rounded-full bg-[#f1f5f9] px-4 py-1 text-xs font-extrabold text-slate-500">Draft v0.9 · 2026.06</div>
        </div>
        <h2 className="max-w-5xl text-4xl font-extrabold leading-tight tracking-tight text-[#152033]">{title}</h2>
        <p className="mt-5 max-w-5xl text-base font-medium leading-8 text-slate-600">
          这不是固定模板页，而是由研究计划、PLM 访谈、章节结构和证据资源共同生成的结构化研报。HTML 版本在传统研究报告基础上增加目录跳转、章节切换、证据展开和原声下钻。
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

      <div className="grid gap-8 px-10 py-9 lg:grid-cols-[220px_minmax(0,1fr)_310px]">
        <nav className="hidden lg:block">
          <div className="sticky top-6 rounded-lg border border-[#e1e8f1] bg-[#f8fafc] p-3">
            <div className="mb-3 px-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-400">Report Index</div>
            <div className="space-y-1">
              {reportSections.map((section, index) => (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={`grid w-full grid-cols-[28px_1fr] items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-extrabold transition-colors ${
                    activeSection === section.id ? 'bg-[#eaf1ff] text-[#2457d6]' : 'text-slate-500 hover:bg-white'
                  }`}
                >
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span>{section.nav}</span>
                </button>
              ))}
            </div>
          </div>
        </nav>

        <main className="min-w-0">
          <section className="rounded-lg border border-[#e1e8f1] bg-white p-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#0b7d70]">{active.eyebrow}</div>
                <h3 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-[#152033]">{active.title}</h3>
              </div>
              {previewUrl && (
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#d8e1ee] bg-white px-4 text-xs font-extrabold text-slate-700 hover:border-[#3f73ff] hover:text-[#2457d6]"
                >
                  查看中间资源
                </a>
              )}
            </div>
            <p className="border-l-4 border-[#0b7d70] pl-5 text-lg font-bold leading-9 text-[#31405f]">{active.thesis}</p>

            {activeSection === 'executive-summary' && (
              <div className="mt-7 grid gap-4 md:grid-cols-3">
                {[
                  ['研究目标', coreProblem],
                  ['目标对象', targetUser],
                  ['结构化章节', sections.length ? sections.slice(0, 4).join('、') : '待生成'],
                ].map(([label, body]) => (
                  <article key={label} className="rounded-lg border border-[#e1e8f1] bg-[#fbfdff] p-5">
                    <div className="mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-slate-400">{label}</div>
                    <p className="text-sm font-bold leading-7 text-slate-700">{body}</p>
                  </article>
                ))}
              </div>
            )}

            {activeSection === 'research-design' && (
              <div className="mt-7 grid gap-5 md:grid-cols-2">
                <article className="rounded-lg bg-[#f8fafc] p-5">
                  <h4 className="mb-4 text-sm font-extrabold text-[#152033]">核心研究问题</h4>
                  <div className="space-y-3">
                    {(researchQuestions.length ? researchQuestions : [coreProblem]).map((question, index) => (
                      <div key={`${question}-${index}`} className="flex gap-3 text-sm font-bold leading-6 text-slate-600">
                        <span className="text-[#3f73ff]">{index + 1}.</span>
                        <span>{String(question)}</span>
                      </div>
                    ))}
                  </div>
                </article>
                <article className="rounded-lg bg-[#f8fafc] p-5">
                  <h4 className="mb-4 text-sm font-extrabold text-[#152033]">研究输入</h4>
                  <div className="space-y-3 text-sm font-bold leading-6 text-slate-600">
                    <p>数据对象：{dataEntities.length ? dataEntities.join('、') : 'PLM 访谈、趋势资料、商品资料'}</p>
                    <p>关键交互：{keyInteractions.length ? keyInteractions.join('、') : '追问、下钻、查看证据、导出'}</p>
                    <p>研究章节：{sections.length ? sections.join('、') : '待生成'}</p>
                  </div>
                </article>
              </div>
            )}

            {activeSection === 'plm-panel' && (
              <div className="mt-7 space-y-4">
                {interviews.length ? interviews.map((item: any, index: number) => (
                  <details key={`${item?.persona_type || 'persona'}-${index}`} className="rounded-lg border border-[#e1e8f1] bg-white p-5" open={index === 0}>
                    <summary className="cursor-pointer text-base font-extrabold text-[#152033]">
                      {compactText(item?.persona_type, `PLM 样本 ${index + 1}`)}
                      <span className="ml-3 text-xs font-bold text-slate-400">展开查看原声</span>
                    </summary>
                    <p className="mt-3 text-sm font-bold leading-7 text-slate-600">{compactText(item?.summary, '访谈摘要待整理。')}</p>
                    <div className="mt-4 space-y-3">
                      {asArray(item?.responses).slice(0, 4).map((response: any, responseIndex: number) => (
                        <div key={`${response?.question}-${responseIndex}`} className="rounded-lg bg-[#f8fafc] p-4">
                          <div className="text-xs font-extrabold text-slate-500">{compactText(response?.question, `问题 ${responseIndex + 1}`)}</div>
                          <p className="mt-2 text-sm leading-7 text-slate-700">{compactText(response?.answer, '原声待整理。')}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                )) : (
                  <div className="rounded-lg bg-[#f8fafc] p-5 text-sm font-bold leading-7 text-slate-600">PLM 访谈完成后，这里会出现可展开的顾客原声、样本画像和访谈摘要。</div>
                )}
              </div>
            )}

            {structuredSections.some(section => section.id === activeSection) && (
              <div className="mt-7 grid gap-4 md:grid-cols-2">
                <article className="rounded-lg bg-[#f8fafc] p-5">
                  <h4 className="mb-3 text-sm font-extrabold text-[#152033]">该章节要解释什么</h4>
                  <p className="text-sm font-bold leading-7 text-slate-600">{active.thesis}</p>
                </article>
                <article className="rounded-lg bg-[#f8fafc] p-5">
                  <h4 className="mb-3 text-sm font-extrabold text-[#152033]">交互建议</h4>
                  <p className="text-sm font-bold leading-7 text-slate-600">支持展开证据、查看关联 PLM 原声、跳转中间资源，并允许在左侧继续追问该章节。</p>
                </article>
              </div>
            )}

            {activeSection === 'evidence-map' && (
              <div className="mt-7 space-y-3">
                {evidenceItems.map(item => (
                  <button
                    key={item.id}
                    onClick={() => setOpenEvidence(openEvidence === item.id ? '' : item.id)}
                    className="w-full rounded-lg border border-[#e1e8f1] bg-white p-5 text-left"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <h4 className="text-sm font-extrabold text-[#152033]">{item.title}</h4>
                      <span className="text-xs font-extrabold text-[#2457d6]">{openEvidence === item.id ? '收起' : '展开'}</span>
                    </div>
                    {openEvidence === item.id && <p className="mt-3 text-sm font-bold leading-7 text-slate-600">{item.body}</p>}
                  </button>
                ))}
              </div>
            )}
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

          <section className="mt-8 rounded-lg border border-[#e1e8f1] bg-white p-6">
            <div className="text-xs font-extrabold uppercase tracking-[0.18em] text-slate-400">All Chapters</div>
            <h3 className="mt-2 text-xl font-extrabold text-[#152033]">完整报告结构</h3>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {reportSections.map((section, index) => (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className="rounded-lg border border-[#e1e8f1] bg-[#fbfdff] p-4 text-left hover:border-[#b9ccff]"
                >
                  <div className="text-xs font-black text-[#3f73ff]">{String(index + 1).padStart(2, '0')}</div>
                  <div className="mt-2 text-sm font-extrabold text-[#152033]">{section.title}</div>
                </button>
              ))}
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
