"""
Lightweight Simulated Customer Subagent — parallel micro-agents that
simulate real customer personas answering research questions.

These are NOT registered in the main Agent Registry. They are ephemeral
worker agents spawned on-demand during the research phase.
"""

import asyncio
import json
from typing import Callable, Awaitable

from app.agents.llm import invoke_structured, parse_json_response

# ── Persona templates ─────────────────────────────────────

PERSONA_TEMPLATES = [
    {"type": "价格敏感型", "age": "28岁", "occupation": "通勤白领",
     "shopping_context": "地铁上刷小红书，看到好看的会收藏，比价后再下单",
     "priority": "性价比第一，好看第二"},
    {"type": "品质优先型", "age": "35岁", "occupation": "市场总监",
     "shopping_context": "周末逛商场为主，线上买过的不满意会退",
     "priority": "面料质感 > 版型 > 价格"},
    {"type": "潮流追随型", "age": "22岁", "occupation": "在校学生",
     "shopping_context": "抖音、小红书种草，看到喜欢的立刻下单，退货率偏高",
     "priority": "款式是不是最新、是不是大家都在穿"},
    {"type": "实用主义型", "age": "40岁", "occupation": "财务主管",
     "shopping_context": "需要的时候才会看，不冲动消费，一件穿很久",
     "priority": "经典款、好搭配、耐穿"},
    {"type": "自我表达型", "age": "30岁", "occupation": "自由职业者",
     "shopping_context": "常在 Instagram 和小红书看穿搭博主，买衣服表达个性",
     "priority": "设计感 > 品牌态度 > 实穿性"},
    {"type": "场景驱动型", "age": "32岁", "occupation": "产品经理",
     "shopping_context": "只在特定场景需要时才买——面试、年会、见客户，目的性很强",
     "priority": "场合适配度 > 上身效果 > 价格"},
    {"type": "品牌忠诚型", "age": "38岁", "occupation": "企业高管",
     "shopping_context": "固定买两三个品牌，不怎么尝试新品牌，相信熟悉的品质",
     "priority": "品牌信任度 > 面料舒适 > 设计创新"},
    {"type": "冲动体验型", "age": "25岁", "occupation": "直播运营",
     "shopping_context": "直播间氛围好的时候会冲动下单，但冷静下来退货率约 40%",
     "priority": "即时吸引力 > 主播推荐 > 实际需要"},
]

SUBAGENT_SYSTEM_PROMPT = """你正在模拟一个真实的消费者接受市场调研访谈。

你的画像：
- 类型：{persona_type}
- 年龄：{age}
- 职业：{occupation}
- 购物习惯：{shopping_context}
- 购买优先级：{priority}

规则：
1. 用第一人称回答，像真实顾客在说话，不要像写报告
2. 提到具体的场景、感受、细节，越具体越好
3. 可以说出犹豫、纠结、对比的过程——真实的购买决策不是线性的
4. 每条回答控制在 2-3 句话
5. 可以用口语化的表达

访谈问题：
{questions}

请以 JSON 格式返回你的回答：
{{
  "persona_type": "你的顾客类型",
  "responses": [
    {{"question": "问题原文", "answer": "你的回答（第一人称，2-3句话）"}}
  ],
  "summary": "一句话总结你对这类产品的整体态度和购买意愿"
}}"""


async def _run_one_subagent(
    persona: dict,
    questions: list[str],
    temperature: float = 0.8,
) -> dict:
    """Run a single simulated customer subagent."""
    prompt = SUBAGENT_SYSTEM_PROMPT.format(
        persona_type=persona["type"],
        age=persona["age"],
        occupation=persona["occupation"],
        shopping_context=persona["shopping_context"],
        priority=persona["priority"],
        questions="\n".join(f"{i+1}. {q}" for i, q in enumerate(questions)),
    )

    raw = await invoke_structured(
        system_prompt="你是一个真实的消费者。请用第一人称回答调研问题。",
        user_prompt=prompt,
        temperature=temperature,
    )

    try:
        result = parse_json_response(raw)
        result["persona_profile"] = persona
        return result
    except Exception:
        return {
            "persona_type": persona["type"],
            "persona_profile": persona,
            "responses": [{"question": q, "answer": raw[:300]} for q in questions],
            "summary": raw[:200],
        }


async def dispatch_customer_interviews(
    questions: list[str],
    max_parallel: int = 8,
    on_progress: Callable[[str, int, int], Awaitable[None]] | None = None,
) -> list[dict]:
    """Dispatch research questions to parallel simulated customer subagents.

    Args:
        questions: The research questions to ask each persona.
        max_parallel: Max concurrent subagents (default 5).
        on_progress: Async callback(persona_name, completed, total) for streaming.

    Returns:
        List of interview results, one per persona.
    """
    personas = PERSONA_TEMPLATES[:max_parallel]
    total = len(personas)
    results = []

    async def run_with_progress(idx: int, persona: dict):
        result = await _run_one_subagent(persona, questions)
        if on_progress:
            await on_progress(persona["type"], idx + 1, total)
        return result

    # Run all subagents in parallel
    tasks = [run_with_progress(i, p) for i, p in enumerate(personas)]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    # Filter out exceptions
    clean_results = []
    for i, r in enumerate(results):
        if isinstance(r, Exception):
            clean_results.append({
                "persona_type": personas[i]["type"],
                "persona_profile": personas[i],
                "responses": [],
                "summary": f"访谈失败: {str(r)}",
                "error": str(r),
            })
        else:
            clean_results.append(r)

    return clean_results
