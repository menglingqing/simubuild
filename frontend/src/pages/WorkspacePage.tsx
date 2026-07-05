import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProject, getClarifyOptions, clarifyDecision, publishTemplate, type ConsultingStepInstance } from '../lib/api'

const SKILL_LABELS: Record<string, string> = {
  Scoping: '界定问题',
  Discovery: '仿真调研',
  CrossExam: '交叉质证',
  Synthesis: '综合分析',
  Recommendation: '决策看板',
}

type Mode = 'clarify' | 'planning' | 'executing' | 'modifying' | 'loading'

interface Artifact {
  title: string
  content: string
  type: 'markdown' | 'html'
}

interface ChatMsg {
  role: 'user' | 'agent' | 'system'
  text: string
  artifactIdx?: number
  isSkillResult?: boolean
  isRunning?: boolean
  skillName?: string
  isClarify?: boolean
  clarifyIdx?: number
  clarifyOptions?: string[]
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
  const [latestResultIdx, setLatestResultIdx] = useState(-1)
  const [showPublish, setShowPublish] = useState(false)
  const [publishName, setPublishName] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [reportFullscreen, setReportFullscreen] = useState(false)
  const [plan, setPlan] = useState<string[]>([])
  const [steps, setSteps] = useState<ConsultingStepInstance[]>([])
  const [currentSkillIdx, setCurrentSkillIdx] = useState(-1)
  const [chatInput, setChatInput] = useState('')
  const [busy, setBusy] = useState(false)
  // ── Socratic clarification ──
  interface ClarifyQ { question: string; options: string[] }
  const [clarifyPicks, setClarifyPicks] = useState<Record<number,number>>({})
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Persist messages to localStorage for history restoration
  useEffect(() => {
    if (id && messages.length > 0) {
      try { localStorage.setItem(`simubuild_msgs_${id}`, JSON.stringify(messages)) } catch {}
    }
  }, [messages, id])

  // ESC to exit fullscreen
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setReportFullscreen(false) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // ── On mount (guarded against React StrictMode double-fire) ──
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    if (!id) return
    getProject(id).then(p => {
      if (p.requirement_spec) {
        // Restore saved artifacts from requirement_spec
        const spec = p.requirement_spec
        const savedHarness = (spec as any)._consulting_harness
        const savedSteps: ConsultingStepInstance[] = Array.isArray(savedHarness?.steps) ? savedHarness.steps : []
        const skillOrder = savedSteps.length ? savedSteps.map(step => step.skillName) : ['Scoping','Discovery','CrossExam','Synthesis','Recommendation']
        const savedArtifacts: Artifact[] = []
        for (const sn of skillOrder) {
          const key = `_artifact_${sn}`
          const saved = (spec as any)[key]
          if (saved?.content) {
            savedArtifacts.push({ title: saved.title, content: saved.content, type: saved.type as 'html'|'markdown' })
          }
        }
        if (savedArtifacts.length === 0 && (spec as any)._artifacts_html) {
          savedArtifacts.push({ title: '交互式决策看板', content: (spec as any)._artifacts_html, type: 'html' as const })
        }

        const expectedStepCount = savedSteps.length ? savedSteps.length : skillOrder.length
        const isComplete = savedArtifacts.length >= expectedStepCount
        const nextIdx = savedArtifacts.length - 1

        setMode(isComplete ? 'modifying' : 'executing')
        setPlan(skillOrder)
        setSteps(savedSteps)
        setCurrentSkillIdx(nextIdx >= 0 ? nextIdx : -1)
        setArtifacts(savedArtifacts)
        if (savedArtifacts.length > 0) {
          setLatestResultIdx(savedArtifacts.length - 1)
          setActiveArtifact(savedArtifacts.length - 1)
        }

        // Restore messages from localStorage if available
        let restoredMsgs: ChatMsg[] = []
        try {
          const saved = localStorage.getItem(`simubuild_msgs_${id}`)
          if (saved) restoredMsgs = JSON.parse(saved)
        } catch {}
        if (restoredMsgs.length === 0) {
          restoredMsgs = [
            { role: 'user', text: p.prompt },
            { role: 'system' as const, text: isComplete
              ? '已加载历史咨询结果。输入修改意见继续调整。'
              : `已恢复咨询进度 (${savedArtifacts.length}/${skillOrder.length})，自动继续...`
            },
          ]
        }
        setMessages(restoredMsgs)
        // Don't auto-run — user should click confirm to continue
      } else {
        // New project — show initial question + Socratic clarification
        setMode('clarify')
        setMessages([
          { role: 'user', text: p.prompt },
          { role: 'agent', text: '你好，我是 SimuBuild 战略顾问。我先帮你理清这个决策问题。' },
        ])
        getClarifyOptions(id, p.prompt).then((r: { questions: ClarifyQ[] }) => {
          const qs = r.questions || []
          if (qs.length) {
            setMessages(prev => [...prev, ...qs.map((q, qi) => ({
              role: 'agent' as const, text: `${qi + 1}. ${q.question}`, isClarify: true, clarifyIdx: qi, clarifyOptions: q.options,
            } as ChatMsg))])
          } else {
            setMessages(prev => [...prev, { role: 'system' as const, text: '问题已明确，直接开始咨询。' }])
            setTimeout(() => startEngagement(), 800)
          }
        }).catch(() => {
          setMessages(prev => [...prev, { role: 'system' as const, text: '问题已明确，直接开始咨询。' }])
          setTimeout(() => startEngagement(), 800)
        })
      }
    }).catch(() => {
      setMode('clarify')
      setMessages([{ role: 'agent', text: '你好，请描述你的决策问题。' }])
    })
  }, [id])

  async function startEngagement() {
    if (!id) return
    setMode('planning')
    setBusy(true)
    setMessages(prev => [...prev, { role: 'agent', text: '好的，决策问题已明确。我现在开始调用工具进行分析。' }])
    try {
      const res = await fetch(`/api/projects/${id}/engage`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({}) })
      if (!res.ok) throw new Error(`Engagement failed: ${res.status}`)
      const data = await res.json()
      setPlan(data.plan)
      setSteps(data.steps || [])
      setBusy(false)
      // Auto-start first skill
      executeSkill(0, data.plan, data.steps || [])
    } catch { setBusy(false) }
  }

  async function executeSkill(idx: number, skillPlan?: string[], stepPlan?: ConsultingStepInstance[]) {
    const skills = skillPlan || plan
    const stepList = stepPlan || steps
    const step = stepList[idx]
    const stepLabel = step ? step.label : undefined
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
      text: `调用工具：${stepLabel || SKILL_LABELS[skillName] || skillName}`,
      isRunning: true,
      skillName,
    } as ChatMsg])

    try {
      const url = step?.id
        ? `/api/projects/${id}/skills/${skillName}?step_id=${encodeURIComponent(step.id)}`
        : `/api/projects/${id}/skills/${skillName}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${skillName} failed: ${res.status}`)
      const data = await res.json()
      if (data.step) {
        setSteps(prev => prev.map(item => item.id === data.step.id ? data.step : item))
      }
      if (Array.isArray(data.research_events) && data.research_events.length > 0) {
        setMessages(prev => [
          ...prev,
          ...data.research_events.slice(0, 3).map((event: any) => ({
            role: 'agent' as const,
            text: `访谈 ${event.completed}/${event.total}：${event.persona}\n原声：${event.voice}\n初步标签：${(event.analysis_tags || []).join('、')}`,
          })),
        ])
      }
      setArtifacts(prev => {
        const newArtifacts = [...prev, { title: data.artifact_title, content: data.artifact_content, type: data.artifact_type }]
        setActiveArtifact(newArtifacts.length - 1)
        return newArtifacts
      })
      setBusy(false)

      // Remove the running card, add skill result card
      setMessages(prev => prev.filter(m => !m.isRunning || m.skillName !== skillName))
      const newIdx = artifacts.length
      setLatestResultIdx(newIdx)
      setMessages(prev => [...prev, {
        role: 'agent',
        text: data.artifact_title,
        isSkillResult: true,
        skillName,
        artifactIdx: newIdx,
      } as ChatMsg])

      // Recommendation's HTML is displayed directly in the right panel
    } catch (e: any) {
      setMessages(prev => prev.filter(m => !m.isRunning || m.skillName !== skillName))
      setMessages(prev => [...prev, {
        role: 'system',
        text: `⚠️ ${SKILL_LABELS[skillName] || skillName} 执行失败: ${e.message}。请重试或输入修改意见。`
      }])
      setBusy(false)
    }
  }
async function handlePublish() {
    if (!id || !publishName.trim()) return
    setPublishing(true)
    try { await publishTemplate(id, publishName.trim(), '', []); setShowPublish(false); setPublishName('') }
    catch { alert('发布失败') }
    setPublishing(false)
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!chatInput.trim() || busy) return
    const text = chatInput.trim()
    setChatInput('')
    setMessages(prev => [...prev, { role: 'user', text }])

    if (mode === 'planning') {
      startEngagement()
    } else if (mode === 'executing' && currentSkillIdx >= 0 && currentSkillIdx < (steps.length || plan.length) - 1) {
      // Resume from where we left off
      executeSkill(currentSkillIdx + 1)
    } else if (mode === 'modifying') {
      setBusy(true)
      setMessages(prev => [...prev, { role: 'agent', text: '已收到修改意见，正在重新生成决策看板...' }])
      try {
        const mres = await fetch(`/api/projects/${id}/modify`, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ feedback: text }),
        })
        if (!mres.ok) throw new Error(`Modify failed: ${mres.status}`)
        // Re-run Recommendation to update the right panel
        const rres = await fetch(`/api/projects/${id}/skills/Recommendation`)
        if (rres.ok) {
          const rdata = await rres.json()
          setArtifacts(prev => {
            const updated = [...prev]
            updated[updated.length - 1] = { title: rdata.artifact_title, content: rdata.artifact_content, type: rdata.artifact_type }
            return updated
          })
          setMessages(prev => [...prev, { role: 'agent', text: '✅ 决策看板已更新，右侧面板已刷新。' }])
        }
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
          {mode === 'executing' && (steps.length || plan.length) > 0 && (
            <span className="text-xs text-slate-400">
              {currentSkillIdx + 1}/{(steps.length || plan.length)} · {(steps[currentSkillIdx]?.label || plan[currentSkillIdx])}
            </span>
          )}
          <button
            onClick={() => { if (artifacts.length > 0) setActiveArtifact(4); setShowPublish(true) }}
            disabled={mode !== 'modifying'}
            className="text-xs px-3 py-1.5 bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >发布</button>
          <button
            onClick={() => setReportFullscreen(!reportFullscreen)}
            className="text-slate-400 hover:text-slate-600 transition-colors"
            title={reportFullscreen ? '退出全屏' : '全屏'}
          >
            {reportFullscreen ? (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="4 8 4 4 8 4"/><polyline points="20 16 20 20 16 20"/><line x1="4" y1="4" x2="9" y2="9"/><line x1="20" y1="20" x2="15" y2="15"/></svg>
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
            )}
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* ── Left: Dialogue ── */}
        <div className="w-96 shrink-0 border-r border-zinc-200 flex flex-col bg-white">
          {/* Socratic clarification UI */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
                {/* Socratic clarify question with selectable options */}
                {m.isClarify ? (
                  <div className="text-left">
                    <div className="inline-block max-w-[90%] rounded-xl px-3 py-2.5 text-sm bg-zinc-100 text-zinc-700">
                      <span className="font-semibold">{m.text}</span>
                      <div className="mt-2 space-y-1.5">
                        {(m.clarifyOptions || []).map((opt: string, oi: number) => {
                          const sel = clarifyPicks[m.clarifyIdx!] === oi
                          return (
                            <button
                              key={oi}
                              onClick={() => {
                                const idx = m.clarifyIdx!
                                const newPicks = { ...clarifyPicks, [idx]: oi }
                                setClarifyPicks(newPicks)
                                // Auto-confirm when all answered
                                const totalQs = messages.filter(mm => mm.isClarify).length
                                if (Object.keys(newPicks).length >= totalQs && id) {
                                  const allMsgs = messages.filter(mm => mm.isClarify)
                                  const answers = allMsgs.map((mm, ii) => mm.clarifyOptions![newPicks[ii] ?? 0])
                                  clarifyDecision(id, answers).then(() => startEngagement()).catch(() => startEngagement())
                                }
                              }}
                              className={`w-full text-left px-3 py-2 rounded-lg text-xs border transition-all ${
                                sel ? 'border-blue-400 bg-blue-50 text-blue-700 font-medium' : 'border-zinc-200 bg-white text-slate-500 hover:border-zinc-300'
                              }`}
                            >{opt}</button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ) : m.isRunning ? (
                /* Running skill card with spinner */
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm font-semibold text-blue-700">
                        {steps.find(step => step.skillName === m.skillName)?.label || SKILL_LABELS[m.skillName||''] || m.text}
                      </span>
                    </div>
                    <p className="text-xs text-blue-400">正在执行...</p>
                    {m.skillName === 'Discovery' && (
                      <p className="text-xs text-blue-400 mt-1">正在访谈 8-10 位动态仿真顾客...</p>
                    )}
                  </div>
                ) : m.isSkillResult ? (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 overflow-hidden">
                    <div className="px-4 py-3 flex items-center gap-2 border-b border-zinc-100 bg-white">
                      <span className="text-green-500 text-sm">✓</span>
                      <span className="text-sm font-semibold text-zinc-700">{SKILL_LABELS[m.skillName||''] || ''} · {m.text}</span>
                    </div>
                    <div
                      className="px-4 py-3 max-h-32 overflow-hidden cursor-pointer hover:bg-zinc-100 transition-colors relative"
                      onClick={() => m.artifactIdx != null && setActiveArtifact(m.artifactIdx)}
                    >
                      <div className="text-xs scale-[0.6] origin-top-left w-[167%] opacity-70 pointer-events-none"
                           dangerouslySetInnerHTML={{ __html:
                             (artifacts[m.artifactIdx ?? -1]?.content || '')
                               .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
                               .slice(0, 3000)
                           }} />
                      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-zinc-50 to-transparent" />
                    </div>
                    {mode === 'executing' && !busy && m.artifactIdx === latestResultIdx && currentSkillIdx < (steps.length || plan.length) - 1 && (
                      <button
                        onClick={() => {
                          if (currentSkillIdx >= plan.length - 1) {
                            setMode('modifying')
                            setMessages(prev => [...prev, { role: 'system', text: '咨询完成。输入修改意见继续调整。' }])
                          } else {
                            executeSkill(currentSkillIdx + 1)
                          }
                        }}
                        className="w-full py-2.5 text-sm font-semibold text-white bg-[#115cff] hover:bg-blue-700 transition-colors"
                      >
                        {currentSkillIdx >= plan.length - 1 ? '查看最终结果 →' : '确认，继续下一步 →'}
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

        {/* ── Right: Active Artifact ── */}
        <div className={`${reportFullscreen ? 'fixed inset-0 z-40 bg-white' : 'flex-1'} flex flex-col bg-zinc-50`}>
          {reportFullscreen && (
            <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-200 bg-white shrink-0">
              <span className="text-sm font-semibold text-zinc-600">{artifacts[activeArtifact]?.title || '产出物'}</span>
              <button
                onClick={() => setReportFullscreen(false)}
                className="p-1.5 text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 rounded-lg transition-colors"
                title="退出全屏 (Esc)"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="4 8 4 4 8 4"/><polyline points="20 16 20 20 16 20"/><line x1="4" y1="4" x2="9" y2="9"/><line x1="20" y1="20" x2="15" y2="15"/></svg>
              </button>
            </div>
          )}
          {artifacts.length > 0 ? (
            <div className="flex-1 overflow-auto p-6">
              {artifacts[activeArtifact]?.type === 'html' ? (
                <iframe srcDoc={artifacts[activeArtifact].content} className="w-full h-full border-0" />
              ) : (
                <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: markdownToHtml(artifacts[activeArtifact]?.content || '') }} />
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-zinc-400">
              <div className="text-center"><div className="text-3xl mb-3">📋</div><p className="text-sm">咨询产出物将在这里展示</p></div>
            </div>
          )}
        </div>
      </div>

      {/* Publish modal */}
      {showPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPublish(false)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-96 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-4">发布到广场</h3>
            <input value={publishName} onChange={e => setPublishName(e.target.value)} placeholder="模板名称" className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:border-zinc-400" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowPublish(false)} className="px-4 py-2 text-xs text-zinc-500">取消</button>
              <button onClick={handlePublish} disabled={publishing || !publishName.trim()} className="px-4 py-2 text-xs bg-zinc-900 text-white rounded-lg disabled:opacity-50">{publishing ? '提交中...' : '发布'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
