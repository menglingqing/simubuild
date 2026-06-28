import json
from typing import Callable, Awaitable, Optional

from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response, LLMFormatError

SYSTEM_PROMPT = """你是一个资深的产品经理。你的任务是把用户的自然语言需求，转换成结构化的产品需求规格。

分析用户输入，提取以下信息并以 JSON 格式返回：

{
  "product_type": "页面类型（如：仿真顾客决策看板、库存分析报表、销售趋势页）",
  "target_user": "目标用户角色",
  "core_problem": "这个页面要解决的核心问题，一句话",
  "sections": ["页面应该包含的模块列表"],
  "style": "视觉风格偏好（如：数据看板、极简白、金融交易风）",
  "data_entities": ["需要的数据类型（如：商品、订单、顾客评价）"],
  "key_interactions": ["用户在这个页面上的关键操作"],
  "research_questions": ["如果要做消费者调研，你会问哪3-5个问题？每个问题一行"],
  "simu_plan": {"id": "订阅计划ID", "name": "订阅计划名", "concurrency": 并发数},
  "persona_pools": [{"id": "顾客池ID", "name": "顾客池名称"}],
  "sample_size": 本次计划调用的PLM样本数,
  "interview_depth": "快速问答 | 标准深访 | 多轮追问"
}

规则：
1. 如果用户没有明确指定某项，根据上下文合理推断
2. sections 至少包含 3 个模块
3. style 必须从常见风格中选一个最合适的
4. research_questions 生成3-5个具体的调研问题，用于仿真顾客访谈
5. 如果用户输入包含 [Simu Research Configuration]，必须原样提取 simu_plan、persona_pools、sample_size、interview_depth
6. 只返回 JSON，不要额外解释
"""


async def run_analyst(
    state: BuilderState,
    on_subagent_progress: Optional[Callable[[str, int, int], Awaitable[None]]] = None,
) -> BuilderState:
    """Phase 1: Requirements analysis.
    Phase 2: Dispatch parallel simulated customer interviews.
    Phase 3: Merge interview results into requirement_spec.
    """
    state["current_node"] = "understand"
    state["status"] = "analyzing"
    state["log_messages"] = state.get("log_messages", []) + [
        "需求分析专家: 开始分析需求..."
    ]

    try:
        # ── Phase 1: Initial analysis ──
        user_input = state["user_input"]
        if state.get("modification_request"):
            user_input = f"原始需求:\n{state['user_input']}\n\n用户补充修改:\n{state['modification_request']}"

        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_input,
        )
        spec = parse_json_response(raw)
        state["requirement_spec"] = spec
        state["log_messages"] = state.get("log_messages", []) + [
            f"需求分析专家: 识别为「{spec.get('product_type', '未知')}」页面"
        ]

        # ── Phase 2: Customer research ──
        research_questions = spec.get("research_questions", [])
        if research_questions:
            state["log_messages"] = state.get("log_messages", []) + [
                f"需求分析专家: 派出 {min(5, len(research_questions))} 个仿真顾客进行调研..."
            ]

            # Record what the analyst wants to learn
            state["messages"] = state.get("messages", []) + [{
                "role": "agent",
                "content": f"🔍 需求分析专家正在通过 {min(5, len(research_questions))} 个仿真顾客进行消费者调研:\n" +
                           "\n".join(f"  · {q}" for q in research_questions)
            }]

            from app.agents.subagent import dispatch_customer_interviews

            plan = spec.get("simu_plan") or {}
            sample_size = spec.get("sample_size") or plan.get("concurrency") or 5
            concurrency = plan.get("concurrency") or sample_size
            max_parallel = max(1, min(int(sample_size), int(concurrency), 16))

            interview_results = await dispatch_customer_interviews(
                questions=research_questions,
                max_parallel=max_parallel,
                on_progress=on_subagent_progress,
            )

            # ── Phase 3: Merge ──
            spec["customer_insights"] = {
                "research_questions": research_questions,
                "interviews": [
                    {
                        "persona_type": r["persona_type"],
                        "persona": r.get("persona_profile", {}),
                        "responses": r.get("responses", []),
                        "summary": r.get("summary", ""),
                    }
                    for r in interview_results
                ],
            }
            state["requirement_spec"] = spec

            voice_count = sum(
                len(r.get("responses", [])) for r in interview_results
            )
            state["log_messages"] = state.get("log_messages", []) + [
                f"需求分析专家: 调研完成 — {len(interview_results)} 位顾客，{voice_count} 条原声"
            ]

        state["messages"] = state.get("messages", []) + [{
            "role": "agent",
            "content": f"需求分析完成: {spec.get('product_type', '')}"
        }]
        state["log_messages"] = state.get("log_messages", []) + [
            f"需求分析专家: 完成「{spec.get('product_type', '未知')}」需求规格"
        ]

    except LLMFormatError as e:
        state["error"] = f"需求分析失败 - JSON 解析错误: {e}"
        state["status"] = "error"
    except Exception as e:
        state["error"] = f"需求分析失败: {e}"
        state["status"] = "error"

    return state
