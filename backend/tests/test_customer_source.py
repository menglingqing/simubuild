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
