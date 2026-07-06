# Consulting Harness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking; checked items below are complete.
> **Status:** Implemented and verified on 2026-07-06. The checked tasks below reflect the completed harness engineering work.

**Goal:** Build a lightweight fashion consulting harness that routes merchandise-planning questions into six dynamic consultation flows and foregrounds 8-10 simulated customer interviews.

**Architecture:** Add a backend harness layer around the existing consulting skills rather than replacing the current skill execution API. The harness owns intent classification, whitelisted plan selection, dynamic step metadata, demo customer source selection, and research event storage inside `requirement_spec["_consulting_harness"]`. The frontend consumes stable step instances and artifact responses so it does not branch by consulting intent.

**Tech Stack:** FastAPI, Python 3.10+ typing, existing `BuilderState`, existing `ConsultingSkill`, React + TypeScript, Vite, existing node static tests and Python `unittest`.

## Completion Evidence

Implementation commits after this plan introduced the harness catalog, demo customer source, harness-aware Discovery artifact, dynamic Workspace steps, and state preservation fixes.

Fresh verification run on 2026-07-06:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_consulting_harness backend.tests.test_customer_source backend.tests.test_merchandise_scoping backend.tests.test_scoping_copy_static
node frontend/tests/home-input-tools.test.mjs
node frontend/tests/workspace-skill-labels.test.mjs
node frontend/tests/workspace-dynamic-steps.test.mjs
npm run build
```

Result:

- Backend focused suite: 16 tests passed.
- Frontend static tests: passed.
- Frontend production build: passed.

Additional hardening included:

- `step_id` is validated against the requested `skill_name` before a step can be marked done.
- Skill execution now persists harness step status as `running`, `done`, or `error`.
- Workspace now renders all returned Discovery research events instead of truncating the interview process to three messages.

Remaining known follow-ups:

- Replace the local `DemoCustomerSource` with a real customer API implementation behind the same source boundary when demo risk is lower.
- Upgrade research progress from post-skill returned events to true streaming events if the live interview feeling becomes a priority.

## Global Constraints

- First phase is fixed to the `merchandise_planner` role.
- First phase covers exactly six intents: new product opportunity, hero product review, competitor style analysis, price band decision, customer scene analysis, selling point diagnosis.
- Plans must come from a backend whitelist catalog; LLM output must not create arbitrary frontend steps.
- Demo uses locally simulated 8-10 customers; do not integrate the real 300k customer API in this phase.
- Keep current `BuilderState` and persist harness data under `requirement_spec["_consulting_harness"]`.
- Frontend must consume one stable step instance shape instead of hardcoding six page flows.
- Keep existing routes working: `/api/projects/{project_id}/engage` and `/api/projects/{project_id}/skills/{skill_name}`.

---

## File Structure

- Create `backend/app/agents/harness.py`: intent classifier, plan catalog, step instance helpers, harness state helpers.
- Create `backend/app/agents/customer_source.py`: demo customer source, customer/interview structures, research event generation.
- Modify `backend/app/agents/skills.py`: use harness metadata in Scoping and Discovery, add business-specific artifact titles and upgraded research artifact layout.
- Modify `backend/app/api/steps.py`: return dynamic `steps` from engage and pass `step_id` to skill execution when provided.
- Modify `frontend/src/lib/api.ts`: add TypeScript types for `ConsultingStepInstance`, `ConsultingEngagement`, and richer `runSkill` response.
- Modify `frontend/src/pages/WorkspacePage.tsx`: store dynamic step instances, render labels/status from step metadata, show simulated customer research messages during Discovery.
- Create `backend/tests/test_consulting_harness.py`: backend harness and plan catalog tests.
- Create `backend/tests/test_customer_source.py`: demo customer source and research event tests.
- Create `frontend/tests/workspace-dynamic-steps.test.mjs`: static frontend tests for dynamic step consumption.

---

### Task 1: Backend Harness Plan Catalog

**Files:**
- Create: `backend/app/agents/harness.py`
- Test: `backend/tests/test_consulting_harness.py`
- Modify: `backend/app/agents/skills.py`
- Modify: `backend/app/api/steps.py`

**Interfaces:**
- Consumes: `get_current_user_profile() -> dict`
- Produces:
  - `class ConsultingStepInstance(TypedDict)`
  - `class ConsultingPlan(TypedDict)`
  - `class ConsultingEngagement(TypedDict)`
  - `class ConsultingHarness`
  - `def classify_merchandise_intent(text: str) -> str`
  - `def get_plan_for_intent(intent: str) -> ConsultingPlan`
  - `def init_harness_state(requirement_spec: dict | None, engagement: ConsultingEngagement) -> dict`
  - `async def plan_engagement_detail(user_input: str) -> ConsultingEngagement`
  - Backward-compatible `plan_engagement(user_input: str) -> list[str]`

- [x] **Step 1: Write failing harness tests**

Create `backend/tests/test_consulting_harness.py`:

```python
import unittest


class ConsultingHarnessTests(unittest.IsolatedAsyncioTestCase):
    def test_classifies_all_six_merchandise_intents(self):
        from app.agents.harness import classify_merchandise_intent

        cases = {
            "我想判断一个防晒衬衫新品方向值不值得做": "new_product_opportunity",
            "这个爆款针织下一季还能不能继续复用": "hero_product_review",
            "我想分析竞品款式，找到差异化机会": "competitor_style_analysis",
            "这条连衣裙应该放在哪个价格带": "price_band_decision",
            "目标客群到底是谁，真实穿着场景是什么": "customer_scene_analysis",
            "用户有兴趣但不转化，卖点应该怎么表达": "selling_point_diagnosis",
        }

        for prompt, expected in cases.items():
            with self.subTest(prompt=prompt):
                self.assertEqual(classify_merchandise_intent(prompt), expected)

    def test_plan_catalog_returns_four_whitelisted_steps(self):
        from app.agents.harness import get_plan_for_intent

        plan = get_plan_for_intent("competitor_style_analysis")

        self.assertEqual(plan["id"], "merch_competitor_style_v1")
        self.assertEqual(len(plan["steps"]), 4)
        self.assertEqual([step["phase"] for step in plan["steps"]], [
            "scope",
            "research",
            "analysis",
            "recommendation",
        ])
        self.assertEqual(plan["steps"][1]["label"], "仿真竞品用户调研")
        self.assertTrue(all(step["skillName"] for step in plan["steps"]))

    async def test_plan_engagement_detail_returns_dynamic_steps_and_legacy_plan(self):
        from app.agents.skills import plan_engagement, plan_engagement_detail

        engagement = await plan_engagement_detail("我想判断一款针织新品值不值得做")
        legacy = await plan_engagement("我想判断一款针织新品值不值得做")

        self.assertEqual(engagement["intent"], "new_product_opportunity")
        self.assertEqual(engagement["role"], "merchandise_planner")
        self.assertEqual(len(engagement["steps"]), 4)
        self.assertEqual(legacy, [step["skillName"] for step in engagement["steps"]])

    def test_harness_state_is_stored_under_requirement_spec(self):
        from app.agents.harness import init_harness_state, get_plan_for_intent

        plan = get_plan_for_intent("price_band_decision")
        engagement = {
            "intent": "price_band_decision",
            "role": "merchandise_planner",
            "role_label": "商品企划",
            "plan_id": plan["id"],
            "plan_title": plan["title"],
            "steps": plan["steps"],
        }

        spec = init_harness_state({"core_problem": "定价"}, engagement)

        harness = spec["_consulting_harness"]
        self.assertEqual(harness["intent"], "price_band_decision")
        self.assertEqual(harness["plan_id"], "merch_price_band_v1")
        self.assertEqual(harness["steps"][0]["status"], "pending")
        self.assertEqual(harness["research_events"], [])
        self.assertEqual(harness["customer_sample"], [])
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_consulting_harness
```

Expected: fail with `ModuleNotFoundError: No module named 'app.agents.harness'`.

- [x] **Step 3: Implement `backend/app/agents/harness.py`**

Create `backend/app/agents/harness.py`:

```python
from __future__ import annotations

from copy import deepcopy
from typing import Literal, TypedDict

from app.core.user_context import get_current_user_profile

ConsultingPhase = Literal["scope", "research", "analysis", "recommendation"]
StepStatus = Literal["pending", "running", "done", "error"]


class ConsultingStepInstance(TypedDict, total=False):
    id: str
    label: str
    phase: ConsultingPhase
    status: StepStatus
    skillName: str
    artifactTitle: str
    artifactType: Literal["html", "markdown", "json"]


class ConsultingPlan(TypedDict):
    id: str
    intent: str
    title: str
    steps: list[ConsultingStepInstance]


class ConsultingEngagement(TypedDict):
    intent: str
    role: str
    role_label: str
    plan_id: str
    plan_title: str
    steps: list[ConsultingStepInstance]


PLAN_CATALOG: dict[str, ConsultingPlan] = {
    "new_product_opportunity": {
        "id": "merch_new_product_v1",
        "intent": "new_product_opportunity",
        "title": "新品方向判断",
        "steps": [
            {"id": "scope_new_product", "label": "确认咨询任务", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "咨询任务确认", "artifactType": "html"},
            {"id": "research_new_product", "label": "仿真顾客调研", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "仿真顾客调研", "artifactType": "html"},
            {"id": "analysis_new_product", "label": "商品机会评估", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "商品机会评估", "artifactType": "html"},
            {"id": "recommend_new_product", "label": "开发优先级建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "开发优先级建议", "artifactType": "html"},
        ],
    },
    "hero_product_review": {
        "id": "merch_hero_review_v1",
        "intent": "hero_product_review",
        "title": "爆款复盘",
        "steps": [
            {"id": "scope_hero_review", "label": "确认复盘对象", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "复盘对象确认", "artifactType": "html"},
            {"id": "research_hero_review", "label": "仿真顾客回访", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "爆款顾客回访", "artifactType": "html"},
            {"id": "analysis_hero_review", "label": "爆款因子拆解", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "爆款因子拆解", "artifactType": "html"},
            {"id": "recommend_hero_review", "label": "下一季复用建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "下一季复用建议", "artifactType": "html"},
        ],
    },
    "competitor_style_analysis": {
        "id": "merch_competitor_style_v1",
        "intent": "competitor_style_analysis",
        "title": "竞品款式分析",
        "steps": [
            {"id": "scope_competitor", "label": "确认竞品问题", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "竞品问题确认", "artifactType": "html"},
            {"id": "research_competitor", "label": "仿真竞品用户调研", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "竞品用户调研", "artifactType": "html"},
            {"id": "analysis_competitor", "label": "竞品卖点/缺口分析", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "竞品卖点与缺口分析", "artifactType": "html"},
            {"id": "recommend_competitor", "label": "差异化切入建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "差异化切入建议", "artifactType": "html"},
        ],
    },
    "price_band_decision": {
        "id": "merch_price_band_v1",
        "intent": "price_band_decision",
        "title": "价格带判断",
        "steps": [
            {"id": "scope_price", "label": "确认定价问题", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "定价问题确认", "artifactType": "html"},
            {"id": "research_price", "label": "仿真价格感知调研", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "价格感知调研", "artifactType": "html"},
            {"id": "analysis_price", "label": "价格锚点与风险分析", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "价格锚点与风险分析", "artifactType": "html"},
            {"id": "recommend_price", "label": "价格带建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "价格带建议", "artifactType": "html"},
        ],
    },
    "customer_scene_analysis": {
        "id": "merch_customer_scene_v1",
        "intent": "customer_scene_analysis",
        "title": "客群与场景判断",
        "steps": [
            {"id": "scope_customer_scene", "label": "确认客群问题", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "客群问题确认", "artifactType": "html"},
            {"id": "research_customer_scene", "label": "仿真目标客群访谈", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "目标客群访谈", "artifactType": "html"},
            {"id": "analysis_customer_scene", "label": "场景/动机归因", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "场景与动机归因", "artifactType": "html"},
            {"id": "recommend_customer_scene", "label": "客群与商品需求建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "客群与商品需求建议", "artifactType": "html"},
        ],
    },
    "selling_point_diagnosis": {
        "id": "merch_selling_point_v1",
        "intent": "selling_point_diagnosis",
        "title": "卖点表达诊断",
        "steps": [
            {"id": "scope_selling_point", "label": "确认转化问题", "phase": "scope", "status": "pending", "skillName": "Scoping", "artifactTitle": "转化问题确认", "artifactType": "html"},
            {"id": "research_selling_point", "label": "仿真购买阻碍访谈", "phase": "research", "status": "pending", "skillName": "Discovery", "artifactTitle": "购买阻碍访谈", "artifactType": "html"},
            {"id": "analysis_selling_point", "label": "卖点表达诊断", "phase": "analysis", "status": "pending", "skillName": "Synthesis", "artifactTitle": "卖点表达诊断", "artifactType": "html"},
            {"id": "recommend_selling_point", "label": "表达优化建议", "phase": "recommendation", "status": "pending", "skillName": "Recommendation", "artifactTitle": "表达优化建议", "artifactType": "html"},
        ],
    },
}


def classify_merchandise_intent(text: str) -> str:
    text = text or ""
    if any(word in text for word in ["爆款", "复盘", "复用", "下一季还能"]):
        return "hero_product_review"
    if any(word in text for word in ["竞品", "对标", "差异化", "切入机会"]):
        return "competitor_style_analysis"
    if any(word in text for word in ["价格带", "定价", "价格", "多少钱"]):
        return "price_band_decision"
    if any(word in text for word in ["客群", "人群", "用户是谁", "穿着场景", "场景"]):
        return "customer_scene_analysis"
    if any(word in text for word in ["卖点", "表达", "不转化", "转化", "购买阻碍"]):
        return "selling_point_diagnosis"
    return "new_product_opportunity"


def get_plan_for_intent(intent: str) -> ConsultingPlan:
    plan = PLAN_CATALOG.get(intent) or PLAN_CATALOG["new_product_opportunity"]
    return deepcopy(plan)


def init_harness_state(requirement_spec: dict | None, engagement: ConsultingEngagement) -> dict:
    spec = dict(requirement_spec or {})
    spec["_consulting_harness"] = {
        "intent": engagement["intent"],
        "role": engagement["role"],
        "role_label": engagement["role_label"],
        "plan_id": engagement["plan_id"],
        "plan_title": engagement["plan_title"],
        "steps": deepcopy(engagement["steps"]),
        "research_events": [],
        "customer_sample": [],
    }
    return spec


class ConsultingHarness:
    async def plan(self, user_input: str) -> ConsultingEngagement:
        profile = get_current_user_profile()
        intent = classify_merchandise_intent(user_input)
        plan = get_plan_for_intent(intent)
        return {
            "intent": intent,
            "role": profile.get("role", "merchandise_planner"),
            "role_label": profile.get("role_label", "商品企划"),
            "plan_id": plan["id"],
            "plan_title": plan["title"],
            "steps": plan["steps"],
        }
```

- [x] **Step 4: Wire new detail plan into `skills.py`**

Modify the bottom of `backend/app/agents/skills.py`:

```python
async def plan_engagement_detail(user_input: str) -> dict:
    from app.agents.harness import ConsultingHarness
    return await ConsultingHarness().plan(user_input)


async def plan_engagement(user_input: str) -> list[str]:
    """Backward-compatible plan for callers that still expect skill names."""
    engagement = await plan_engagement_detail(user_input)
    return [step["skillName"] for step in engagement["steps"]]
```

- [x] **Step 5: Update engage endpoint to return dynamic steps**

Modify `backend/app/api/steps.py` in `engage_consultant`:

```python
@router.post("/{project_id}/engage")
async def engage_consultant(project_id: str, req: EngageRequest, db: AsyncSession = Depends(get_db)):
    """AI consultant plans the engagement. Returns dynamic steps and legacy plan."""
    from app.agents.skills import plan_engagement_detail
    from app.agents.harness import init_harness_state

    prompt = req.prompt
    project = await project_service.get_project(project_id, db)
    if not prompt and project:
        prompt = project.prompt

    engagement = await plan_engagement_detail(prompt)
    legacy_plan = [step["skillName"] for step in engagement["steps"]]

    if project:
        existing_spec = json.loads(project.requirement_spec) if project.requirement_spec else {}
        state_spec = init_harness_state(existing_spec, engagement)
        await project_service.update_project_status(
            project_id=project_id,
            status=project.status,
            preview_url=project.preview_url,
            preview_port=None,
            requirement_spec=json.dumps(state_spec, ensure_ascii=False),
            page_blueprint=project.page_blueprint,
            db=db,
        )

    return {
        "plan": legacy_plan,
        "steps": engagement["steps"],
        "intent": engagement["intent"],
        "plan_id": engagement["plan_id"],
        "plan_title": engagement["plan_title"],
        "project_id": project_id,
    }
```

- [x] **Step 6: Run backend tests**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_consulting_harness backend.tests.test_merchandise_scoping backend.tests.test_scoping_copy_static
```

Expected: all tests pass.

- [x] **Step 7: Commit**

```bash
git add backend/app/agents/harness.py backend/app/agents/skills.py backend/app/api/steps.py backend/tests/test_consulting_harness.py
git commit -m "feat: add consulting harness plan catalog"
```

---

### Task 2: Demo Customer Source And Research Events

**Files:**
- Create: `backend/app/agents/customer_source.py`
- Test: `backend/tests/test_customer_source.py`
- Modify: `backend/app/agents/subagent.py`

**Interfaces:**
- Consumes:
  - `class ResearchContext(TypedDict)`
  - `dispatch_customer_interviews(questions, max_parallel, on_progress=None)`
- Produces:
  - `class DemoCustomerSource`
  - `async def select_customers(context: ResearchContext) -> list[dict]`
  - `async def interview_customers(context: ResearchContext, questions: list[str], on_event=None) -> tuple[list[dict], list[dict]]`
  - `def customer_groups_for_intent(intent: str) -> list[str]`

- [x] **Step 1: Write failing customer source tests**

Create `backend/tests/test_customer_source.py`:

```python
import unittest


class DemoCustomerSourceTests(unittest.IsolatedAsyncioTestCase):
    def test_customer_groups_change_by_intent(self):
        from app.agents.customer_source import customer_groups_for_intent

        self.assertIn("竞品用户", customer_groups_for_intent("competitor_style_analysis"))
        self.assertIn("价格敏感用户", customer_groups_for_intent("price_band_decision"))
        self.assertIn("有兴趣未购买用户", customer_groups_for_intent("selling_point_diagnosis"))

    async def test_select_customers_returns_eight_to_ten_customers_with_profiles(self):
        from app.agents.customer_source import DemoCustomerSource

        source = DemoCustomerSource()
        customers = await source.select_customers({
            "intent": "price_band_decision",
            "user_input": "这条连衣裙应该放在哪个价格带",
            "category": "连衣裙",
        })

        self.assertGreaterEqual(len(customers), 8)
        self.assertLessEqual(len(customers), 10)
        self.assertTrue(all("persona_type" in customer for customer in customers))
        self.assertTrue(all("profile" in customer for customer in customers))

    async def test_interview_customers_returns_interviews_and_research_events(self):
        from app.agents.customer_source import DemoCustomerSource

        source = DemoCustomerSource()
        events = []

        async def on_event(event):
            events.append(event)

        interviews, research_events = await source.interview_customers(
            {"intent": "customer_scene_analysis", "user_input": "目标客群是谁"},
            ["你会在什么场景穿这类衣服？"],
            on_event=on_event,
        )

        self.assertGreaterEqual(len(interviews), 8)
        self.assertEqual(len(research_events), len(interviews))
        self.assertEqual(len(events), len(interviews))
        first = research_events[0]
        self.assertEqual(first["type"], "customer_interview")
        self.assertIn("voice", first)
        self.assertIn("analysis_tags", first)
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Expected: fail with `ModuleNotFoundError: No module named 'app.agents.customer_source'`.

- [x] **Step 3: Implement `customer_source.py`**

Create `backend/app/agents/customer_source.py`:

```python
from __future__ import annotations

from typing import Awaitable, Callable, TypedDict

from app.agents.subagent import PERSONA_TEMPLATES, dispatch_customer_interviews


class ResearchContext(TypedDict, total=False):
    intent: str
    user_input: str
    category: str
    target_customer: str


INTENT_CUSTOMER_GROUPS = {
    "new_product_opportunity": ["目标客群", "潜在新客", "犹豫型顾客"],
    "hero_product_review": ["已购买老客", "复购潜力客", "流失顾客"],
    "competitor_style_analysis": ["竞品用户", "品牌老客", "替代品购买者"],
    "price_band_decision": ["价格敏感用户", "品质敏感用户", "品牌忠诚用户"],
    "customer_scene_analysis": ["目标客群", "不同生活方式用户", "场景驱动用户"],
    "selling_point_diagnosis": ["有兴趣未购买用户", "内容触达用户", "转化失败用户"],
}


def customer_groups_for_intent(intent: str) -> list[str]:
    return INTENT_CUSTOMER_GROUPS.get(intent, INTENT_CUSTOMER_GROUPS["new_product_opportunity"])


def _voice_from_interview(interview: dict) -> str:
    for response in interview.get("responses", []):
        answer = str(response.get("answer", "")).strip()
        if answer:
            return answer
    return str(interview.get("summary", "")).strip()


def _analysis_tags(interview: dict) -> list[str]:
    persona_type = str(interview.get("persona_type", "顾客"))
    summary = str(interview.get("summary", ""))
    tags = [persona_type]
    for keyword in ["价格", "面料", "版型", "场景", "品牌", "竞品", "转化", "复购"]:
        if keyword in summary or keyword in _voice_from_interview(interview):
            tags.append(keyword)
    return tags[:4]


class DemoCustomerSource:
    async def select_customers(self, context: ResearchContext) -> list[dict]:
        groups = customer_groups_for_intent(context.get("intent", "new_product_opportunity"))
        customers = []
        for index, persona in enumerate(PERSONA_TEMPLATES[:10]):
            group = groups[index % len(groups)]
            customers.append({
                "id": f"demo_customer_{index + 1}",
                "persona_type": f"{group}｜{persona['type']}",
                "profile": persona["profile"],
                "source": "demo",
                "base_type": persona["type"],
            })
        return customers[:10]

    async def interview_customers(
        self,
        context: ResearchContext,
        questions: list[str],
        on_event: Callable[[dict], Awaitable[None]] | None = None,
    ) -> tuple[list[dict], list[dict]]:
        interviews = await dispatch_customer_interviews(questions, max_parallel=10)
        customers = await self.select_customers(context)
        events = []
        total = min(len(interviews), len(customers))

        for index, interview in enumerate(interviews[:total]):
            customer = customers[index]
            interview["persona_type"] = customer["persona_type"]
            interview["persona_profile"] = customer
            voice = _voice_from_interview(interview)
            event = {
                "type": "customer_interview",
                "customer_id": customer["id"],
                "persona": customer["persona_type"],
                "completed": index + 1,
                "total": total,
                "voice": voice,
                "analysis_tags": _analysis_tags(interview),
                "summary": interview.get("summary", ""),
            }
            events.append(event)
            if on_event:
                await on_event(event)
        return interviews[:total], events
```

- [x] **Step 4: Run customer source tests**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source
```

Expected: pass.

- [x] **Step 5: Commit**

```bash
git add backend/app/agents/customer_source.py backend/tests/test_customer_source.py
git commit -m "feat: add demo customer source"
```

---

### Task 3: Harness-Aware Discovery Artifact

**Files:**
- Modify: `backend/app/agents/skills.py`
- Test: `backend/tests/test_merchandise_scoping.py`
- Test: `backend/tests/test_customer_source.py`

**Interfaces:**
- Consumes:
  - `DemoCustomerSource.interview_customers(context, questions, on_event=None)`
  - `requirement_spec["_consulting_harness"]`
- Produces:
  - Discovery stores `customer_insights.interviews`
  - Discovery stores `_consulting_harness.research_events`
  - Discovery stores `_consulting_harness.customer_sample`
  - Discovery artifact includes `样本结构`, `顾客原声摘录`, `共性洞察`, `分歧点`, `对企划决策的影响`

- [x] **Step 1: Add failing Discovery artifact test**

Append to `backend/tests/test_customer_source.py`:

```python
class DiscoveryArtifactTests(unittest.IsolatedAsyncioTestCase):
    async def test_discovery_uses_harness_context_and_outputs_research_panel(self):
        from app.agents.skills import DiscoverySkill
        from app.core.state import make_initial_state

        state = make_initial_state("proj_research", "我想分析竞品款式", "/tmp/proj_research")
        state["requirement_spec"] = {
            "research_questions": ["你为什么会选择竞品？"],
            "_consulting_harness": {
                "intent": "competitor_style_analysis",
                "role": "merchandise_planner",
                "role_label": "商品企划",
                "plan_id": "merch_competitor_style_v1",
                "plan_title": "竞品款式分析",
                "steps": [],
                "research_events": [],
                "customer_sample": [],
            },
        }

        async def fake_persona_call(questions):
            return [{
                "persona_type": "竞品用户｜价格敏感型",
                "responses": [{"question": questions[0], "answer": "我会先看竞品，因为它的面料卖点说得更直接。"}],
                "summary": "愿意比较竞品，关注面料表达和价格。",
            }]

        result = await DiscoverySkill().run(state, persona_call=fake_persona_call)
        spec = result.state["requirement_spec"]
        harness = spec["_consulting_harness"]

        self.assertIn("样本结构", result.artifact_content)
        self.assertIn("顾客原声摘录", result.artifact_content)
        self.assertIn("共性洞察", result.artifact_content)
        self.assertIn("对企划决策的影响", result.artifact_content)
        self.assertEqual(harness["research_events"][0]["type"], "customer_interview")
        self.assertIn("竞品用户", harness["research_events"][0]["persona"])
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source.DiscoveryArtifactTests
```

Expected: fail because current Discovery artifact does not include the new panel sections and does not store `research_events`.

- [x] **Step 3: Update DiscoverySkill to use harness context**

Modify `DiscoverySkill.run` in `backend/app/agents/skills.py` so the interview block becomes:

```python
        harness = req_spec.get("_consulting_harness", {})
        research_context = {
            "intent": harness.get("intent", "new_product_opportunity"),
            "user_input": state.get("user_input", ""),
            "category": req_spec.get("merchandise_scope", {}).get("category", ""),
            "target_customer": req_spec.get("target_customer", ""),
        }

        if persona_call:
            interviews = await persona_call(questions)
            research_events = []
            total = len(interviews)
            for index, interview in enumerate(interviews):
                voice = ""
                for response in interview.get("responses", []):
                    if response.get("answer"):
                        voice = response["answer"]
                        break
                research_events.append({
                    "type": "customer_interview",
                    "persona": interview.get("persona_type", "仿真顾客"),
                    "completed": index + 1,
                    "total": total,
                    "voice": voice or interview.get("summary", ""),
                    "analysis_tags": [interview.get("persona_type", "仿真顾客")],
                    "summary": interview.get("summary", ""),
                })
        else:
            from app.agents.customer_source import DemoCustomerSource
            interviews, research_events = await DemoCustomerSource().interview_customers(
                research_context,
                questions,
            )

        harness["research_events"] = research_events
        harness["customer_sample"] = [
            {
                "persona": event.get("persona", ""),
                "summary": event.get("summary", ""),
                "tags": event.get("analysis_tags", []),
            }
            for event in research_events
        ]
        req_spec["_consulting_harness"] = harness
```

- [x] **Step 4: Replace Discovery artifact content with panel layout**

Still in `DiscoverySkill.run`, replace the old HTML construction with:

```python
        sample_items = ''.join(
            f'<div class="sample-card"><strong>{escape(event.get("persona", ""))}</strong><span>{escape(event.get("summary", ""))}</span></div>'
            for event in research_events
        )
        voice_items = ''.join(
            f'<li><strong>{escape(event.get("persona", ""))}</strong><p>{escape(event.get("voice", ""))}</p></li>'
            for event in research_events[:6]
        )
        tag_counts = {}
        for event in research_events:
            for tag in event.get("analysis_tags", []):
                tag_counts[tag] = tag_counts.get(tag, 0) + 1
        insight_items = ''.join(
            f'<li>{escape(tag)}：{count} 位顾客提到或表现出相关信号</li>'
            for tag, count in sorted(tag_counts.items(), key=lambda item: item[1], reverse=True)[:5]
        )
        divergence_items = ''.join(
            f'<li>{escape(event.get("persona", ""))} 的反馈与其他样本形成差异：{escape(event.get("voice", ""))}</li>'
            for event in research_events[-2:]
        )

        content = f"""<div class="artifact research-panel">
<style>
.artifact{{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:900px;margin:0 auto;padding:28px;color:#202939;background:#fff}}
.artifact h2{{font-size:26px;font-weight:800;margin:0 0 8px;color:#121926}}
.artifact .subtitle{{font-size:14px;color:#697586;line-height:1.6;margin:0 0 20px}}
.artifact .section{{border:1px solid #e4e9f0;border-radius:16px;padding:18px 20px;margin-bottom:14px;background:#fff}}
.artifact .section h3{{font-size:17px;font-weight:780;color:#303847;margin:0 0 12px}}
.artifact .sample-grid{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
.artifact .sample-card{{display:flex;flex-direction:column;gap:5px;background:#fbfcfe;border:1px solid #edf1f5;border-radius:12px;padding:12px}}
.artifact .sample-card strong{{font-size:13px;color:#334155}}
.artifact .sample-card span{{font-size:12px;color:#697586;line-height:1.5}}
.artifact ul{{list-style:none;padding:0;margin:0;display:grid;gap:9px}}
.artifact li{{background:#fbfcfe;border:1px solid #edf1f5;border-radius:12px;padding:12px 14px;font-size:14px;color:#364152;line-height:1.55}}
.artifact li strong{{display:block;color:#111827;margin-bottom:5px}}
.artifact li p{{margin:0;color:#475467}}
@media(max-width:720px){{.artifact{{padding:18px}}.artifact .sample-grid{{grid-template-columns:1fr}}}}
</style>
<h2>{escape(harness.get("plan_title", "仿真顾客调研"))}</h2>
<p class="subtitle">本轮调研模拟 {len(interviews)} 位顾客，重点验证商品对象、购买动机、顾虑和企划判断风险。</p>
<div class="section"><h3>样本结构</h3><div class="sample-grid">{sample_items}</div></div>
<div class="section"><h3>顾客原声摘录</h3><ul>{voice_items}</ul></div>
<div class="section"><h3>共性洞察</h3><ul>{insight_items or '<li>当前样本没有形成明显共性，需要追加访谈。</li>'}</ul></div>
<div class="section"><h3>分歧点</h3><ul>{divergence_items}</ul></div>
<div class="section"><h3>对企划决策的影响</h3><ul><li>后续分析需要把顾客原声转成商品定位、价格带、卖点表达和开发优先级判断。</li></ul></div>
</div>"""
```

Add `from html import escape` is already present at file top, so do not duplicate.

- [x] **Step 5: Run Discovery tests**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_customer_source backend.tests.test_merchandise_scoping
```

Expected: all tests pass.

- [x] **Step 6: Commit**

```bash
git add backend/app/agents/skills.py backend/tests/test_customer_source.py
git commit -m "feat: upgrade discovery research artifact"
```

---

### Task 4: API And Workspace Dynamic Steps

**Files:**
- Modify: `backend/app/api/steps.py`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/pages/WorkspacePage.tsx`
- Test: `frontend/tests/workspace-dynamic-steps.test.mjs`

**Interfaces:**
- Consumes:
  - Engage response `{ plan, steps, intent, plan_id, plan_title }`
  - Skill response includes optional `step`
- Produces:
  - Frontend `ConsultingStepInstance`
  - Workspace restore from `requirement_spec._consulting_harness.steps`
  - Running research messages from `requirement_spec._consulting_harness.research_events`

- [x] **Step 1: Write failing frontend static test**

Create `frontend/tests/workspace-dynamic-steps.test.mjs`:

```js
import assert from 'node:assert/strict'
import fs from 'node:fs'

const workspace = fs.readFileSync(new URL('../src/pages/WorkspacePage.tsx', import.meta.url), 'utf8')
const api = fs.readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8')

assert.match(api, /export interface ConsultingStepInstance/)
assert.match(api, /export interface ConsultingEngagement/)
assert.match(api, /steps: ConsultingStepInstance\[\]/)

assert.match(workspace, /const savedHarness = \(spec as any\)\._consulting_harness/)
assert.match(workspace, /setSteps\(data\.steps \|\|/)
assert.match(workspace, /step\.label/)
assert.match(workspace, /research_events/)
assert.doesNotMatch(workspace, /savedArtifacts\.length >= skillOrder\.length/)
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
node frontend/tests/workspace-dynamic-steps.test.mjs
```

Expected: fail because frontend still only uses `plan: string[]` and fixed `skillOrder`.

- [x] **Step 3: Add API types**

Modify `frontend/src/lib/api.ts` near engagement helpers:

```ts
export interface ConsultingStepInstance {
  id: string
  label: string
  phase: 'scope' | 'research' | 'analysis' | 'recommendation'
  status: 'pending' | 'running' | 'done' | 'error'
  skillName: string
  artifactTitle?: string
  artifactType?: 'html' | 'markdown' | 'json'
}

export interface ConsultingEngagement {
  plan: string[]
  steps: ConsultingStepInstance[]
  intent: string
  plan_id: string
  plan_title: string
  project_id: string
}

export async function engageConsultant(projectId: string, prompt?: string): Promise<ConsultingEngagement> {
  const res = await fetch(`${BASE}/projects/${projectId}/engage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt || '' }),
  })
  if (!res.ok) throw new Error('Engage failed')
  return res.json()
}
```

Remove the old narrower `engageConsultant(...): Promise<{ plan: string[] }>` declaration.

- [x] **Step 4: Update skill route to accept `step_id` and return step metadata**

Modify `backend/app/api/steps.py`:

```python
from fastapi import APIRouter, Depends, HTTPException, Query
```

Then change the skill endpoint signature and return payload:

```python
@router.get("/{project_id}/skills/{skill_name}")
async def run_skill(
    project_id: str,
    skill_name: str,
    step_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
```

Before returning, update matching step:

```python
    step_payload = None
    req = result.state.get("requirement_spec") or {}
    harness = req.get("_consulting_harness", {})
    if step_id and harness.get("steps"):
        for step in harness["steps"]:
            if step.get("id") == step_id:
                step["status"] = "done"
                step["artifactTitle"] = result.artifact_title
                step["artifactType"] = result.artifact_type
                step_payload = step
                break
        req["_consulting_harness"] = harness
        result.state["requirement_spec"] = req
```

Return:

```python
    return {
        "skill": skill_name,
        "step": step_payload,
        "artifact_title": result.artifact_title,
        "artifact_content": result.artifact_content,
        "artifact_type": result.artifact_type,
        "research_events": (result.state.get("requirement_spec") or {}).get("_consulting_harness", {}).get("research_events", []),
    }
```

- [x] **Step 5: Update Workspace state shape**

Modify `frontend/src/pages/WorkspacePage.tsx` imports:

```ts
import { getProject, getClarifyOptions, clarifyDecision, publishTemplate, type ConsultingStepInstance } from '../lib/api'
```

Add state near current `plan` state:

```ts
const [steps, setSteps] = useState<ConsultingStepInstance[]>([])
```

Keep `plan` for compatibility, but use `steps` when present.

- [x] **Step 6: Restore dynamic steps from saved harness**

Replace fixed restore logic inside `if (p.requirement_spec)`:

```ts
        const savedHarness = (spec as any)._consulting_harness
        const savedSteps: ConsultingStepInstance[] = Array.isArray(savedHarness?.steps) ? savedHarness.steps : []
        const skillOrder = savedSteps.length ? savedSteps.map(step => step.skillName) : ['Scoping','Discovery','CrossExam','Synthesis','Recommendation']
```

Change completion logic:

```ts
        const isComplete = savedSteps.length
          ? savedArtifacts.length >= savedSteps.length
          : savedArtifacts.length >= skillOrder.length
```

After `setPlan(skillOrder)` add:

```ts
        setSteps(savedSteps)
```

- [x] **Step 7: Consume dynamic steps when engaging and executing**

In `startEngagement`, replace direct fetch with:

```ts
      const res = await fetch(`/api/projects/${id}/engage`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({}) })
      if (!res.ok) throw new Error(`Engagement failed: ${res.status}`)
      const data = await res.json()
      setPlan(data.plan)
      setSteps(data.steps || [])
      setBusy(false)
      executeSkill(0, data.plan, data.steps || [])
```

Change `executeSkill` signature:

```ts
  async function executeSkill(idx: number, skillPlan?: string[], stepPlan?: ConsultingStepInstance[]) {
```

Inside it:

```ts
    const skills = skillPlan || plan
    const stepList = stepPlan || steps
    const step = stepList[idx]
```

Use label:

```ts
      text: `调用工具：${step?.label || SKILL_LABELS[skillName] || skillName}`,
```

Call skill endpoint with `step_id`:

```ts
      const url = step?.id
        ? `/api/projects/${id}/skills/${skillName}?step_id=${encodeURIComponent(step.id)}`
        : `/api/projects/${id}/skills/${skillName}`
      const res = await fetch(url)
```

After `const data = await res.json()`:

```ts
      if (data.step) {
        setSteps(prev => prev.map(item => item.id === data.step.id ? data.step : item))
      }
      if (Array.isArray(data.research_events) && data.research_events.length > 0) {
        setMessages(prev => [
          ...prev,
          ...data.research_events.map((event: any) => ({
            role: 'agent' as const,
            text: `访谈 ${event.completed}/${event.total}：${event.persona}\n原声：${event.voice}\n初步标签：${(event.analysis_tags || []).join('、')}`,
          })),
        ])
      }
```

- [x] **Step 8: Render step labels in header and running cards**

Replace header display:

```tsx
              {currentSkillIdx + 1}/{(steps.length || plan.length)} · {(steps[currentSkillIdx]?.label || plan[currentSkillIdx])}
```

Replace running card label:

```tsx
<span className="text-sm font-semibold text-blue-700">
  {steps.find(step => step.skillName === m.skillName)?.label || SKILL_LABELS[m.skillName||''] || m.text}
</span>
```

Replace Discovery helper text:

```tsx
{m.skillName === 'Discovery' && (
  <p className="text-xs text-blue-400 mt-1">正在访谈 8-10 位动态仿真顾客...</p>
)}
```

- [x] **Step 9: Run frontend tests and build**

Run:

```bash
node frontend/tests/workspace-dynamic-steps.test.mjs
node frontend/tests/workspace-skill-labels.test.mjs
npm run build
```

Run `npm run build` from `frontend/`.

Expected: all tests pass and Vite build completes.

- [x] **Step 10: Commit**

```bash
git add backend/app/api/steps.py frontend/src/lib/api.ts frontend/src/pages/WorkspacePage.tsx frontend/tests/workspace-dynamic-steps.test.mjs
git commit -m "feat: support dynamic consulting steps"
```

---

### Task 5: End-To-End Verification And Polish

**Files:**
- Modify only if verification exposes small defects:
  - `backend/app/agents/harness.py`
  - `backend/app/agents/customer_source.py`
  - `backend/app/agents/skills.py`
  - `backend/app/api/steps.py`
  - `frontend/src/pages/WorkspacePage.tsx`

**Interfaces:**
- Consumes: completed Tasks 1-4.
- Produces: verified app on `http://127.0.0.1:5271/` and passing focused tests.

- [x] **Step 1: Run full focused backend test set**

Run:

```bash
PYTHONPATH=backend /Users/apple/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3 -m unittest backend.tests.test_consulting_harness backend.tests.test_customer_source backend.tests.test_merchandise_scoping backend.tests.test_scoping_copy_static
```

Expected: all tests pass.

- [x] **Step 2: Run focused frontend tests**

Run:

```bash
node frontend/tests/home-input-tools.test.mjs
node frontend/tests/workspace-skill-labels.test.mjs
node frontend/tests/workspace-dynamic-steps.test.mjs
```

Expected: all tests pass.

- [x] **Step 3: Build frontend**

Run from `frontend/`:

```bash
npm run build
```

Expected: Vite build completes without TypeScript errors.

- [x] **Step 4: Start dev server on port 5271**

Run from `frontend/`:

```bash
npm run dev -- --host 127.0.0.1 --port 5271
```

Expected: dev server reports `http://127.0.0.1:5271/`.

- [x] **Step 5: Verify server responds**

Run:

```bash
curl -s -i http://127.0.0.1:5271/
```

Expected: response starts with `HTTP/1.1 200 OK`.

- [x] **Step 6: Manual smoke path**

Open `http://127.0.0.1:5271/`, submit:

```text
我想分析服装竞品款式，找到我们可以切入的机会。请帮我对比竞品定位、款式结构、面料细节、价格带、用户评价、卖点表达和差异化机会。
```

Expected:

- Engage response selects `competitor_style_analysis`.
- Workspace shows four dynamic steps.
- Second step label is `仿真竞品用户调研`.
- Discovery output includes `样本结构`, `顾客原声摘录`, `共性洞察`, `分歧点`, `对企划决策的影响`.
- Left conversation shows at least one customer research message with `访谈`, `原声`, and `初步标签`.

- [x] **Step 7: Fix only scoped defects**

If any verification fails, fix only the defect in the affected harness/customer/Workspace file. Do not refactor unrelated marketplace, project list, or sandbox code.

- [x] **Step 8: Final commit**

```bash
git status --short
git add backend/app/agents/harness.py backend/app/agents/customer_source.py backend/app/agents/skills.py backend/app/api/steps.py backend/tests/test_consulting_harness.py backend/tests/test_customer_source.py frontend/src/lib/api.ts frontend/src/pages/WorkspacePage.tsx frontend/tests/workspace-dynamic-steps.test.mjs
git commit -m "feat: implement merchandise consulting harness"
```

## Self-Review

Spec coverage:

- Six intents are covered in Task 1 through `PLAN_CATALOG` and classifier tests.
- Whitelisted dynamic plans are covered in Task 1; LLM does not create steps.
- Demo 8-10 customers and future API boundary are covered in Task 2 through `DemoCustomerSource`.
- Research process and panel artifact are covered in Task 3.
- Stable frontend step model is covered in Task 4.
- Verification and demo server are covered in Task 5.

Type consistency:

- Backend uses `skillName` to match the existing frontend and API naming.
- Frontend `ConsultingStepInstance` matches backend `ConsultingStepInstance`.
- Harness state is stored under `requirement_spec["_consulting_harness"]` as specified.

Scope:

- This plan does not implement the real 30 万顾客 API, multi-role routing, long-term memory, or DeerFlow full migration.
