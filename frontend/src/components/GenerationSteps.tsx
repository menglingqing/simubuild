import type { SSEMessage } from '../hooks/useSSE'

const STEP_ORDER = ['understand', 'architect', 'generate', 'sandbox'] as const

const STEP_INFO: Record<string, { label: string; description: string }> = {
  understand: { label: '分析业务需求', description: '理解需求意图和页面目标' },
  architect: { label: '规划页面结构', description: '设计布局和组件方案' },
  generate: { label: '生成页面代码', description: '编写 React + Tailwind 组件' },
  sandbox: { label: '启动预览', description: '构建 Docker 容器，准备预览' },
}

interface Props {
  messages: SSEMessage[]
  isDone: boolean
  error: string | null
}

export function GenerationSteps({ messages, isDone, error }: Props) {
  // Track which steps have completed
  const completed = new Set<string>()
  let currentStep: string | null = null

  for (const msg of messages) {
    if (msg.status === 'done' || msg.preview_url) {
      completed.add(msg.node)
    } else if (!error && !isDone) {
      currentStep = msg.node
    }
  }

  // If done, mark all as complete
  if (isDone) {
    STEP_ORDER.forEach(s => completed.add(s))
    currentStep = null
  }

  return (
    <div className="max-w-lg mx-auto space-y-1">
      {STEP_ORDER.map((step, i) => {
        const info = STEP_INFO[step]
        const isComplete = completed.has(step)
        const isCurrent = currentStep === step
        const isError = error !== null && isCurrent

        return (
          <div
            key={step}
            className={`flex items-start gap-4 p-4 rounded-xl transition-all ${
              isComplete ? 'bg-zinc-900/50' :
              isCurrent ? 'bg-zinc-900 border border-zinc-700' :
              'bg-transparent'
            }`}
          >
            {/* Status icon */}
            <div className="shrink-0 mt-0.5">
              {isComplete ? (
                <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center">
                  <svg className="w-3 h-3 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              ) : isError ? (
                <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center">
                  <span className="text-red-400 text-xs">!</span>
                </div>
              ) : isCurrent ? (
                <div className="w-5 h-5 rounded-full border-2 border-zinc-400 border-t-transparent animate-spin" />
              ) : (
                <div className="w-5 h-5 rounded-full border border-zinc-700" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className={`text-sm font-medium ${
                isComplete ? 'text-green-400' :
                isCurrent ? 'text-zinc-100' :
                'text-zinc-500'
              }`}>
                {info.label}
              </div>
              <div className={`text-xs mt-0.5 ${
                isComplete ? 'text-zinc-500' :
                isCurrent ? 'text-zinc-400' :
                'text-zinc-600'
              }`}>
                {isComplete ? '已完成' : isCurrent ? info.description : '等待中'}
              </div>
            </div>

            {/* Step number */}
            <div className="text-xs text-zinc-600">{i + 1}/4</div>
          </div>
        )
      })}

      {error && (
        <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
    </div>
  )
}
