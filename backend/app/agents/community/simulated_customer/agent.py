"""
仿真顾客专家 — Simulated Customer Voice Agent.

This community Agent enriches the BuilderState with realistic customer
perspectives: voice-of-customer quotes, perception genes, purchase
motivations, and decision evidence.

Place this Agent between 架构设计专家 (architect) and 工程化编程专家 (coder)
in the pipeline to inject customer data into the generated page's mockData.

Usage:
  Pipeline: ["builtin_analyst", "builtin_architect",
             "community_simulated_customer", "builtin_coder", "builtin_editor"]
"""

from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response
from app.agents.schema import AgentSchema, AgentRole

SCHEMA = AgentSchema(
    id="community_simulated_customer",
    name="仿真顾客专家",
    role=AgentRole.REVIEWER,
    version="1.0.0",
    input_fields=["requirement_spec", "page_blueprint"],
    output_fields=["requirement_spec", "messages", "log_messages"],
    description="生成仿真顾客原声、感知基因和购买动机，为页面注入消费者视角",
    author="SimuBuild Community",
    tags=["服装", "顾客", "仿真", "企划"],
    icon="👥",
)

SYSTEM_PROMPT = """你是一个仿真顾客研究专家。你的任务是为页面生成真实的消费者视角数据。

根据需求规格和页面蓝图，生成以下内容并以 JSON 格式添加到 requirement_spec 的 customer_insights 字段中：

{
  "customer_insights": {
    "target_persona": {
      "name": "典型顾客名字",
      "age": "年龄段",
      "occupation": "职业",
      "shopping_context": "购物场景（如：通勤路上刷小红书）"
    },
    "voice_samples": [
      "顾客原声1：用顾客的语气说出对商品的真实感受",
      "顾客原声2：...",
      "顾客原声3：..."
    ],
    "perception_genes": [
      {"gene": "感知基因名", "description": "顾客感受到的价值", "evidence": "顾客为什么会这么觉得"}
    ],
    "purchase_drivers": ["购买驱动力1", "购买驱动力2"],
    "decision_anxieties": ["决策焦虑1", "决策焦虑2"],
    "recommendation": "基于顾客视角的企划建议，一句话"
  }
}

规则：
1. 如果是服装行业，顾客原声要具体到款式、颜色、场合、搭配
2. perception_genes 至少 3 条
3. 语言要像真实顾客在说话，不要像数据分析报告
4. 只返回 JSON，不要额外解释
5. 将 customer_insights 合并到原有的 requirement_spec 中
"""


async def run(state: BuilderState) -> BuilderState:
    """Enrich requirement_spec with simulated customer voice data."""
    import json

    state["current_node"] = "simulated_customer"
    state["log_messages"] = state.get("log_messages", []) + [
        "仿真顾客专家: 开始生成顾客视角数据..."
    ]

    if state.get("error"):
        return state

    try:
        req_spec = state.get("requirement_spec", {})
        blueprint = state.get("page_blueprint", {})

        prompt = f"""需求规格: {json.dumps(req_spec, ensure_ascii=False)}
页面蓝图: {json.dumps(blueprint, ensure_ascii=False)}

请为该页面生成仿真顾客视角数据。"""

        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=prompt,
            temperature=0.7,  # Higher temperature for creative customer voices
        )
        result = parse_json_response(raw)

        # Merge customer insights into requirement_spec
        insights = result.get("customer_insights", {})
        if insights:
            req_spec["customer_insights"] = insights
            state["requirement_spec"] = req_spec
            voice_count = len(insights.get("voice_samples", []))
            gene_count = len(insights.get("perception_genes", []))
            state["log_messages"] = state.get("log_messages", []) + [
                f"仿真顾客专家: 生成了 {voice_count} 条顾客原声、{gene_count} 个感知基因"
            ]
            state["messages"] = state.get("messages", []) + [{
                "role": "agent",
                "content": f"👥 仿真顾客分析完成：{voice_count} 条顾客原声、{gene_count} 个感知基因已注入页面数据"
            }]

    except Exception as e:
        state["log_messages"] = state.get("log_messages", []) + [
            f"仿真顾客专家: 生成失败 - {e}"
        ]
        # Non-fatal: continue without customer insights

    return state
