import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProject, getClarifyOptions, clarifyDecision, publishTemplate, type ConsultingStepInstance } from '../lib/api'

const SKILL_LABELS: Record<string, string> = {
  Scoping: '确认咨询任务',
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
  skillName?: string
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

interface Annotation {
  id: number
  artifactIdx: number
  skillName?: string
  artifactTitle: string
  x: number
  y: number
  heading: string
  snippet: string
}

function visibleUserPrompt(text: string): string {
  return text
    .replace(/\n\n服务：.+\n产品：PLM\n交付：计划、证据、建议\s*$/s, '')
    .trim()
}

function restoreMessagesFromConversations(
  conversations: NonNullable<Awaited<ReturnType<typeof getProject>>['conversations']>,
  artifacts: Artifact[],
): ChatMsg[] {
  const artifactIdxBySkill = new Map<string, number>()
  artifacts.forEach((artifact, idx) => {
    if (artifact.skillName) artifactIdxBySkill.set(artifact.skillName, idx)
  })

  return conversations.map((c) => {
    if (c.role === 'agent') {
      const [maybeSkill, ...rest] = c.content.split(':')
      if (SKILL_LABELS[maybeSkill]) {
        return {
          role: 'agent' as const,
          text: rest.join(':') || SKILL_LABELS[maybeSkill],
          isSkillResult: true,
          skillName: maybeSkill,
          artifactIdx: artifactIdxBySkill.get(maybeSkill),
        }
      }
    }
    return {
      role: c.role === 'system' ? 'system' : c.role === 'agent' ? 'agent' : 'user',
      text: c.role === 'user' ? visibleUserPrompt(c.content) : c.content,
    } as ChatMsg
  })
}

function rebuildMessagesFromArtifacts(
  prompt: string,
  spec: Record<string, any>,
  artifacts: Artifact[],
  isComplete: boolean,
): ChatMsg[] {
  const rebuilt: ChatMsg[] = [{ role: 'user', text: visibleUserPrompt(prompt) }]
  const harnessSteps = Array.isArray((spec as any)._consulting_harness?.steps)
    ? (spec as any)._consulting_harness.steps
    : []
  const expectedStepCount = harnessSteps.length || 5

  artifacts.forEach((artifact, idx) => {
    if (!artifact.skillName) return
    rebuilt.push({
      role: 'agent',
      text: artifact.title,
      isSkillResult: true,
      skillName: artifact.skillName,
      artifactIdx: idx,
    })
  })

  const feedbackHistory = Array.isArray(spec._feedback_history) ? spec._feedback_history : []
  feedbackHistory.forEach((feedback: string) => {
    rebuilt.push({ role: 'user', text: feedback })
    rebuilt.push({ role: 'agent', text: '✅ 决策看板已更新，右侧面板已刷新。' })
  })

  rebuilt.push({
    role: 'system',
    text: isComplete
      ? '已加载历史咨询结果。输入修改意见继续调整。'
      : `已恢复咨询进度 (${artifacts.length}/${expectedStepCount})，自动继续...`,
  })
  return rebuilt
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

function safeScriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

function prepareArtifactHtml(html: string, annotations: Annotation[], annotationMode: boolean): string {
  const markerData = annotations.map(a => ({
    id: a.id,
    x: a.x,
    y: a.y,
    heading: a.heading,
    snippet: a.snippet,
  }))
  const guard = `
<style data-simubuild-annotation-style="true">
  .simubuild-comment-marker {
    position: absolute;
    z-index: 2147483647;
    width: 28px;
    height: 28px;
    border-radius: 999px;
    border: 2px solid #fff;
    background: #2563eb;
    color: #fff;
    font: 700 13px/24px system-ui, -apple-system, sans-serif;
    text-align: center;
    box-shadow: 0 8px 20px rgba(37, 99, 235, .32);
    pointer-events: auto;
  }
  body.simubuild-annotation-mode * { cursor: crosshair !important; }
  body.simubuild-annotation-mode .simubuild-comment-marker { cursor: pointer !important; }
</style>
<script data-simubuild-navigation-guard="true">
(function () {
  var annotationMode = ${annotationMode ? 'true' : 'false'};
  var annotations = ${safeScriptJson(markerData)};
  function textOf(el) {
    return ((el && (el.innerText || el.textContent)) || '').replace(/\\s+/g, ' ').trim();
  }
  function findHeading(el) {
    var current = el;
    while (current && current !== document.body) {
      var own = current.querySelector && current.querySelector('h1,h2,h3,h4,[data-title]');
      var text = textOf(own);
      if (text) return text.slice(0, 80);
      current = current.parentElement;
    }
    var heading = document.querySelector('h1,h2,h3,h4');
    return textOf(heading).slice(0, 80);
  }
  function renderMarkers() {
    document.querySelectorAll('.simubuild-comment-marker').forEach(function (node) { node.remove(); });
    annotations.forEach(function (item) {
      var marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'simubuild-comment-marker';
      marker.setAttribute('data-comment-id', String(item.id));
      marker.textContent = String(item.id);
      marker.title = annotationMode
        ? '点击删除 #' + item.id
        : '#' + item.id + ' ' + (item.heading || item.snippet || '评论位置');
      marker.style.left = Math.max(0, item.x - 14) + 'px';
      marker.style.top = Math.max(0, item.y - 14) + 'px';
      document.body.appendChild(marker);
    });
    document.body.classList.toggle('simubuild-annotation-mode', annotationMode);
  }
  document.addEventListener('click', function (event) {
    if (annotationMode) {
      var marker = event.target && event.target.closest ? event.target.closest('.simubuild-comment-marker') : null;
      if (marker) {
        event.preventDefault();
        event.stopPropagation();
        window.parent.postMessage({
          type: 'simubuild:remove-annotation',
          payload: { id: Number(marker.getAttribute('data-comment-id')) }
        }, '*');
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      var target = event.target && event.target.closest
        ? event.target.closest('section, article, table, tr, li, p, [class*="card"], [class*="panel"], [class*="section"], div')
        : event.target;
      var snippet = textOf(target).slice(0, 180);
      window.parent.postMessage({
        type: 'simubuild:add-annotation',
        payload: {
          x: event.pageX,
          y: event.pageY,
          heading: findHeading(target),
          snippet: snippet || textOf(document.body).slice(0, 180)
        }
      }, '*');
      return;
    }
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    var href = anchor.getAttribute('href') || '';
    if (!href || href === '#' || href.charAt(0) === '#') {
      event.preventDefault();
      if (href.length > 1) {
        var target = document.getElementById(href.slice(1));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (!/^(https?:|mailto:|tel:)/i.test(href)) {
      event.preventDefault();
    }
  }, true);
  document.addEventListener('submit', function (event) {
    event.preventDefault();
  }, true);
  renderMarkers();
})();
</script>`

  let prepared = html.replace(/<style data-simubuild-annotation-style="true">[\s\S]*?<\/style>/g, '')
  prepared = prepared.replace(/<script data-simubuild-navigation-guard="true">[\s\S]*?<\/script>/g, '')
  if (prepared.includes('</body>')) return prepared.replace('</body>', `${guard}</body>`)
  return `${prepared}${guard}`
}

export function WorkspacePage() {
  const { id } = useParams<{ id: string }>()
  const [mode, setMode] = useState<Mode>('loading')
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [activeArtifact, setActiveArtifact] = useState(0)
  const [continueArtifactIdx, setContinueArtifactIdx] = useState(-1)
  const [showPublish, setShowPublish] = useState(false)
  const [publishName, setPublishName] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [reportFullscreen, setReportFullscreen] = useState(false)
  const [plan, setPlan] = useState<string[]>([])
  const [steps, setSteps] = useState<ConsultingStepInstance[]>([])
  const [currentSkillIdx, setCurrentSkillIdx] = useState(-1)
  const [chatInput, setChatInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [annotationMode, setAnnotationMode] = useState(false)
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [selectedAnnotationIds, setSelectedAnnotationIds] = useState<number[]>([])
  // ── Socratic clarification ──
  interface ClarifyQ { question: string; options: string[] }
  const [clarifyPicks, setClarifyPicks] = useState<Record<number,number>>({})
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)
  const clarifyTotal = messages.filter(m => m.isClarify).length
  const clarifyReady = mode === 'clarify' && clarifyTotal > 0 && Object.keys(clarifyPicks).length >= clarifyTotal
  const activeArtifactAnnotations = annotations.filter(item => item.artifactIdx === activeArtifact)
  const selectedAnnotations = annotations.filter(item => selectedAnnotationIds.includes(item.id))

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

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'simubuild:remove-annotation') {
        const removeId = Number(event.data.payload?.id)
        if (!Number.isFinite(removeId)) return
        setAnnotations(prev => prev.filter(item => item.id !== removeId))
        setSelectedAnnotationIds(prev => prev.filter(id => id !== removeId))
        setChatInput(prev => prev
          .replace(new RegExp(`\\\\s*【#${removeId}】`, 'g'), '')
          .replace(new RegExp(`\\\\s*#${removeId}(?=\\\\s|$)`, 'g'), '')
          .trimStart()
        )
        return
      }
      if (event.data?.type !== 'simubuild:add-annotation') return
      const artifact = artifacts[activeArtifact]
      if (!artifact) return
      const payload = event.data.payload || {}
      const nextId = annotations.reduce((max, item) => Math.max(max, item.id), 0) + 1
      const item: Annotation = {
        id: nextId,
        artifactIdx: activeArtifact,
        skillName: artifact.skillName,
        artifactTitle: artifact.title,
        x: Math.round(Number(payload.x) || 0),
        y: Math.round(Number(payload.y) || 0),
        heading: String(payload.heading || artifact.title || '').slice(0, 80),
        snippet: String(payload.snippet || '').slice(0, 180),
      }
      setAnnotations(prev => [...prev, item])
      setSelectedAnnotationIds(prev => [...prev, nextId])
      setChatInput(prev => {
        const ref = `【#${nextId}】`
        return prev.trim() ? `${prev} ${ref}` : `${ref} `
      })
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [activeArtifact, artifacts, annotations])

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
            savedArtifacts.push({ title: saved.title, content: saved.content, type: saved.type as 'html'|'markdown', skillName: sn })
          }
        }
        if (savedArtifacts.length === 0 && (spec as any)._artifacts_html) {
          savedArtifacts.push({ title: '交互式决策看板', content: (spec as any)._artifacts_html, type: 'html' as const, skillName: 'Recommendation' })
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
          setContinueArtifactIdx(savedArtifacts.length - 1)
          setActiveArtifact(savedArtifacts.length - 1)
        }

        const rebuiltMsgs = rebuildMessagesFromArtifacts(p.prompt, spec, savedArtifacts, isComplete)
        const serverMsgs = p.conversations?.length
          ? restoreMessagesFromConversations(p.conversations, savedArtifacts)
          : []
        let localMsgs: ChatMsg[] = []
        try {
          const saved = localStorage.getItem(`simubuild_msgs_${id}`)
          if (saved) {
            localMsgs = JSON.parse(saved).map((msg: ChatMsg) => (
              msg.role === 'user' ? { ...msg, text: visibleUserPrompt(msg.text) } : msg
            ))
          }
        } catch {}

        const candidates = [rebuiltMsgs, serverMsgs, localMsgs].filter(msgs => msgs.length > 0)
        const restoredMsgs = candidates.reduce((best, msgs) => msgs.length > best.length ? msgs : best, [] as ChatMsg[])
        setMessages(restoredMsgs)
        // Don't auto-run — user should click confirm to continue
      } else {
        // New project — show initial question + Socratic clarification
        setMode('clarify')
        setMessages([
          { role: 'user', text: visibleUserPrompt(p.prompt) },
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
    setAnnotationMode(false)
    setSelectedAnnotationIds([])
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
      if (skillName === 'Discovery' && Array.isArray(data.research_events) && data.research_events.length > 0) {
        setMessages(prev => [
          ...prev,
          ...data.research_events.slice(0, 3).map((event: any) => ({
            role: 'agent' as const,
            text: `访谈 ${event.completed}/${event.total}：${event.persona}\n原声：${event.voice}\n初步标签：${(event.analysis_tags || []).join('、')}`,
          })),
        ])
      }
      const newIdx = artifacts.length
      setArtifacts(prev => {
        const newArtifacts = [...prev, { title: data.artifact_title, content: data.artifact_content, type: data.artifact_type, skillName }]
        setActiveArtifact(newArtifacts.length - 1)
        return newArtifacts
      })
      setBusy(false)

      // Remove the running card, add skill result card
      setMessages(prev => prev.filter(m => !m.isRunning || m.skillName !== skillName))
      setContinueArtifactIdx(newIdx)
      setMessages(prev => [...prev, {
        role: 'agent',
        text: data.artifact_title,
        isSkillResult: true,
        skillName,
        artifactIdx: newIdx,
      } as ChatMsg])

      if (idx >= skills.length - 1) {
        setMode('modifying')
        setMessages(prev => [...prev, { role: 'system', text: '咨询完成。输入修改意见继续调整。' }])
      }
    } catch (e: any) {
      setMessages(prev => prev.filter(m => !m.isRunning || m.skillName !== skillName))
      setMessages(prev => [...prev, {
        role: 'system',
        text: `⚠️ ${SKILL_LABELS[skillName] || skillName} 执行失败: ${e.message}。请重试或输入修改意见。`
      }])
      setBusy(false)
    }
  }

  async function handleClarifyConfirm() {
    if (!id || !clarifyReady || busy) return
    setAnnotationMode(false)
    setSelectedAnnotationIds([])
    const allMsgs = messages.filter(mm => mm.isClarify)
    const answers = allMsgs.map((mm, ii) => mm.clarifyOptions![clarifyPicks[ii] ?? 0])
    setBusy(true)
    try {
      await clarifyDecision(id, answers)
    } catch {
      // Proceed with the selected answers even if saving clarification fails.
    }
    setBusy(false)
    startEngagement()
  }

  async function handlePublish() {
    if (!id || !publishName.trim()) return
    setPublishing(true)
    try {
      await publishTemplate(id, publishName.trim(), '', [])
      setShowPublish(false)
      setPublishName('')
    } catch (e: any) {
      alert(e.message || '发布失败')
    }
    setPublishing(false)
  }

  function buildReferencedFeedback(text: string, refs: Annotation[]): string {
    if (refs.length === 0) return text
    const context = refs.map(ref => (
      `#${ref.id}｜报告: ${SKILL_LABELS[ref.skillName || ''] || ref.artifactTitle}｜区域: ${ref.heading || '未识别'}｜内容片段: ${ref.snippet || '无'}`
    )).join('\n')
    return `${text}\n\n定位评论:\n${context}\n\n请优先按以上编号定位修改对应报告区域，并同步保持最终决策看板口径一致。`
  }

  async function rerunSkillAndUpdate(skillName: string) {
    const res = await fetch(`/api/projects/${id}/skills/${skillName}`)
    if (!res.ok) throw new Error(`${skillName} failed: ${res.status}`)
    const data = await res.json()
    setArtifacts(prev => {
      const updated = [...prev]
      const existingIdx = updated.findIndex(a => a.skillName === skillName)
      const targetIdx = existingIdx >= 0 ? existingIdx : updated.length
      updated[targetIdx] = {
        title: data.artifact_title,
        content: data.artifact_content,
        type: data.artifact_type,
        skillName,
      }
      setActiveArtifact(targetIdx)
      return updated
    })
    return data
  }

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!chatInput.trim() || busy) return
    const text = chatInput.trim()
    const mentionedIds = Array.from(text.matchAll(/#(\d+)|【#(\d+)】/g))
      .map(match => Number(match[1] || match[2]))
      .filter(Number.isFinite)
    const refIds = new Set([...selectedAnnotationIds, ...mentionedIds])
    const refs = annotations.filter(item => refIds.has(item.id))
    const feedback = buildReferencedFeedback(text, refs)
    const shouldModifyArtifact = refs.length > 0 || mode === 'modifying'
    setChatInput('')
    setSelectedAnnotationIds([])
    setAnnotationMode(false)
    setMessages(prev => [...prev, { role: 'user', text }])

    if (shouldModifyArtifact) {
      const targetNames = refs.length > 0
        ? Array.from(new Set(refs.map(ref => SKILL_LABELS[ref.skillName || ''] || ref.artifactTitle))).join('、')
        : (SKILL_LABELS[artifacts[activeArtifact]?.skillName || ''] || artifacts[activeArtifact]?.title || '当前报告')
      setBusy(true)
      setMessages(prev => [...prev, { role: 'agent', text: `已收到修改意见，正在修改${targetNames}...` }])
      try {
        const mres = await fetch(`/api/projects/${id}/modify`, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ feedback }),
        })
        if (!mres.ok) throw new Error(`Modify failed: ${mres.status}`)

        const refSkills = refs.map(ref => ref.skillName).filter(Boolean) as string[]
        const targetSkills = Array.from(new Set(refSkills.length ? refSkills : [artifacts[activeArtifact]?.skillName || 'Recommendation']))
        for (const skill of targetSkills) {
          await rerunSkillAndUpdate(skill)
        }
        if (!targetSkills.includes('Recommendation') && artifacts.some(a => a.skillName === 'Recommendation')) {
          await rerunSkillAndUpdate('Recommendation')
        }
        const updatedNames = targetSkills
          .concat(!targetSkills.includes('Recommendation') && artifacts.some(a => a.skillName === 'Recommendation') ? ['Recommendation'] : [])
          .map(skill => SKILL_LABELS[skill] || skill)
          .join('、')
        setMessages(prev => [...prev, { role: 'agent', text: `✅ ${updatedNames}已更新，右侧面板已刷新。` }])
      } catch { setMessages(prev => [...prev, { role: 'agent', text: '修改失败，请重试' }]) }
      setBusy(false)
    } else if (mode === 'planning') {
      startEngagement()
    } else if (mode === 'executing' && currentSkillIdx >= 0 && currentSkillIdx < (steps.length || plan.length) - 1) {
      // Resume from where we left off
      executeSkill(currentSkillIdx + 1)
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
            onClick={() => {
              const recommendationIdx = artifacts.findIndex(a => a.skillName === 'Recommendation')
              if (recommendationIdx >= 0) setActiveArtifact(recommendationIdx)
              setShowPublish(true)
            }}
            disabled={mode !== 'modifying' || artifacts.length === 0}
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
                    {mode === 'executing' && !busy && m.artifactIdx === continueArtifactIdx && currentSkillIdx < (steps.length || plan.length) - 1 && (
                      <button
                        onClick={() => {
                          setAnnotationMode(false)
                          setSelectedAnnotationIds([])
                          executeSkill(currentSkillIdx + 1)
                        }}
                        className="w-full py-2.5 text-sm font-semibold text-white bg-[#115cff] hover:bg-blue-700 transition-colors"
                      >
                        确认，继续下一步 →
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={`inline-block max-w-[85%] rounded-xl px-3 py-2 text-sm text-left ${
                    m.role === 'user' ? 'bg-blue-500 text-white' :
                    m.role === 'system' ? 'bg-zinc-100 text-zinc-400 text-xs' :
                    'bg-zinc-100 text-zinc-700'
                  }`}>{m.text}</div>
                )}
              </div>
            ))}
            {clarifyReady && (
              <button
                onClick={handleClarifyConfirm}
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#115cff] hover:bg-blue-700 disabled:opacity-50 transition-colors rounded-xl"
              >
                {busy ? '提交中...' : '确认，继续下一步 →'}
              </button>
            )}
            <div ref={messagesEndRef} />
          </div>
          <form onSubmit={handleChatSubmit} className="border-t border-zinc-200 p-3">
            {selectedAnnotations.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {selectedAnnotations.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedAnnotationIds(prev => prev.filter(id => id !== item.id))}
                    className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-100 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                    title={`${item.artifactTitle}｜${item.heading}｜${item.snippet}`}
                  >
                    #{item.id}
                    <span className="text-blue-400">×</span>
                  </button>
                ))}
              </div>
            )}
            <input
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder={mode === 'planning' ? '描述你的决策问题...' : annotationMode ? '点击右侧报告区域生成编号，再输入修改意见...' : '输入你的回复...'}
              disabled={busy}
              className="w-full bg-zinc-100 border border-zinc-200 rounded-lg px-3 py-2 text-sm text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-zinc-400 disabled:opacity-50"
            />
          </form>
        </div>

        {/* ── Right: Active Artifact ── */}
        <div className={`${reportFullscreen ? 'fixed inset-0 z-40 bg-white' : 'flex-1'} flex flex-col bg-zinc-50`}>
          {artifacts.length > 0 && (
            <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-3 border-b border-zinc-200 bg-white">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-700 truncate">{artifacts[activeArtifact]?.title || '产出物'}</div>
                <div className="text-xs text-slate-400">
                  {annotationMode ? '评论模式：点击报告区域添加编号标记' : activeArtifactAnnotations.length ? `已添加 ${activeArtifactAnnotations.length} 个评论标记` : '可开启评论模式定位修改位置'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {activeArtifactAnnotations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const activeIds = activeArtifactAnnotations.map(item => item.id)
                      setSelectedAnnotationIds(prev => Array.from(new Set([...prev, ...activeIds])))
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-slate-500 hover:bg-zinc-50"
                  >
                    引用本页标记
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAnnotationMode(prev => !prev)}
                  disabled={artifacts[activeArtifact]?.type !== 'html'}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                    annotationMode ? 'bg-blue-600 text-white hover:bg-blue-700' : 'bg-zinc-900 text-white hover:bg-zinc-800'
                  }`}
                >
                  {annotationMode ? '退出评论' : '添加评论'}
                </button>
              </div>
            </div>
          )}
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
                <iframe
                  key={`${activeArtifact}-${artifacts[activeArtifact].content.length}-${artifacts[activeArtifact].content.slice(0, 48)}`}
                  sandbox="allow-scripts"
                  srcDoc={prepareArtifactHtml(
                    artifacts[activeArtifact].content,
                    activeArtifactAnnotations,
                    annotationMode,
                  )}
                  className="w-full h-full border-0"
                />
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
