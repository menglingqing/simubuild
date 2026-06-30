import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProject } from '../lib/api'

const SKILL_LABELS: Record<string, string> = {
  Scoping: '界定问题',
  Discovery: '仿真调研',
  CrossExam: '交叉质证',
  Synthesis: '综合分析',
  Recommendation: '决策看板',
}

type Mode = 'planning' | 'executing' | 'modifying' | 'loading'

interface Artifact {
  title: string
  content: string
  type: 'markdown' | 'html'
}

interface ChatMsg {
  role: 'user' | 'agent' | 'system'
  text: string
  action?: { label: string; onClick: () => void }
  artifactIdx?: number
  isSkillResult?: boolean
  isRunning?: boolean
  skillName?: string
}

function markdownToHtml(md: string): string {
  return md
    .split('\n\n')
    .map(block => {
      block = block.trim()
      if (!block) return ''
      if (block.startsWith('### ')) return `<h3 class="text-base font-semibold text-slate-800 mt-4 mb-2">${block.slice(4)}</h3>`
      if (block.startsWith('## ')) return `<h2 class="text-lg font-bold text-slate-800 mt-6 mb-3">${block.slice(3)}</h2>`
      if (block.startsWith('# ')) return `<h1 class="text-xl font-bold text-slate-900 mt-6 mb-4">${block.slice(2)}</h1>`
      // Process inline formatting within paragraph blocks
      let html = block
        .replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>')
        .replace(/\n- /g, '\n<li class="ml-4 list-disc">')
        .replace(/\n/g, '<br/>')
      return `<p class="text-sm text-slate-600 leading-relaxed mb-2">${html}</p>`
    })
    .join('\n')
}

export function WorkspacePage() {
  const { id } = useParams<{ id: string }>()
  const [mode, setMode] = useState<Mode>('loading')
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [activeArtifact, setActiveArtifact] = useState(0)
  const [plan, setPlan] = useState<string[]>([])
  const [currentSkillIdx, setCurrentSkillIdx] = useState(-1)
  const [chatInput, setChatInput] = useState('')
  const [busy, setBusy] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── On mount (guarded against React StrictMode double-fire) ──
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    if (!id) return
    getProject(id).then(p => {
      if (p.preview_url) {
        setMode('modifying')
        setMessages([{ role: 'system', text: '已加载历史项目。输入修改意见继续。' }])
      } else {
        startEngagement()
      }
    }).catch(() => startEngagement())
  }, [id])

  async function startEngagement() {
    if (!id) return
    setMode('planning')
    setBusy(true)
    setMessages([{ role: 'agent', text: '你好，我是 SimuBuild 战略顾问。我先调用几个工具来分析你的决策问题。' }])
    try {
      const res = await fetch(`/api/projects/${id}/engage`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({}) })
      if (!res.ok) throw new Error(`Engagement failed: ${res.status}`)
      const data = await res.json()
      setPlan(data.plan)
      setBusy(false)
      // Auto-start first skill
      executeSkill(0, data.plan)
    } catch { setBusy(false) }
  }

  async function executeSkill(idx: number, skillPlan?: string[]) {
    const skills = skillPlan || plan
    if (idx >= skills.length) {
      setMode('modifying')
      setMessages(prev => [...prev, { role: 'system', text: '咨询完成。你可以在右边查看所有产出物，或在下方继续提问。' }])
      return
    }
    setCurrentSkillIdx(idx)
    setMode('executing')
    setBusy(true)
    const skillName = skills[idx]
    setMessages(prev => [...prev, {
      role: 'agent',
      text: `调用工具：${SKILL_LABELS[skillName] || skillName}`,
      isRunning: true,
      skillName,
    } as ChatMsg])

    try {
      const res = await fetch(`/api/projects/${id}/skills/${skillName}`)
      if (!res.ok) throw new Error(`${skillName} failed: ${res.status}`)
      const data = await res.json()
      setArtifacts(prev => {
        const newArtifacts = [...prev, { title: data.artifact_title, content: data.artifact_content, type: data.artifact_type }]
        setActiveArtifact(newArtifacts.length - 1)
        return newArtifacts
      })
      setBusy(false)

      // Remove the running card, add skill result card
      const isLast = idx >= skills.length - 1
      setMessages(prev => prev.filter(m => !m.isRunning || m.skillName !== skillName))
      const artifactIdx = artifacts.length // index after the one just pushed
      setMessages(prev => [...prev, {
        role: 'agent',
        text: `${data.artifact_title}`,
        isSkillResult: true,
        skillName,
        artifactIdx: artifactIdx,
        action: {
          label: isLast ? '查看最终建议 →' : '确认，继续下一步 →',
          onClick: () => {
            if (isLast) {
              setMode('modifying')
              setMessages(prev => [...prev, { role: 'system', text: '咨询完成。在下方输入修改意见继续调整。' }])
            } else {
              executeSkill(idx + 1, skills)
            }
          }
        }
      }])

      // If Recommendation, trigger preview
      if (skillName === 'Recommendation') {
        const pres = await fetch(`/api/projects/${id}/preview`)
        if (!pres.ok) throw new Error(`Preview failed: ${pres.status}`)
        await pres.json()
      }
    } catch (e: any) {
      setMessages(prev => [...prev, { role: 'system', text: `${skillName} 执行失败: ${e.message}` }])
      setBusy(false)
    }
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!chatInput.trim() || busy) return
    const text = chatInput.trim()
    setChatInput('')
    setMessages(prev => [...prev, { role: 'user', text }])

    if (mode === 'planning') {
      // User described their problem — start engagement
      startEngagement()
    } else if (mode === 'modifying') {
      setBusy(true)
      try {
        const mres = await fetch(`/api/projects/${id}/modify`, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ feedback: text }),
        })
        if (!mres.ok) throw new Error(`Modify failed: ${mres.status}`)
        setMessages(prev => [...prev, { role: 'agent', text: '已收到修改意见，正在更新...' }])
      } catch { setMessages(prev => [...prev, { role: 'agent', text: '修改失败，请重试' }]) }
      setBusy(false)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-white">
      {/* Header */}
      <header className="border-b border-zinc-200 px-6 py-3 flex items-center justify-between shrink-0">
        <Link to="/" className="text-lg font-bold text-slate-800">SimuBuild</Link>
        <div className="flex items-center gap-3">
          {mode === 'executing' && plan.length > 0 && (
            <span className="text-xs text-slate-400">
              {currentSkillIdx + 1}/{plan.length} · {plan[currentSkillIdx]}
            </span>
          )}
          {mode === 'modifying' && (
            <Link to={`/projects/${id}/preview`} className="text-xs text-blue-500">预览</Link>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* ── Left: Dialogue ── */}
        <div className="w-96 shrink-0 border-r border-zinc-200 flex flex-col bg-white">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
                {/* Running skill card with spinner */}
                {m.isRunning ? (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm font-medium text-blue-600">{m.text}</span>
                    </div>
                    <p className="text-xs text-blue-400 mt-1.5 ml-6">
                      预计产出：{m.skillName === 'Discovery' ? '调研发现备忘录' : m.skillName === 'Scoping' ? '咨询项目章程' : m.skillName === 'CrossExam' ? '交叉质证报告' : m.skillName === 'Synthesis' ? '分析底稿' : m.skillName === 'Recommendation' ? '交互式决策看板' : ''}
                    </p>
                    {m.skillName === 'Discovery' && (
                      <p className="text-xs text-blue-400 mt-1 ml-6">并行访谈 8 位仿真顾客...</p>
                    )}
                  </div>
                ) : m.isSkillResult ? (
                /* Skill result card */
                  <div className="rounded-xl border border-zinc-200 bg-white shadow-sm overflow-hidden">
                    <div className="px-4 py-3 flex items-center gap-2 border-b border-zinc-100">
                      <span className="text-green-500 text-sm">✓</span>
                      <div>
                        <span className="text-sm font-semibold text-zinc-700">{m.text}</span>
                        {m.skillName && (
                          <span className="text-xs text-zinc-400 ml-2">via {SKILL_LABELS[m.skillName] || m.skillName}</span>
                        )}
                      </div>
                    </div>
                    <div
                      className="px-4 py-3 max-h-48 overflow-y-auto cursor-pointer hover:bg-zinc-50 transition-colors"
                      onClick={() => m.artifactIdx != null && setActiveArtifact(m.artifactIdx)}
                    >
                      <p className="text-xs text-zinc-400 mb-1">点击查看完整产出物 ↓</p>
                      <div className="text-xs text-zinc-500 leading-relaxed line-clamp-4"
                           dangerouslySetInnerHTML={{ __html: markdownToHtml(
                             (artifacts[m.artifactIdx ?? -1]?.content || '').slice(0, 500)
                           ) }} />
                    </div>
                    {m.action && (
                      <button
                        onClick={(e) => { e.stopPropagation(); m.action!.onClick() }}
                        className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#115cff] hover:bg-blue-700 transition-colors"
                      >
                        {m.action.label}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={`inline-block max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                    m.role === 'user' ? 'bg-blue-500 text-white' :
                    m.role === 'system' ? 'bg-zinc-100 text-zinc-400 text-xs' :
                    'bg-zinc-100 text-zinc-700'
                  }`}>{m.text}</div>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleChatSubmit} className="border-t border-zinc-200 p-3">
            <input
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder={mode === 'planning' ? '描述你的决策问题...' : '输入你的回复...'}
              disabled={busy}
              className="w-full bg-zinc-100 border border-zinc-200 rounded-lg px-3 py-2 text-sm text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 disabled:opacity-50"
            />
          </form>
        </div>

        {/* ── Right: Artifacts ── */}
        <div className="flex-1 flex flex-col bg-zinc-50">
          {artifacts.length > 0 ? (
            <>
              <div className="flex gap-1 px-4 py-2 border-b border-zinc-200 bg-white overflow-x-auto shrink-0">
                {artifacts.map((a, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveArtifact(i)}
                    className={`shrink-0 px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      i === activeArtifact ? 'bg-blue-50 text-blue-600' : 'text-zinc-500 hover:bg-zinc-100'
                    }`}
                  >
                    📄 {a.title}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-auto p-6">
                {artifacts[activeArtifact]?.type === 'html' ? (
                  <iframe srcDoc={artifacts[activeArtifact].content} className="w-full h-full border-0" />
                ) : (
                  <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: markdownToHtml(artifacts[activeArtifact]?.content || '') }} />
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-zinc-400">
              <div className="text-center">
                <div className="text-3xl mb-3">📋</div>
                <p className="text-sm">咨询产出物将在这里展示</p>
                <p className="text-xs text-zinc-300 mt-1">左边描述你的决策问题开始</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
