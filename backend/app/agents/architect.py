import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response, LLMFormatError

SYSTEM_PROMPT = """你是一个资深的前端架构师。根据产品需求规格，设计页面的布局结构和组件方案。

返回 JSON 格式：

{
  "layout": "布局类型（single-column | two-column | three-column | dashboard-grid）",
  "title": "页面标题",
  "sections": [
    {
      "id": "section_1",
      "name": "区块中文名",
      "position": "top | left | center | right | bottom",
      "width_percent": 百分比数字,
      "component_type": "组件类型（table | card-grid | chart-area | list | metric-cards | text-panel | filter-bar）",
      "data_binding": "绑定的数据实体",
      "description": "这个区块展示什么内容，一句话"
    }
  ],
  "data_contracts": {
    "实体名": ["字段1:类型", "字段2:类型"]
  }
}

设计原则：
1. 决策类页面：关键指标放顶部，详情放下面
2. 数据对比类：用左右分栏
3. 监控类：网格布局，指标卡片优先
4. 每个 section 必须有明确的 component_type
5. 宽度分配必须合理（加起来 = 100%）
6. 只返回 JSON，不要额外解释
"""


async def run_architect(state: BuilderState) -> BuilderState:
    state["current_node"] = "architect"
    state["status"] = "architecting"
    state["log_messages"] = state.get("log_messages", []) + ["Architect: 开始规划页面结构..."]

    if state.get("error"):
        return state

    try:
        req_spec = json.dumps(state["requirement_spec"], ensure_ascii=False)
        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=f"需求规格:\n{req_spec}\n\n请设计页面布局。",
        )
        blueprint = parse_json_response(raw)
        state["page_blueprint"] = blueprint
        state["log_messages"] = state.get("log_messages", []) + [
            f"Architect: 采用「{blueprint.get('layout', '未知')}」布局，{len(blueprint.get('sections', []))} 个区块"
        ]
    except LLMFormatError as e:
        state["error"] = f"页面架构失败 - JSON 解析错误: {e}"
        state["status"] = "error"
    except Exception as e:
        state["error"] = f"页面架构失败: {e}"
        state["status"] = "error"

    return state
