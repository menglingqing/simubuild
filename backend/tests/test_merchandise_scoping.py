import unittest
import sys
import types

from app.core.state import make_initial_state


class MerchandiseScopingTests(unittest.IsolatedAsyncioTestCase):
    def test_current_user_profile_defaults_to_merchandise_planner(self):
        from app.core.user_context import get_current_user_profile

        profile = get_current_user_profile()

        self.assertEqual(profile["role"], "merchandise_planner")
        self.assertEqual(profile["role_label"], "商品企划")

    async def test_skill_plan_uses_current_user_role_first(self):
        from app.agents.skills import plan_engagement

        plan = await plan_engagement("评估春夏通勤防晒衬衫新品")

        self.assertEqual(plan, ["Scoping", "Discovery", "Synthesis", "Recommendation"])

    async def test_scoping_outputs_merchandise_planning_brief(self):
        async def fake_run_analyst(state, on_subagent_progress=None):
            state["requirement_spec"] = {
                "core_problem": "判断春夏通勤防晒衬衫是否值得优先开发",
                "target_user": "25-35 岁职场女性",
                "sections": ["目标客群画像模块", "穿着场景与需求分析模块"],
                "style": "数据看板",
                "research_questions": [
                    "通勤防晒场景是否真实高频？",
                    "顾客愿意为凉感面料支付多少溢价？",
                ],
                "data_entities": ["商品", "竞品", "顾客评价"],
            }
            return state

        fake_analyst = types.ModuleType("app.agents.analyst")
        fake_analyst.run_analyst = fake_run_analyst
        original_analyst = sys.modules.get("app.agents.analyst")
        sys.modules["app.agents.analyst"] = fake_analyst
        try:
            from app.agents.skills import ScopingSkill

            state = make_initial_state("proj_test", "评估春夏通勤防晒衬衫新品", "/tmp/proj_test")
            result = await ScopingSkill().run(state)
        finally:
            if original_analyst is None:
                sys.modules.pop("app.agents.analyst", None)
            else:
                sys.modules["app.agents.analyst"] = original_analyst

        content = result.artifact_content
        spec = result.state["requirement_spec"]

        self.assertEqual(result.artifact_title, "咨询任务确认")
        self.assertEqual(spec["user_role"], "merchandise_planner")
        self.assertEqual(spec["user_role_label"], "商品企划")
        self.assertIn("merchandise_scope", spec)
        self.assertIn("planning_decision", spec)
        self.assertIn("validation_questions", spec)
        self.assertIn("咨询任务确认", content)
        self.assertIn("这次要解决什么", content)
        self.assertIn("商品范围", content)
        self.assertIn("目标客群与穿着场景", content)
        self.assertIn("价格带", content)
        self.assertIn("需要验证的问题", content)
        self.assertIn("下一步怎么做", content)
        self.assertNotIn("商品企划任务界定单", content)
        self.assertNotIn("任务界定单", content)
        self.assertNotIn("页面模块", content)
        self.assertNotIn("视觉风格", content)


if __name__ == "__main__":
    unittest.main()
