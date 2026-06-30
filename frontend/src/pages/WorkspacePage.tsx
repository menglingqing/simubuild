import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProject } from '../lib/api'

type Mode = 'planning' | 'executing' | 'modifying' | 'loading'

interface Artifact {
  title: string
  content: string
  type: 'markdown' | 'html'
}

interface ChatMsg {
  role: 'user' | 'agent' | 'system'
  text: string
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── On mount ──
  useEffect(() => {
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
    setMessages([{ role: 'agent', text: '你好，我是 SimuBuild 战略顾问。让我们先明确你的决策问题。' }])
    try {
      const res = await fetch(`/api/projects/${id}/engage`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({}) })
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
    setBusy(true)
    const skillName = skills[idx]
    setMessages(prev => [...prev, { role: 'agent', text: `正在执行：${skillName}...` }])

    try {
      const res = await fetch(`/api/projects/${id}/skills/${skillName}`)
      const data = await res.json()
      setArtifacts(prev => [...prev, { title: data.artifact_title, content: data.artifact_content, type: data.artifact_type }])
      setActiveArtifact(artifacts.length) // point to new artifact
      setBusy(false)

      // If Recommendation, trigger preview
      if (skillName === 'Recommendation') {
        const pres = await fetch(`/api/projects/${id}/preview`)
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

    if (mode === 'executing' && currentSkillIdx >= 0 && currentSkillIdx < plan.length - 1) {
      // Continue to next skill
      executeSkill(currentSkillIdx + 1)
    } else if (mode === 'modifying') {
      setBusy(true)
      try {
        await fetch(`/api/projects/${id}/modify`, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ feedback: text }),
        })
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
                <div className={`inline-block max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                  m.role === 'user' ? 'bg-blue-500 text-white' :
                  m.role === 'system' ? 'bg-zinc-100 text-zinc-400 text-xs' :
                  'bg-zinc-100 text-zinc-700'
                }`}>{m.text}</div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <div className="w-3 h-3 border-2 border-zinc-300 border-t-blue-500 rounded-full animate-spin" />
                SimuBuild 顾问正在工作中...
              </div>
            )}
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
                  <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: artifacts[activeArtifact]?.content?.replace(/\n/g, '<br/>') || '' }} />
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
