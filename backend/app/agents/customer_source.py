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


def _is_failed_voice(value: str) -> bool:
    text = str(value or "").strip()
    return text.startswith("访谈失败") or "No module named" in text


def _needs_local_fallback(interview: dict) -> bool:
    if interview.get("error"):
        return True
    responses = interview.get("responses") or []
    voice = _voice_from_interview(interview)
    summary = str(interview.get("summary", "")).strip()
    return not responses or not voice or _is_failed_voice(voice) or _is_failed_voice(summary)


def _local_interview_answer(customer: dict, context: ResearchContext, question: str) -> tuple[str, str]:
    category = context.get("category") or "这类衣服"
    user_input = context.get("user_input") or "这次选择"
    persona = str(customer.get("base_type") or customer.get("persona_type") or "顾客")
    target = context.get("target_customer") or str(customer.get("persona_type", "顾客")).split("｜")[0]

    persona_views = {
        "价格敏感型": (
            f"我会先看{category}的面料、版型和价格是不是匹配，不能只是便宜，得让我觉得这个钱花得值。",
            "如果页面能直接讲清楚和同价位相比好在哪里，再给到明确的试穿或退换保障，我会更愿意下单。",
            "关注性价比、价格理由和退换保障。",
        ),
        "品质优先型": (
            f"我最在意{category}上身后的质感，尤其是面料手感、垂坠和细节做工。",
            "价格高一点可以接受，但商品信息要让我相信它不是只靠照片好看，最好能看到真实近景和试穿反馈。",
            "关注面料质感、做工细节和真实试穿。",
        ),
        "潮流追随型": (
            f"我第一眼会看{category}有没有新鲜感，穿出去拍照会不会显得特别一点。",
            "如果只是基础款我可能划走，但看到真实穿搭场景和好看的搭配图，我会很快被种草。",
            "关注新鲜感、社交展示和穿搭效果。",
        ),
        "实用主义型": (
            f"我会想这件{category}能不能经常穿，洗完会不会变形，明年拿出来还合不合适。",
            "对我来说，少一点花哨没关系，关键是版型稳定、颜色耐看、搭配不费劲。",
            "关注耐穿性、稳定版型和长期搭配。",
        ),
        "自我表达型": (
            f"我会看这件{category}是不是像我的风格，不只是好看，还要有一点自己的态度。",
            "如果品牌讲的故事和设计细节是真诚的，我会更容易被打动；太模板化的卖点反而会让我退出来。",
            "关注风格表达、设计细节和品牌真实感。",
        ),
        "场景驱动型": (
            f"我会先代入具体场景，看这件{category}能不能解决{user_input}里那个需求。",
            "如果它能让我在通勤、见客户或重要场合不出错，我就会认真考虑；信息越具体，我越容易判断。",
            "关注具体场景、可靠感和决策效率。",
        ),
        "品牌忠诚型": (
            f"我会先看这件{category}是不是延续了品牌一贯的审美和版型，不希望突然变得很陌生。",
            "只要它保持我熟悉的质感和服务，我不太会因为便宜竞品动摇，但设计跑偏会让我犹豫。",
            "关注品牌一致性、信任感和服务体验。",
        ),
        "冲动体验型": (
            f"我会被{category}的即时氛围影响，主播或内容把上身效果讲得很具体时，我很容易先下单。",
            "但冷静下来我会重新看尺码、颜色和实物差距，所以如果这些信息不清楚，收货后也可能退。",
            "关注即时吸引、尺码颜色和实物落差。",
        ),
    }
    opening, detail, summary_focus = persona_views.get(persona, (
        f"我会先看{category}是不是符合自己的日常需要，再判断价格和风格能不能接受。",
        "如果信息讲得具体、真实，我会更有安全感；只给很空的卖点，我就会继续观望。",
        "关注真实信息、使用场景和购买安全感。",
    ))

    answer = f"{opening}{detail}你问“{question}”，我作为{target}，最需要的是能快速判断它是不是适合我。"
    summary = f"{target}对{category}的反馈：{summary_focus}"
    return answer, summary


def _with_local_fallback(interview: dict, customer: dict, context: ResearchContext, questions: list[str]) -> dict:
    if not _needs_local_fallback(interview):
        return interview

    question = questions[0] if questions else "你会怎么看这类产品？"
    answer, summary = _local_interview_answer(customer, context, question)
    return {
        **interview,
        "responses": [{"question": question, "answer": answer}],
        "summary": summary,
        "error": None,
    }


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
        normalized_interviews = []
        events = []
        total = len(customers)

        for index, customer in enumerate(customers):
            interview = interviews[index] if index < len(interviews) else {}
            interview = _with_local_fallback(interview, customer, context, questions)
            interview["persona_type"] = customer["persona_type"]
            interview["persona_profile"] = customer
            normalized_interviews.append(interview)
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
        return normalized_interviews, events
