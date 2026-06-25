import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getStepStreamUrl, stepBack } from '../lib/api'
import { AppHeader } from '../components/AppHeader'

type StepStatus = 'idle' | 'running' | 'done' | 'error'

interface StepState {
  status: StepStatus
  output: any | null
  error: string | null
}

const STEPS = ['understand', 'architect', 'generate', 'sandbox'] as const
type Step = (typeof STEPS)[number]

const STEP_LABELS: Record<Step, string> = {
  understand: '需求分析',
  architect: '页面架构',
  generate: '代码生成',
  sandbox: '启动预览',
}

export function GeneratingPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [currentStep, setCurrentStep] = useState<Step>('understand')
  const [stepStates, setStepStates] = useState<Record<Step, StepState>>({
    understand: { status: 'idle', output: null, error: null },
    architect: { status: 'idle', output: null, error: null },
    generate: { status: 'idle', output: null, error: null },
    sandbox: { status: 'idle', output: null, error: null },
  })
  const [feedback, setFeedback] = useState('')
  const [showFeedback, setShowFeedback] = useState(false)
  const esRef = useRef<EventSource | null>(null)

  // Run one step
  const runStep = useCallback((step: Step) => {
    if (!id) return

    esRef.current?.close()

    setCurrentStep(step)
    setStepStates(prev => ({ ...prev, [step]: { status: 'running', output: null, error: null } }))

    const url = getStepStreamUrl(id, step)
    const es = new EventSource(url)
    esRef.current = es

    es.addEventListener('done', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      setStepStates(prev => ({
        ...prev,
        [step]: { status: 'done', output: data.output, error: null },
      }))
      es.close()
    })

    es.addEventListener('error', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data)
        setStepStates(prev => ({
          ...prev,
          [step]: { status: 'error', output: null, error: data.message || 'Unknown error' },
        }))
      } catch {
        setStepStates(prev => ({
          ...prev,
          [step]: { status: 'error', output: null, error: '连接失败' },
        }))
      }
      es.close()
    })
  }, [id])

  // Start first step on mount
  useEffect(() => {
    runStep('understand')
    return () => esRef.current?.close()
  }, [runStep])

  // Move to next step
  const handleConfirm = () => {
    const idx = STEPS.indexOf(currentStep)
    if (idx < STEPS.length - 1) {
      runStep(STEPS[idx + 1])
    } else {
      const previewUrl = stepStates.sandbox.output?.preview_url
      if (previewUrl && id) {
        navigate(`/projects/${id}/preview`)
      }
    }
  }

  // Go back with feedback
  const handleBack = () => setShowFeedback(true)

  const handleBackWithFeedback = async () => {
    if (!id) return
    setShowFeedback(false)
    try {
      const result = await stepBack(id, feedback || '请重新执行')
      setFeedback('')
      runStep(result.back_to as Step)
    } catch {
      const idx = STEPS.indexOf(currentStep)
      if (idx > 0) runStep(STEPS[idx - 1])
    }
  }

  const currentState = stepStates[currentStep]
  const doneCount = Object.values(stepStates).filter(s => s.status === 'done').length

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {currentState.status === 'running'
              ? '🔄 正在生成你的页面...'
              : currentState.status === 'error'
              ? '⚠️ 步骤失败'
              : doneCount === 4
              ? '✅ 所有步骤完成'
              : '📋 请确认生成结果'}
          </h1>
          <p className="text-sm text-zinc-500">
            步骤 {STEPS.indexOf(currentStep) + 1}/4 · {STEP_LABELS[currentStep]}
          </p>
        </div>

        {/* Progress bar */}
        <div className="max-w-lg mx-auto flex gap-1">
          {STEPS.map((step) => {
            const s = stepStates[step]
            let bg = 'bg-zinc-800'
            if (s.status === 'done') bg = 'bg-green-500'
            else if (s.status === 'error') bg = 'bg-red-500'
            else if (step === currentStep && s.status === 'running') bg = 'bg-blue-500 animate-pulse'
            return (
              <div key={step} className="flex-1">
                <div className={`h-1 rounded-full ${bg} transition-colors`} />
                <div className="text-[10px] text-zinc-600 mt-1 text-center">{STEP_LABELS[step as Step]}</div>
              </div>
            )
          })}
        </div>

        {/* Step output document */}
        {currentState.status === 'done' && currentState.output && (
          <StepDocument step={currentStep} output={currentState.output} />
        )}

        {/* Loading */}
        {currentState.status === 'running' && (
          <div className="flex items-center justify-center gap-3 py-12 text-zinc-500">
            <div className="w-5 h-5 border-2 border-zinc-600 border-t-zinc-300 rounded-full animate-spin" />
            <span className="text-sm">Agent 正在工作中...</span>
          </div>
        )}

        {/* Error + retry */}
        {currentState.status === 'error' && (
          <div className="max-w-lg mx-auto p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
            <p className="text-sm text-red-400">{currentState.error}</p>
            <button
              onClick={() => runStep(currentStep)}
              className="mt-3 text-xs px-4 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-500 transition-colors"
            >
              重试
            </button>
          </div>
        )}

        {/* Confirm / Back buttons */}
        {currentState.status === 'done' && (
          <div className="flex justify-center gap-3">
            {currentStep !== 'understand' && (
              <button
                onClick={handleBack}
                className="px-5 py-2.5 border border-zinc-700 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors text-sm"
              >
                ← 返回上一步
              </button>
            )}
            <button
              onClick={handleConfirm}
              className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium hover:bg-zinc-200 transition-colors text-sm"
            >
              {currentStep === 'sandbox' ? '查看预览 →' : '确认，继续下一步 →'}
            </button>
          </div>
        )}

        {/* Feedback modal */}
        {showFeedback && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => setShowFeedback(false)} />
            <div className="relative bg-zinc-900 border border-zinc-700 rounded-xl p-6 w-96 shadow-2xl">
              <h3 className="text-sm font-medium text-zinc-200 mb-2">返回上一步</h3>
              <p className="text-xs text-zinc-500 mb-4">
                请描述需要调整的地方（可选），AI 将根据你的反馈重新执行。
              </p>
              <textarea
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="例如：目标用户改成品牌企划人员..."
                rows={3}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-500 resize-none mb-4"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowFeedback(false)}
                  className="px-4 py-2 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleBackWithFeedback}
                  className="px-4 py-2 text-xs bg-zinc-100 text-zinc-900 rounded-lg hover:bg-zinc-200 transition-colors"
                >
                  确认返回
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  )
}

// ── Document renderers per step ──────────────────────────────

function StepDocument({ step, output }: { step: Step; output: any }) {
  return (
    <div className="max-w-xl mx-auto bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4">
      <h3 className="text-sm font-semibold text-zinc-300 flex items-center gap-2">
        <span className="w-5 h-5 rounded bg-green-500/20 text-green-400 flex items-center justify-center text-xs">✓</span>
        {STEP_LABELS[step]} — 生成结果
      </h3>

      {step === 'understand' && <UnderstandDoc spec={output} />}
      {step === 'architect' && <ArchitectDoc blueprint={output} />}
      {step === 'generate' && <GenerateDoc info={output} />}
      {step === 'sandbox' && <SandboxDoc info={output} />}
    </div>
  )
}

function UnderstandDoc({ spec }: { spec: Record<string, any> }) {
  const rows: [string, string][] = ([
    ['页面类型', spec?.product_type],
    ['目标用户', spec?.target_user],
    ['核心问题', spec?.core_problem],
    ['页面模块', Array.isArray(spec?.sections) ? spec.sections.join(' · ') : spec?.sections],
    ['视觉风格', spec?.style],
    ['数据类型', Array.isArray(spec?.data_entities) ? spec.data_entities.join(' · ') : spec?.data_entities],
    ['关键操作', Array.isArray(spec?.key_interactions) ? spec.key_interactions.join(' · ') : spec?.key_interactions],
  ] as [string, string][]).filter(([, v]) => v)

  return (
    <div className="space-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-3 text-sm">
          <span className="text-zinc-500 w-20 shrink-0">{label}</span>
          <span className="text-zinc-200">{value}</span>
        </div>
      ))}
    </div>
  )
}

function ArchitectDoc({ blueprint }: { blueprint: Record<string, any> }) {
  const sections = blueprint?.sections || []
  return (
    <div className="space-y-4">
      <div className="flex gap-6 text-sm">
        <span className="text-zinc-500">布局</span>
        <span className="text-zinc-200 font-mono">{blueprint?.layout}</span>
      </div>
      <div>
        <span className="text-xs text-zinc-500 block mb-2">页面区块 ({sections.length})</span>
        <div className="space-y-1">
          {sections.map((s: any) => (
            <div key={s.id} className="flex items-center gap-3 text-sm bg-zinc-800 rounded-lg px-3 py-2">
              <span className="text-xs text-zinc-600 w-16">{s.position}</span>
              <span className="text-zinc-300">{s.name}</span>
              <span className="text-xs text-zinc-600 ml-auto">{s.component_type}</span>
              <span className="text-xs text-zinc-700">{s.width_percent}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function GenerateDoc({ info }: { info: Record<string, any> }) {
  const files: string[] = info?.files || []
  return (
    <div className="space-y-2">
      <p className="text-sm text-zinc-400">
        已生成 <span className="text-zinc-200 font-medium">{info?.file_count || 0}</span> 个文件
      </p>
      <div className="max-h-48 overflow-y-auto space-y-0.5">
        {files.map((f: string) => (
          <div key={f} className="text-xs text-zinc-500 font-mono bg-zinc-800 rounded px-2 py-1">{f}</div>
        ))}
      </div>
    </div>
  )
}

function SandboxDoc({ info }: { info: Record<string, any> }) {
  return (
    <div className="text-sm text-zinc-400">
      预览地址：<span className="text-blue-400 font-mono">{info?.preview_url || '准备中...'}</span>
    </div>
  )
}
