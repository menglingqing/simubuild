import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { getStepStreamUrl, stepBack, submitModification, getProject, publishTemplate, clarifyDecision, getClarifyOptions } from '../lib/api'

// ── Types ──────────────────────────────────────────────

type StepName = 'clarify' | 'understand' | 'architect' | 'generate' | 'sandbox'
type Mode = 'clarifying' | 'generating' | 'modifying'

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
  clarify: '明确决策问题',
  understand: '需求分析专家',
  architect: '架构设计专家',
  generate: '工程化编程专家',
  sandbox: '启动预览',
}

function isStepDoc(m: Message): m is StepDoc {
  return m.type === 'step'
}

// ── Component ──────────────────────────────────────────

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

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const [subagentProgress, setSubagentProgress] = useState<{ persona: string; completed: number; total: number } | null>(null)

  // ── Socratic clarification ──
  interface ClarifyQuestion { question: string; options: string[] }
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyQuestion[]>([])
  const [clarifySelections, setClarifySelections] = useState<Record<number, number>>({})
  const [clarifyLoading, setClarifyLoading] = useState(false)

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Run one step ──────────────────────────────
  // understand: SSE (for subagent progress)
  // others: fetch+JSON

  const runStep = useCallback(async (stepIdx: number) => {
    if (!id) return

    const step = STEPS[stepIdx]
    setCurrentStepIdx(stepIdx)
    setBusy(true)
    setSubagentProgress(null)

    setMessages(prev => [
      ...prev,
      { type: 'system', text: `正在调度${STEP_LABEL[step]}执行...` } as ChatMsg,
      { type: 'step', step, label: STEP_LABEL[step], status: 'running', output: null } as StepDoc,
    ])

    if (step === 'understand') {
      // ── SSE for understand (has subagent progress) ──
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

      // Ignore connection-level onerror during LLM execution (long silence).
      // EventSource fires onerror on timeout; we wait for explicit done/error events.
      es.onerror = () => {
        if (!resolved) return  // LLM still working, ignore timeout
        setBusy(false)
        setSubagentProgress(null)
        es.close()
      }
    } else {
      // ── fetch+JSON for other steps ──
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

  // Start first step once id is available.
  // If project already has a preview, skip generation and show existing result.
  const startedRef = useRef(false)
  useEffect(() => {
    if (!id || startedRef.current) return
    startedRef.current = true

    // Check if this is an existing completed project
    getProject(id).then(project => {
      if (project.preview_url) {
        // Existing project with preview — show it directly in modifying mode
        setPreviewUrl(project.preview_url)
        setMode('modifying')
        // Reconstruct step docs as done
        const doneSteps: Message[] = []
        if (project.requirement_spec) {
          doneSteps.push(
            { type: 'system', text: '已加载历史项目' } as ChatMsg,
            { type: 'step', step: 'understand', label: '需求分析', status: 'done', output: project.requirement_spec } as StepDoc,
            { type: 'step', step: 'architect', label: '页面架构', status: 'done', output: project.page_blueprint } as StepDoc,
            { type: 'step', step: 'generate', label: '代码生成', status: 'done', output: { file_count: '?', files: [] } } as StepDoc,
            { type: 'step', step: 'sandbox', label: '启动预览', status: 'done', output: { preview_url: project.preview_url } } as StepDoc,
            { type: 'system', text: '✅ 预览已就绪，在下方输入修改意见继续调整。' } as ChatMsg,
          )
          setMessages(doneSteps)
          setCurrentStepIdx(3) // All done
        }
      } else {
        // New project — load Socratic options
        setMode('clarifying')
        setClarifyLoading(true)
        getProject(id).then(p => {
          getClarifyOptions(id, p.prompt).then(r => {
            setClarifyQuestions(r.questions || [])
          }).catch(() => {}).finally(() => setClarifyLoading(false))
        }).catch(() => setClarifyLoading(false))
      }
    }).catch(() => {
      setMode('clarifying')
      setClarifyLoading(true)
      if (id) {
        getClarifyOptions(id, '').then(res => {
          setClarifyQuestions(res.questions || [])
        }).catch(() => {}).finally(() => setClarifyLoading(false))
      }
    })
  }, [id, runStep])

  // ── Confirm / Back actions ────────────────────

  const handleConfirm = () => {
    const next = currentStepIdx + 1
    if (next < STEPS.length) {
      runStep(next)
    } else {
      // All steps done — switch to modify mode
      setMode('modifying')
      setMessages(prev => [...prev, { type: 'system', text: '✅ 页面已生成，在下方输入修改意见继续调整。' } as ChatMsg])
    }
  }

  // ── Publish ──────────────────────────────────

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
        text: `📤 ${result.message}（ID: ${result.item_id}）`,
      } as ChatMsg])
    } catch (e: any) {
      alert(e.message || '发布失败')
    }
    setPublishing(false)
  }

  // ── Clarify confirm ──────────────────────────

  async function handleClarifyConfirm() {
    const answers = clarifyQuestions.map((q, i) => q.options[clarifySelections[i] ?? 0])
    try { await clarifyDecision(id!, answers) } catch {}
    setMessages([
      { type: 'system', text: '决策问题已明确，开始仿真顾客调研...' } as ChatMsg,
    ])
    setMode('generating')
    runStep(0)
  }

  // ── Chat submit (works in both generating & modifying modes) ──

  const handleChatSubmit = async () => {
    if (!id || !chatInput.trim() || busy) return
    const text = chatInput.trim()
    setChatInput('')
    setMessages(prev => [...prev, { type: 'user', text } as ChatMsg])
    setBusy(true)

    // During clarification, chat input submits modification feedback (skip clarify)
    if (mode === 'clarifying') {
      setBusy(false)
      return  // Clarification uses chip selection, not text input
    }

    if (mode === 'generating') {
      // During generation: send feedback to re-run current step
      try {
        const result = await stepBack(id, text)
        // Remove current step's messages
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
      // Modifying mode: send as modification
      try {
        const result = await submitModification(id, text)
        setMessages(prev => [...prev, { type: 'agent', text: result.error ? `修改失败：${result.error}` : '已完成修改，预览已更新' } as ChatMsg])
        if (result.preview_url) {
          setPreviewUrl(result.preview_url + '?t=' + Date.now())
        }
      } catch {
        setMessages(prev => [...prev, { type: 'agent', text: '修改失败，请重试' } as ChatMsg])
      }
    }
    setBusy(false)
  }

  // ── Render ────────────────────────────────────

  const currentStep = STEPS[currentStepIdx]
  const currentStepDoc = messages.find(m =>
    isStepDoc(m) && (m as StepDoc).step === currentStep
  ) as StepDoc | undefined

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Header with publish button */}
      <header className="border-b border-zinc-200 px-6 py-3 flex items-center justify-between shrink-0">
        <span className="text-lg font-bold tracking-tight text-zinc-900">SimuBuild</span>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowPublish(true)}
            disabled={mode !== 'modifying'}
            className="text-xs px-4 py-1.5 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800
                       disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >
            发布
          </button>
        </div>
      </header>
      <div className="flex-1 flex overflow-hidden">
        {/* ── Left Panel: conversation ── */}
        <div className="w-96 shrink-0 border-r border-zinc-200 flex flex-col bg-white">
          {/* Clarification UI */}
          {mode === 'clarifying' && (
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="text-center">
                <div className="text-3xl mb-3">🧭</div>
                <h2 className="text-lg font-bold text-slate-800">先理清决策问题</h2>
                <p className="text-sm text-slate-400 mt-1">选择最符合你情况的选项，帮你收拢调研方向</p>
              </div>

              {clarifyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="w-5 h-5 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin" />
                </div>
              ) : (
                <>
                  {clarifyQuestions.map((q, qi) => (
                    <div key={qi} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-xs font-bold grid place-items-center shrink-0">{qi + 1}</span>
                        <h3 className="text-sm font-semibold text-slate-700">{q.question}</h3>
                      </div>
                      <div className="space-y-1.5 pl-7">
                        {q.options.map((opt, oi) => {
                          const selected = clarifySelections[qi] === oi
                          return (
                            <button
                              key={oi}
                              onClick={() => setClarifySelections(prev => ({ ...prev, [qi]: oi }))}
                              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm border transition-all ${
                                selected
                                  ? 'border-blue-400 bg-blue-50 text-blue-700 font-medium'
                                  : 'border-zinc-200 bg-white text-slate-600 hover:border-zinc-300'
                              }`}
                            >
                              {opt}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}

                  <button
                    onClick={handleClarifyConfirm}
                    disabled={clarifyQuestions.length === 0 || Object.keys(clarifySelections).length < clarifyQuestions.length}
                    className="w-full py-2.5 bg-[#115cff] text-white rounded-lg font-semibold text-sm shadow-[0_8px_18px_rgba(17,92,255,0.2)] hover:bg-blue-700 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    确认，开始仿真调研
                  </button>
                </>
              )}
            </div>
          )}

          {/* Messages (generating / modifying modes) */}
          {mode !== 'clarifying' && (<>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, i) => {
              if (m.type === 'system') {
                return (
                  <div key={i} className="text-center">
                    <span className="text-xs text-zinc-400 bg-zinc-100 rounded-full px-3 py-1">
                      {(m as ChatMsg).text}
                    </span>
                  </div>
                )
              }

              if (m.type === 'step') {
                const step = m as StepDoc
                return (
                  <div key={i}>
                    <div className={`rounded-xl p-4 border ${
                      step.status === 'running' ? 'border-blue-200 bg-blue-50/50' :
                      step.status === 'error' ? 'border-red-200 bg-red-50' :
                      'border-zinc-200 bg-zinc-50'
                    }`}>
                      <div className="flex items-center gap-2 mb-2">
                        {step.status === 'running' ? (
                          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                        ) : step.status === 'done' ? (
                          <span className="text-green-500 text-sm">✓</span>
                        ) : (
                          <span className="text-red-500 text-sm">✗</span>
                        )}
                        <span className="text-sm font-medium text-zinc-700">{step.label}</span>
                      </div>
                      {step.status === 'done' && step.output && (
                        <StepOutput step={step.step} output={step.output} />
                      )}
                      {step.status === 'error' && step.error && (
                        <p className="text-xs text-red-500">{step.error}</p>
                      )}
                    </div>

                    {/* Confirm button for the active completed step */}
                    {step.status === 'done' && step.step === currentStep && mode === 'generating' && (
                      <div className="flex gap-2 mt-2">
                        <button
                          onClick={handleConfirm}
                          disabled={busy}
                          className="flex-1 py-1.5 text-xs bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
                        >
                          {currentStepIdx < STEPS.length - 1 ? '确认，继续下一步 →' : '完成，开始预览 →'}
                        </button>
                      </div>
                    )}
                  </div>
                )
              }

              // Chat messages
              const chat = m as ChatMsg
              return (
                <div key={i} className={`text-sm ${chat.type === 'user' ? 'text-right' : ''}`}>
                  <div className={`inline-block max-w-[85%] rounded-xl px-3 py-2 ${
                    chat.type === 'user'
                      ? 'bg-blue-500 text-white'
                      : 'bg-zinc-100 text-zinc-700'
                  }`}>
                    {chat.text}
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Agent status bar */}
          <div className="border-t border-zinc-200 px-4 py-2.5 flex items-center gap-2">
            {busy ? (
              subagentProgress ? (
                <>
                  <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin shrink-0" />
                  <span className="text-xs text-zinc-500">
                    👤 仿真顾客调研中 ({subagentProgress.completed}/{subagentProgress.total}) — {subagentProgress.persona}
                  </span>
                </>
              ) : (
                <>
                  <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin shrink-0" />
                  <span className="text-xs text-zinc-500">
                    {mode === 'generating'
                      ? `${STEP_LABEL[currentStep]} 正在执行...`
                      : '代码优化专家 正在修改页面...'}
                  </span>
                </>
              )
            ) : currentStepDoc?.status === 'error' ? (
              <>
                <span className="text-xs text-red-400 shrink-0">⚠️</span>
                <span className="text-xs text-red-400">步骤失败 — 输入修改意见后 Enter 重试</span>
              </>
            ) : mode === 'generating' && currentStepDoc?.status === 'done' ? (
              <>
                <span className="text-xs text-green-500 shrink-0">✓</span>
                <span className="text-xs text-zinc-500">
                  {STEP_LABEL[currentStep]}完成 — 请确认或输入修改意见后 Enter
                </span>
              </>
            ) : (
              <div className="flex items-center gap-2 w-full">
                <span className="text-xs text-zinc-400 shrink-0">💬</span>
                <span className="text-xs text-zinc-400">输入修改意见，Enter 发送</span>
              </div>
            )}
          </div>
          </>)}
          {/* Always-visible chat input */}
          <form
            onSubmit={e => { e.preventDefault(); handleChatSubmit() }}
            className="border-t border-zinc-200 p-3"
          >
            <input
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder={mode === 'clarifying' ? '回答上面的问题... (Enter 发送)' : '描述你想要的修改...'}
              disabled={busy}
              className="w-full bg-zinc-100 border border-zinc-200 rounded-lg px-3 py-2 text-sm
                         text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400
                         disabled:opacity-50"
            />
          </form>
        </div>

        {/* ── Right Panel: preview ── */}
        <div className="flex-1 bg-zinc-100 flex items-center justify-center">
          {previewUrl ? (
            <iframe src={previewUrl} className="w-full h-full border-0" title="Preview" />
          ) : (
            <div className="text-center text-zinc-400">
              <div className="text-4xl mb-3">👀</div>
              <p className="text-sm">预览将在代码生成后展示</p>
              <p className="text-xs text-zinc-300 mt-1">Agent 正在左侧工作...</p>
            </div>
          )}
        </div>
      </div>

      {/* Publish dialog */}
      {showPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPublish(false)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-96 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-4">发布到广场</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-500">模板名称 *</label>
                <input
                  value={publishName}
                  onChange={e => setPublishName(e.target.value)}
                  placeholder="例如：爆款基因分析看板"
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm mt-1 focus:outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500">描述</label>
                <textarea
                  value={publishDesc}
                  onChange={e => setPublishDesc(e.target.value)}
                  placeholder="描述这个模板的功能和适用场景..."
                  rows={2}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm mt-1 resize-none focus:outline-none focus:border-zinc-400"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500">标签（逗号分隔）</label>
                <input
                  value={publishTags}
                  onChange={e => setPublishTags(e.target.value)}
                  placeholder="服装, 爆款, 企划"
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm mt-1 focus:outline-none focus:border-zinc-400"
                />
              </div>
            </div>
            <p className="text-xs text-zinc-400 mt-4">提交后将进入审核队列，审核通过后出现在广场中。</p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowPublish(false)} className="px-4 py-2 text-xs text-zinc-500 hover:text-zinc-700">
                取消
              </button>
              <button
                onClick={handlePublish}
                disabled={publishing || !publishName.trim()}
                className="px-4 py-2 text-xs bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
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

// ── Step output renderers ─────────────────────────────

function StepOutput({ step, output }: { step: StepName; output: any }) {
  if (step === 'understand') {
    const rows: [string, string][] = ([
      ['页面类型', output?.product_type],
      ['目标用户', output?.target_user],
      ['核心问题', output?.core_problem],
      ['页面模块', Array.isArray(output?.sections) ? output.sections.join(' · ') : output?.sections],
      ['视觉风格', output?.style],
    ] as [string, string][]).filter(([, v]) => v)

    return (
      <div className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="text-xs flex gap-2">
            <span className="text-zinc-400 w-16 shrink-0">{k}</span>
            <span className="text-zinc-700">{v}</span>
          </div>
        ))}
      </div>
    )
  }

  if (step === 'architect') {
    const sections = output?.sections || []
    return (
      <div className="space-y-1">
        <div className="text-xs text-zinc-500">布局：{output?.layout}，{sections.length} 个区块</div>
        {sections.slice(0, 5).map((s: any) => (
          <div key={s.id} className="text-xs text-zinc-600 flex gap-2">
            <span className="text-zinc-400">{s.position}</span>
            <span>{s.name}</span>
            <span className="text-zinc-300 ml-auto">{s.component_type}</span>
          </div>
        ))}
        {sections.length > 5 && <div className="text-xs text-zinc-400">...还有 {sections.length - 5} 个</div>}
      </div>
    )
  }

  if (step === 'generate') {
    const files: string[] = output?.files || []
    return (
      <div>
        <div className="text-xs text-zinc-500 mb-1">已生成 {output?.file_count || 0} 个文件</div>
        <div className="space-y-0.5 max-h-32 overflow-y-auto">
          {files.map((f: string) => (
            <div key={f} className="text-xs text-zinc-500 font-mono truncate">{f}</div>
          ))}
        </div>
      </div>
    )
  }

  if (step === 'sandbox') {
    return <div className="text-xs text-blue-500 font-mono">{output?.preview_url || '准备中...'}</div>
  }

  return null
}
