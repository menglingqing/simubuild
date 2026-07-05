import unittest
from unittest.mock import AsyncMock, patch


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
        self.assertTrue(all(interview.get("responses") for interview in interviews))
        self.assertTrue(all(event.get("voice") for event in research_events))
        self.assertFalse(any(
            event.get("voice", "").startswith("访谈失败")
            or "No module named" in event.get("voice", "")
            for event in research_events
        ))

    async def test_interview_customers_replaces_failed_subagent_results_with_local_fallback(self):
        from app.agents.customer_source import DemoCustomerSource

        failed_interviews = [
            {
                "persona_type": "价格敏感型",
                "persona_profile": {},
                "responses": [],
                "summary": "访谈失败: No module named 'langchain_openai'",
                "error": "No module named 'langchain_openai'",
            },
            {
                "persona_type": "品质优先型",
                "persona_profile": {},
                "responses": [{"question": "预算是多少？", "answer": "访谈失败: No module named 'langchain_openai'"}],
                "summary": "访谈失败: No module named 'langchain_openai'",
            },
        ]

        with patch(
            "app.agents.customer_source.dispatch_customer_interviews",
            new=AsyncMock(return_value=failed_interviews),
        ):
            source = DemoCustomerSource()
            interviews, research_events = await source.interview_customers(
                {
                    "intent": "price_band_decision",
                    "user_input": "这条通勤连衣裙应该放在哪个价格带",
                    "category": "通勤连衣裙",
                },
                ["你会用什么标准判断这条裙子值不值得买？"],
            )

        self.assertEqual(len(interviews), 2)
        self.assertEqual(len(research_events), 2)
        self.assertTrue(all(interview.get("responses") for interview in interviews))
        self.assertTrue(all(event["type"] == "customer_interview" for event in research_events))
        for interview, event in zip(interviews, research_events):
            answer = interview["responses"][0]["answer"]
            self.assertTrue(answer)
            self.assertIn("我", answer)
            self.assertFalse(answer.startswith("访谈失败"))
            self.assertNotIn("No module named", answer)
            self.assertFalse(event["voice"].startswith("访谈失败"))
            self.assertNotIn("No module named", event["voice"])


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
