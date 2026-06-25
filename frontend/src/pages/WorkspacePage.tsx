import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { getStepStreamUrl, stepBack, submitModification } from '../lib/api'
import { AppHeader } from '../components/AppHeader'

// ── Types ──────────────────────────────────────────────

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
  understand: '需求分析',
  architect: '页面架构',
  generate: '代码生成',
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
  const [showFeedback, setShowFeedback] = useState(false)
  const [feedback, setFeedback] = useState('')

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const esRef = useRef<EventSource | null>(null)

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Run one step ──────────────────────────────

  const runStep = useCallback((stepIdx: number) => {
    if (!id) return
    esRef.current?.close()

    const step = STEPS[stepIdx]
    setCurrentStepIdx(stepIdx)
    setBusy(true)

    // Add system message + running step doc
    setMessages(prev => [
      ...prev,
      { type: 'system', text: `正在${STEP_LABEL[step]}...` } as ChatMsg,
      { type: 'step', step, label: STEP_LABEL[step], status: 'running', output: null } as StepDoc,
    ])

    const url = getStepStreamUrl(id, step)
    const es = new EventSource(url)
    esRef.current = es

    es.addEventListener('done', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      // Update the step doc to done
      setMessages(prev => prev.map(m =>
        isStepDoc(m) && m.step === step && m.status === 'running'
          ? { ...m, status: 'done', output: data.output }
          : m
      ))
      setBusy(false)
      if (step === 'sandbox' && data.output?.preview_url) {
        setPreviewUrl(data.output.preview_url)
      }
      es.close()
    })

    es.addEventListener('error', (e: MessageEvent) => {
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
      es.close()
    })
  }, [id])

  // Start first step on mount (only once, even in StrictMode)
  const startedRef = useRef(false)
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    runStep(0)
    return () => esRef.current?.close()
  }, [runStep])

  // ── Confirm / Back actions ────────────────────

  const handleConfirm = () => {
    const next = currentStepIdx + 1
    if (next < STEPS.length) {
      runStep(next)
    } else {
      // All steps done — switch to modify mode
      setMode('modifying')
      setMessages(prev => [...prev, { type: 'system', text: '✅ 页面已生成。你可以在下方输入修改意见继续调整。' } as ChatMsg])
    }
  }

  const handleBack = () => {
    setShowFeedback(true)
  }

  const handleBackWithFeedback = async () => {
    if (!id) return
    setShowFeedback(false)
    setBusy(true)
    try {
      const result = await stepBack(id, feedback || '请重新执行')
      setFeedback('')
      // Remove the last step doc + system message
      setMessages(prev => {
        const idx = prev.findLastIndex(m => isStepDoc(m) && (m as StepDoc).step === STEPS[currentStepIdx])
        if (idx >= 0) return prev.slice(0, idx)
        return prev
      })
      // Re-run the step
      const backIdx = STEPS.indexOf(result.back_to as StepName)
      runStep(backIdx)
    } catch {
      setBusy(false)
    }
  }

  // ── Modify chat ───────────────────────────────

  const handleChatSubmit = async () => {
    if (!id || !chatInput.trim() || busy) return
    const text = chatInput.trim()
    setChatInput('')
    setMessages(prev => [...prev, { type: 'user', text } as ChatMsg])
    setBusy(true)
    try {
      const result = await submitModification(id, text)
      setMessages(prev => [...prev, { type: 'agent', text: result.error ? `修改失败：${result.error}` : '已完成修改，预览已更新' } as ChatMsg])
      // Refresh iframe
      if (result.preview_url) {
        setPreviewUrl(result.preview_url + '?t=' + Date.now())
      }
    } catch {
      setMessages(prev => [...prev, { type: 'agent', text: '修改失败，请重试' } as ChatMsg])
    }
    setBusy(false)
  }

  // ── Render ────────────────────────────────────

  const currentStep = STEPS[currentStepIdx]

  return (
    <div className="h-screen flex flex-col bg-white">
      <AppHeader />
      <div className="flex-1 flex overflow-hidden">
        {/* ── Left Panel: conversation ── */}
        <div className="w-96 shrink-0 border-r border-zinc-200 flex flex-col bg-white">
          {/* Messages */}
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

                    {/* Confirm / Back buttons for the active completed step */}
                    {step.status === 'done' && step.step === currentStep && mode === 'generating' && (
                      <div className="flex gap-2 mt-2">
                        {currentStepIdx > 0 && (
                          <button
                            onClick={handleBack}
                            disabled={busy}
                            className="flex-1 py-1.5 text-xs border border-zinc-300 rounded-lg text-zinc-600 hover:bg-zinc-50 transition-colors"
                          >
                            ← 返回修改
                          </button>
                        )}
                        <button
                          onClick={handleConfirm}
                          disabled={busy}
                          className="flex-1 py-1.5 text-xs bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 transition-colors"
                        >
                          {currentStepIdx < STEPS.length - 1 ? '确认，继续 →' : '开始预览 →'}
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
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-700'
                  }`}>
                    {chat.text}
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Chat input (modify mode) */}
          {mode === 'modifying' && (
            <form
              onSubmit={e => { e.preventDefault(); handleChatSubmit() }}
              className="border-t border-zinc-200 p-3"
            >
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="输入修改意见... (Enter 发送)"
                disabled={busy}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleChatSubmit()
                  }
                }}
                className="w-full bg-zinc-100 border border-zinc-200 rounded-lg px-3 py-2 text-sm
                           text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400
                           disabled:opacity-50"
              />
            </form>
          )}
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

      {/* Feedback modal */}
      {showFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowFeedback(false)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-96 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-2">修改需求</h3>
            <p className="text-xs text-zinc-500 mb-4">请描述需要调整的地方，AI 将重新执行当前步骤。</p>
            <textarea
              value={feedback}
              onChange={e => setFeedback(e.target.value)}
              placeholder="例如：目标用户改成品牌企划人员..."
              rows={3}
              className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 resize-none mb-4"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowFeedback(false)} className="px-4 py-2 text-xs text-zinc-500 hover:text-zinc-700">
                取消
              </button>
              <button onClick={handleBackWithFeedback} className="px-4 py-2 text-xs bg-zinc-900 text-white rounded-lg hover:bg-zinc-800">
                确认返回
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
