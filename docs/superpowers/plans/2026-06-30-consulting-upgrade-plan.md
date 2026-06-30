# SimuBuild 咨询级升级 — 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform workspace from 5-step pipeline into AI consultant dialogue — dynamic skill dispatch, multi-artifact output, template-driven recommendations.

**Architecture:** Add ConsultingSkill layer (7 skills) on top of existing agents. Skill dispatch replaces hardcoded pipeline. Frontend workspace becomes dialogue flow + artifact panel. Keep all existing modules intact.

**Tech Stack:** Python 3.11, FastAPI, LangGraph, React 18, TypeScript, Tailwind CSS

## Global Constraints

- Keep current `BuilderState`, `LangGraph`, `SandboxManager`, `subagent.py`, `analyst.py`, `coder.py` untouched
- ConsultingSkill is a new layer that calls existing agents, not replaces them
- WorkspacePage rewrite — remove 5-step progress bar, confirm/back, step docs
- New right panel shows artifacts (not iframe preview until Recommendation generates HTML)
- 8 Persona templates (3-section profiles) unchanged
- No Docker dependency (HTML output served via StaticFiles)
- Project root: `~/Desktop/simubuild-claude/`

---

### Task 1: ConsultingSkill base class

**Files:**
- Create: `backend/app/agents/consulting.py`

**Interfaces:**
- Produces: `ConsultingSkill` base class with `name`, `description`, `input_fields`, `output_fields`, `output_artifact`, `run(state, persona_call)` method
- Produces: `SkillResult` dataclass with `artifact_title`, `artifact_content`, `state`

- [ ] **Step 1: Write ConsultingSkill base class and SkillResult**

Write `backend/app/agents/consulting.py`:

```python
from dataclasses import dataclass, field
from typing import Callable, Awaitable, Optional
from app.core.state import BuilderState


@dataclass
class SkillResult:
    artifact_title: str
    artifact_content: str        # Markdown or HTML content
    state: BuilderState
    artifact_type: str = "markdown"


class ConsultingSkill:
    name: str = ""
    description: str = ""
    input_fields: list[str] = field(default_factory=list)
    output_fields: list[str] = field(default_factory=list)
    output_artifact: str = ""

    async def run(
        self,
        state: BuilderState,
        persona_call: Optional[Callable[[list[str]], Awaitable[list[dict]]]] = None,
    ) -> SkillResult:
        raise NotImplementedError
```

- [ ] **Step 2: Write unit test**

Write `backend/tests/test_consulting.py`:
```python
from app.agents.consulting import ConsultingSkill, SkillResult

class TestSkill(ConsultingSkill):
    name = "Test"
    async def run(self, state, persona_call=None):
        return SkillResult(
            artifact_title="Test Artifact",
            artifact_content="# Test",
            state=state,
        )

def test_skill_interface():
    skill = TestSkill()
    assert skill.name == "Test"
    assert skill.input_fields == []
    assert skill.output_fields == []
```

- [ ] **Step 3: Run test**

```bash
cd backend && source venv/bin/activate && pytest tests/test_consulting.py -v
```
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add backend/app/agents/consulting.py backend/tests/test_consulting.py
git commit -m "feat: ConsultingSkill base class + SkillResult dataclass"
```

---

### Task 2: Skill registry and dispatch

**Files:**
- Create: `backend/app/agents/skills.py`

**Interfaces:**
- Produces: `get_skill(name: str) -> ConsultingSkill`
- Produces: `list_skills() -> list[ConsultingSkill]`
- Produces: `plan_engagement(user_input: str) -> list[str]` — AI consultant decides which skills to use
- Consumes: `ConsultingSkill` from Task 1

- [ ] **Step 1: Write skills.py with 5 core skills (Scoping, Discovery, Synthesis, Recommendation, CrossExam)**

Write `backend/app/agents/skills.py`:

```python
"""Consulting Skills — the AI consultant's toolkit."""

import json
from app.agents.consulting import ConsultingSkill, SkillResult
from app.core.state import BuilderState


class ScopingSkill(ConsultingSkill):
    name = "Scoping"
    description = "界定商业决策问题——决策树引导 + Socratic 澄清"
    input_fields = ["user_input"]
    output_fields = ["requirement_spec"]
    output_artifact = "咨询项目章程"

    async def run(self, state, persona_call=None):
        from app.agents.analyst import run_analyst
        state = await run_analyst(state, on_subagent_progress=None)
        spec = state.get("requirement_spec", {})
        content = f"""## 咨询项目章程

### 决策问题
{spec.get('core_problem', state.get('user_input', ''))}

### 目标用户
{spec.get('target_user', '未指定')}

### 页面模块
{', '.join(spec.get('sections', []))}

### 视觉风格
{spec.get('style', '专业数据看板')}

### 调研问题
{chr(10).join(f'- {q}' for q in spec.get('research_questions', []))}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


class DiscoverySkill(ConsultingSkill):
    name = "Discovery"
    description = "派 8 位仿真顾客并行访谈，收集原声和决策因子"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "调研发现备忘录"

    async def run(self, state, persona_call=None):
        req_spec = state.get("requirement_spec", {})
        questions = req_spec.get("research_questions", [])
        if not questions:
            questions = ["您对这个产品/品类的购买意愿如何？", "影响您购买决策的关键因素是什么？", "您认为这个价格合理吗？"]

        if persona_call:
            interviews = await persona_call(questions)
        else:
            from app.agents.subagent import dispatch_customer_interviews
            interviews = await dispatch_customer_interviews(questions, max_parallel=8)

        ci = req_spec.get("customer_insights", {})
        ci["interviews"] = interviews
        req_spec["customer_insights"] = ci
        state["requirement_spec"] = req_spec

        # Build memo
        lines = ["## 调研发现备忘录\n", f"### 调研问题\n"]
        for q in questions:
            lines.append(f"- {q}")
        lines.append(f"\n### 受访顾客：{len(interviews)} 位\n")
        for iv in interviews:
            lines.append(f"#### {iv.get('persona_type', '未知')}")
            lines.append(f"**概要：** {iv.get('summary', '')}")
            for r in iv.get("responses", [])[:2]:
                lines.append(f"- Q: {r.get('question', '')}")
                lines.append(f"  A: {r.get('answer', '')}")
            lines.append("")

        return SkillResult(
            artifact_title=self.output_artifact,
            artifact_content="\n".join(lines),
            state=state,
        )


class CrossExamSkill(ConsultingSkill):
    name = "CrossExam"
    description = "让不同 Persona 互相质疑对方观点"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "交叉质证报告"

    async def run(self, state, persona_call=None):
        from app.agents.llm import invoke_structured, parse_json_response
        interviews = state.get("requirement_spec", {}).get("customer_insights", {}).get("interviews", [])
        if len(interviews) < 2:
            return SkillResult(artifact_title=self.output_artifact, artifact_content="## 交叉质证\n\n受访顾客不足2位，跳过交叉质证。", state=state)

        # Pick two contrasting personas
        p1 = interviews[0]
        p2 = interviews[-1]

        raw = await invoke_structured(
            system_prompt="你是分析专家。下面是两位不同消费者的访谈结果，找出她们的共识和分歧。返回JSON: {\"consensus\": [\"共识1\"], \"divergence\": [\"分歧1\"], \"insight\": \"综合分析一句话\"}",
            user_prompt=f"顾客A({p1.get('persona_type')}): {json.dumps(p1.get('responses',[]), ensure_ascii=False)}\n\n顾客B({p2.get('persona_type')}): {json.dumps(p2.get('responses',[]), ensure_ascii=False)}",
            temperature=0.3,
        )
        result = parse_json_response(raw)

        content = f"""## 交叉质证报告

### 对比对象
- A: {p1.get('persona_type', '顾客A')}
- B: {p2.get('persona_type', '顾客B')}

### 共识点
{chr(10).join(f'- {c}' for c in result.get('consensus', []))}

### 分歧点
{chr(10).join(f'- {d}' for d in result.get('divergence', []))}

### 综合分析
{result.get('insight', '')}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


class SynthesisSkill(ConsultingSkill):
    name = "Synthesis"
    description = "因果链分析、因子提取、反事实推演"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "分析底稿"

    async def run(self, state, persona_call=None):
        from app.agents.llm import invoke_structured, parse_json_response
        req_spec = state.get("requirement_spec", {})
        interviews = req_spec.get("customer_insights", {}).get("interviews", [])

        raw = await invoke_structured(
            system_prompt="你是战略分析专家。基于仿真顾客调研数据，进行因果链分析。返回JSON: {\"causal_chain\": [\"链路1\"], \"key_factors\": [{\"factor\": \"因子名\", \"direction\": \"正向/负向\", \"strength\": \"强/中/弱\"}], \"counterfactual\": \"如果关键假设不成立，最可能的替代解释是？\", \"confidence\": \"高/中/低\"}",
            user_prompt=json.dumps({"research_questions": req_spec.get("research_questions", []), "interviews": [{"persona": i.get("persona_type"), "summary": i.get("summary"), "responses": i.get("responses", [])[:2]} for i in interviews]}, ensure_ascii=False),
            temperature=0.3,
        )
        result = parse_json_response(raw)
        req_spec["synthesis"] = result
        state["requirement_spec"] = req_spec

        factors = "\n".join(f"- {f['factor']}（{f['direction']}，强度：{f['strength']}）" for f in result.get("key_factors", []))
        content = f"""## 分析底稿

### 因果链
{chr(10).join(f'- {c}' for c in result.get('causal_chain', []))}

### 关键决策因子
{factors}

### 反事实推演
{result.get('counterfactual', '')}

### 置信度
{result.get('confidence', '未评估')}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


class RecommendationSkill(ConsultingSkill):
    name = "Recommendation"
    description = "按模板生成最终决策建议书"
    input_fields = ["requirement_spec", "page_blueprint"]
    output_fields = ["generated_files"]
    output_artifact = "PLM 决策建议书"

    async def run(self, state, persona_call=None):
        from app.agents.coder import run_coder
        state = await run_coder(state)
        return SkillResult(
            artifact_title=self.output_artifact,
            artifact_content=state.get("generated_files", {}).get("index.html", ""),
            artifact_type="html",
            state=state,
        )


# ── Skill Registry ────────────────────────────

_SKILLS = {
    "Scoping": ScopingSkill(),
    "Discovery": DiscoverySkill(),
    "CrossExam": CrossExamSkill(),
    "Synthesis": SynthesisSkill(),
    "Recommendation": RecommendationSkill(),
}


def get_skill(name: str) -> ConsultingSkill:
    return _SKILLS.get(name)


def list_skills() -> list[ConsultingSkill]:
    return list(_SKILLS.values())


async def plan_engagement(user_input: str) -> list[str]:
    """AI consultant decides which skills to use based on user question type."""
    from app.agents.llm import invoke_structured, parse_json_response

    try:
        raw = await invoke_structured(
            system_prompt="你是战略顾问。判断用户问题需要哪些咨询服务。返回JSON: {\"skills\": [\"Scoping\", \"Discovery\", ...]}\n可用Skills: Scoping, Discovery, CrossExam, Synthesis, Sensitivity, Recommendation, FollowUp",
            user_prompt=user_input,
            temperature=0.2,
        )
        result = parse_json_response(raw)
        skills = result.get("skills", [])
        # Always include Scoping first, Recommendation last
        if "Scoping" not in skills:
            skills.insert(0, "Scoping")
        if "Recommendation" not in skills:
            skills.append("Recommendation")
        return [s for s in skills if s in _SKILLS]
    except Exception:
        return ["Scoping", "Discovery", "CrossExam", "Synthesis", "Recommendation"]
```

- [ ] **Step 2: Verify imports**

```bash
cd backend && source venv/bin/activate && python -c "from app.agents.skills import list_skills; print(len(list_skills()), 'skills loaded')"
```
Expected: `5 skills loaded`

- [ ] **Step 3: Commit**

```bash
git add backend/app/agents/skills.py
git commit -m "feat: 5 consulting skills — Scoping/Discovery/CrossExam/Synthesis/Recommendation"
```

---

### Task 3: Workspace API — skill dispatch endpoint

**Files:**
- Modify: `backend/app/api/steps.py` — add `POST /{project_id}/engage` endpoint
- Modify: `backend/app/main.py` — no change needed (steps router already registered)

**Interfaces:**
- Produces: `POST /api/projects/{id}/engage` — accepts `{prompt}` or uses existing, returns `{plan: ["Scoping",...], project_id}`
- Produces: `GET /api/projects/{id}/skills/{skill_name}` — runs one skill, returns `{artifact_title, artifact_content, artifact_type, next_skill?}`

- [ ] **Step 1: Add engage and skill execution endpoints**

Append to `backend/app/api/steps.py`:

```python
class EngageRequest(BaseModel):
    prompt: str = Field(default="", min_length=0, max_length=5000)

@router.post("/{project_id}/engage")
async def engage_consultant(project_id: str, req: EngageRequest, db: AsyncSession = Depends(get_db)):
    """AI consultant plans the engagement. Returns list of skills to execute."""
    from app.agents.skills import plan_engagement

    prompt = req.prompt
    if not prompt:
        project = await project_service.get_project(project_id, db)
        if project:
            prompt = project.prompt

    plan = await plan_engagement(prompt)
    return {"plan": plan, "project_id": project_id}


@router.get("/{project_id}/skills/{skill_name}")
async def run_skill(project_id: str, skill_name: str, db: AsyncSession = Depends(get_db)):
    """Execute one consulting skill. Returns artifact content."""
    from app.agents.skills import get_skill

    skill = get_skill(skill_name)
    if not skill:
        raise HTTPException(status_code=404, detail={"message": f"Skill not found: {skill_name}"})

    state = await _load_state(project_id, db)

    async def persona_call(questions: list[str]) -> list[dict]:
        from app.agents.subagent import dispatch_customer_interviews
        return await dispatch_customer_interviews(questions, max_parallel=8)

    result = await skill.run(state, persona_call=persona_call)

    # Save state
    async with async_session() as sdb:
        await _save_state(result.state, sdb)

    return {
        "skill": skill_name,
        "artifact_title": result.artifact_title,
        "artifact_content": result.artifact_content,
        "artifact_type": result.artifact_type,
    }
```

- [ ] **Step 2: Verify backend compiles**

```bash
cd backend && source venv/bin/activate && python -c "from app.api.steps import router; print('OK')"
```

- [ ] **Step 3: Commit**

```bash
git add backend/app/api/steps.py
git commit -m "feat: POST /engage + GET /skills/{name} — dynamic skill dispatch API"
```

---

### Task 4: Rewrite WorkspacePage — consultant dialogue flow

**Files:**
- Modify: `frontend/src/pages/WorkspacePage.tsx` — complete rewrite

**Goal:** Replace 5-step pipeline with consultant dialogue + artifact panel.

**New state model:**
- `messages`: conversation messages (user/agent/system)
- `artifacts`: list of `{title, content, type}` from completed skills
- `plan`: list of skill names to execute
- `currentSkillIdx`: which skill is running
- `mode`: 'planning' | 'executing' | 'modifying'

**Flow:**
1. On mount (new project): POST /engage → get plan → Scoping skill auto-runs
2. Scoping returns: shows artifact in right panel, presents scoping questions in left dialogue
3. User confirms → next skill runs → artifact accumulates
4. After all skills: Recommendation runs → generates HTML → right panel shows decision brief

- [ ] **Step 1: Write the rewritten WorkspacePage**

Write `frontend/src/pages/WorkspacePage.tsx`:

```tsx
import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { getProject, getStepStreamUrl } from '../lib/api'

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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── On mount ──
  useEffect(() => {
    if (!id) return
    getProject(id).then(p => {
      if (p.preview_url) {
        setPreviewUrl(p.preview_url)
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
      setActiveArtifact(prev => artifacts.length) // point to new artifact
      setBusy(false)

      // If Recommendation, set preview URL
      if (skillName === 'Recommendation') {
        const pres = await fetch(`/api/projects/${id}/preview`)
        const pdata = await pres.json()
        setPreviewUrl(pdata.preview_url)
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
```

- [ ] **Step 2: Build and verify**

```bash
cd frontend && npm run build
```
Expected: build succeeds

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/WorkspacePage.tsx
git commit -m "feat: rewrite WorkspacePage — consultant dialogue + artifact panel"
```

---

### Task 5: Wire up — start engagement on new project mount

**Files:**
- Modify: `frontend/src/lib/api.ts` — add `engageConsultant`, `runSkill` functions

- [ ] **Step 1: Add API functions**

Append to `frontend/src/lib/api.ts`:

```typescript
export async function engageConsultant(projectId: string, prompt?: string): Promise<{ plan: string[] }> {
  const res = await fetch(`${BASE}/projects/${projectId}/engage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt || '' }),
  })
  if (!res.ok) throw new Error('Engage failed')
  return res.json()
}

export async function runSkill(projectId: string, skillName: string): Promise<{
  skill: string; artifact_title: string; artifact_content: string; artifact_type: string
}> {
  const res = await fetch(`${BASE}/projects/${projectId}/skills/${skillName}`)
  if (!res.ok) throw new Error('Skill failed')
  return res.json()
}
```

- [ ] **Step 2: Build**

```bash
cd frontend && npm run build
```
Expected: build succeeds

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/api.ts
git commit -m "feat: engageConsultant + runSkill API functions"
```

---

### Task 6: End-to-end test and sanity check

**Goal:** Start the app, create a project, verify the consultant flow works.

- [ ] **Step 1: Start backend and frontend**

```bash
cd backend && source venv/bin/activate && uvicorn app.main:app --reload --port 8001 &
cd frontend && npm run dev -- --port 5174 &
```

- [ ] **Step 2: Create project via API and test engage**

```bash
PROJ=$(curl -s -X POST http://localhost:8001/api/projects \
  -H "Content-Type: application/json" \
  -d '{"prompt":"下季度针织品类是否值得加大投入？"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['project_id'])")

curl -s -X POST "http://localhost:8001/api/projects/$PROJ/engage" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"下季度针织品类是否值得加大投入？"}'
```
Expected: returns `{"plan": ["Scoping","Discovery","CrossExam","Synthesis","Recommendation"], "project_id":"..."}

- [ ] **Step 3: Test each skill**

```bash
for skill in Scoping Discovery CrossExam Synthesis Recommendation; do
  echo "=== $skill ==="
  curl -s "http://localhost:8001/api/projects/$PROJ/skills/$skill" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('artifact_title','ERROR'))"
done
```
Expected: each skill returns an artifact title

- [ ] **Step 4: Open browser**

Navigate to `http://localhost:5174`, create a project, observe consultant dialogue flow.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "test: end-to-end consultant flow verification"
```

---

## Plan Completion Checklist

- [ ] All 5 skills execute without error
- [ ] Scoping generates 咨询项目章程
- [ ] Discovery runs 8 Persona parallel interviews
- [ ] CrossExam generates 共识/分歧 report
- [ ] Synthesis generates 分析底稿 with causal chain
- [ ] Recommendation generates HTML decision brief
- [ ] Frontend dialogue flow works: messages → artifacts accumulate
- [ ] Right panel artifact tab switching works
- [ ] Enter in chat advances the workflow
