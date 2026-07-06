import unittest
import sys
import types
from pathlib import Path
from unittest.mock import AsyncMock, patch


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

    async def test_plan_engagement_uses_catalog_for_evaluation_prompts(self):
        from app.agents.skills import plan_engagement, plan_engagement_detail

        prompt = "我想评估一款针织新品值不值得做"

        engagement = await plan_engagement_detail(prompt)
        legacy = await plan_engagement(prompt)

        self.assertEqual(len(engagement["steps"]), 4)
        self.assertEqual(legacy, [step["skillName"] for step in engagement["steps"]])

    async def test_scoping_preserves_harness_steps_for_step_completion(self):
        from app.agents.harness import get_plan_for_intent
        from app.agents.skills import ScopingSkill

        steps = get_plan_for_intent("price_band_decision")["steps"]
        state = {
            "project_id": "demo",
            "user_input": "这条连衣裙应该放在哪个价格带",
            "requirement_spec": {
                "core_problem": "判断价格带",
                "_consulting_harness": {
                    "intent": "price_band_decision",
                    "plan_id": "merch_price_band_v1",
                    "plan_title": "价格带判断",
                    "steps": steps,
                    "research_events": [{"type": "existing"}],
                    "customer_sample": [{"persona": "existing"}],
                },
            },
            "log_messages": [],
            "status": "created",
        }
        analyst_state = {
            **state,
            "requirement_spec": {
                "product_type": "商品企划咨询",
                "target_user": "通勤女性",
                "core_problem": "判断价格带",
                "research_questions": ["价格是否合理？"],
            },
        }

        analyst_stub = types.ModuleType("app.agents.analyst")
        analyst_stub.run_analyst = AsyncMock(return_value=analyst_state)

        with patch.dict(sys.modules, {"app.agents.analyst": analyst_stub}):
            result = await ScopingSkill().run(state)

        harness = result.state["requirement_spec"]["_consulting_harness"]
        self.assertEqual(harness["steps"], steps)
        self.assertEqual(harness["research_events"], [{"type": "existing"}])
        self.assertEqual(harness["customer_sample"], [{"persona": "existing"}])

        scope_step_id = steps[0]["id"]
        step_payload = None
        for step in harness["steps"]:
            if step["id"] == scope_step_id:
                step["status"] = "done"
                step_payload = step
                break

        self.assertIsNotNone(step_payload)
        self.assertEqual(step_payload["status"], "done")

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

    async def test_run_skill_routes_persona_call_through_demo_customer_source(self):
        def route_decorator(*args, **kwargs):
            def decorate(fn):
                return fn
            return decorate

        class RouterStub:
            get = staticmethod(route_decorator)
            post = staticmethod(route_decorator)

        class BaseModelStub:
            pass

        database_stub = types.ModuleType("app.db.database")
        database_stub.get_db = object()
        database_stub.async_session = lambda: None

        project_service_stub = types.ModuleType("app.services.project_service")
        project_service_stub.add_conversation = AsyncMock()

        sandbox_manager_stub = types.ModuleType("app.sandbox.manager")
        sandbox_manager_stub.sandbox_manager = types.SimpleNamespace(
            _projects_root=Path("/tmp/simubuild-test-projects")
        )

        dependency_stubs = {
            "fastapi": types.SimpleNamespace(
                APIRouter=lambda *args, **kwargs: RouterStub(),
                Depends=lambda dependency=None: dependency,
                HTTPException=Exception,
            ),
            "pydantic": types.SimpleNamespace(
                BaseModel=BaseModelStub,
                Field=lambda default=None, **kwargs: default,
            ),
            "sse_starlette": types.ModuleType("sse_starlette"),
            "sse_starlette.sse": types.SimpleNamespace(EventSourceResponse=lambda generator: generator),
            "sqlalchemy.ext.asyncio": types.SimpleNamespace(AsyncSession=object),
            "app.db.database": database_stub,
            "app.services.project_service": project_service_stub,
            "app.sandbox.manager": sandbox_manager_stub,
        }
        sys.modules.pop("app.api.steps", None)
        with patch.dict(sys.modules, dependency_stubs):
            from app.api import steps

        requirement_spec = {
            "_consulting_harness": {
                "steps": [
                    {"id": "scope_price", "skillName": "Scoping"},
                    {"id": "research_price", "skillName": "Discovery"},
                ],
            },
        }
        self.assertEqual(
            steps._get_harness_step_for_skill(requirement_spec, "research_price", "Discovery")["id"],
            "research_price",
        )
        with self.assertRaises(ValueError):
            steps._get_harness_step_for_skill(requirement_spec, "research_price", "Scoping")
        marked = steps._mark_harness_step(
            requirement_spec,
            "research_price",
            "done",
            {"title": "价格感知调研", "type": "html"},
        )
        self.assertEqual(marked["status"], "done")
        self.assertEqual(marked["artifactTitle"], "价格感知调研")
        self.assertEqual(marked["artifactType"], "html")
        errored = steps._mark_harness_step(requirement_spec, "research_price", "error")
        self.assertEqual(errored["status"], "error")

        failed_interviews = [
            {
                "persona_type": "价格敏感型",
                "persona_profile": {},
                "responses": [],
                "summary": "访谈失败: No module named 'langchain_openai'",
                "error": "No module named 'langchain_openai'",
            }
        ]
        state = {
            "project_id": "demo",
            "user_input": "这条通勤连衣裙应该放在哪个价格带",
            "requirement_spec": {
                "category": "通勤连衣裙",
                "target_customer_scene": {"target_customer": "通勤女性"},
                "research_questions": ["你会用什么标准判断这条裙子值不值得买？"],
                "_consulting_harness": {"intent": "price_band_decision"},
            },
            "log_messages": [],
            "status": "created",
        }

        class AsyncSessionStub:
            async def __aenter__(self):
                return object()

            async def __aexit__(self, exc_type, exc, tb):
                return False

        with patch.object(steps, "_load_state", new=AsyncMock(return_value=state)), \
            patch.object(steps, "_save_state", new=AsyncMock()), \
            patch.object(steps, "async_session", return_value=AsyncSessionStub()), \
            patch.object(steps.project_service, "add_conversation", new=AsyncMock()), \
            patch("app.agents.subagent.dispatch_customer_interviews", new=AsyncMock(return_value=failed_interviews)), \
            patch("app.agents.customer_source.dispatch_customer_interviews", new=AsyncMock(return_value=failed_interviews)):
            await steps.run_skill("demo", "Discovery", db=object())

        interviews = state["requirement_spec"]["customer_insights"]["interviews"]
        self.assertGreaterEqual(len(interviews), 8)
        answer = interviews[0]["responses"][0]["answer"]
        self.assertIn("通勤连衣裙", answer)
        self.assertIn("通勤女性", answer)
        self.assertNotIn("访谈失败", answer)
        self.assertNotIn("No module named", answer)
