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

    async def test_plan_engagement_uses_catalog_for_evaluation_prompts(self):
        from app.agents.skills import plan_engagement, plan_engagement_detail

        prompt = "我想评估一款针织新品值不值得做"

        engagement = await plan_engagement_detail(prompt)
        legacy = await plan_engagement(prompt)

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
