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
