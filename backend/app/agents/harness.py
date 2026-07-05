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
