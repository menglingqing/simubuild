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
