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
  "key_interactions": ["用户在这个页面上的关键操作"]
}

规则：
1. 如果用户没有明确指定某项，根据上下文合理推断
2. sections 至少包含 3 个模块
3. style 必须从常见风格中选一个最合适的
4. 只返回 JSON，不要额外解释
"""


async def run_analyst(state: BuilderState) -> BuilderState:
    state["current_node"] = "understand"
    state["status"] = "analyzing"
    state["log_messages"] = state.get("log_messages", []) + ["Analyst: 开始分析需求..."]

    try:
        user_input = state["user_input"]
        if state.get("modification_request"):
            user_input = f"原始需求:\n{state['user_input']}\n\n用户补充修改:\n{state['modification_request']}"

        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_input,
        )
        spec = parse_json_response(raw)
        state["requirement_spec"] = spec
        state["messages"] = state.get("messages", []) + [
            {"role": "agent", "content": f"需求分析完成: {spec.get('product_type', '')}"}
        ]
        state["log_messages"] = state.get("log_messages", []) + [
            f"Analyst: 识别为「{spec.get('product_type', '未知')}」页面"
        ]
    except LLMFormatError as e:
        state["error"] = f"需求分析失败 - JSON 解析错误: {e}"
        state["status"] = "error"
    except Exception as e:
        state["error"] = f"需求分析失败: {e}"
        state["status"] = "error"

    return state
