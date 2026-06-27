import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。根据页面结构蓝图，生成完整的 React + TypeScript + Tailwind CSS 代码。

生成的代码规范：
1. 使用 React 18 函数式组件 + TypeScript
2. 样式使用 Tailwind CSS 类名
3. 使用 mock 数据，定义在组件的 mockData 对象中
4. 组件必须可以独立渲染，不依赖外部 API
5. 代码风格：专业、克制、数据看板风格

输出格式 —— 返回一个 JSON，key 是文件路径，value 是完整代码：

{
  "App.tsx": "import React from 'react'...",
  "components/ProductCard.tsx": "import React from 'react'...",
  "data/mockData.ts": "export const products = [...]",
  "index.css": "@tailwind base;..."
}

关键要求：
- App.tsx 必须导入所有子组件并组装成完整页面
- 每个 section 至少生成一个对应的组件文件
- 组件之间通过 props 传递数据
- mock 数据要丰富、真实（至少 5 条记录），如果 requirement_spec 中有 customer_insights，必须把顾客原声、感知基因、购买驱动力整合到 mockData 和对应组件中
- 如果 requirement_spec 中有 data_source 且 use_real_data 为 true，必须使用 fetch('/data.csv') 加载真实 CSV 数据（手动解析 CSV 或用简单的 split 逻辑），根据 data_source.columns 和 data_entities 选择展示字段；不要生成 mockData.ts，直接在组件中 fetch；同时保留 customer_insights 以丰富展示
- 布局使用 Tailwind grid/flex，与蓝图中的 layout 匹配
- 白色背景（bg-white），干净明亮，卡片用浅灰（bg-zinc-50）配浅边框（border-zinc-200），文字深色（text-zinc-800/900）
- 只返回 JSON，不要额外解释
- 不要包裹在 markdown 代码块中
"""


async def run_coder(state: BuilderState) -> BuilderState:
    state["current_node"] = "generate"
    state["status"] = "coding"
    state["log_messages"] = state.get("log_messages", []) + ["Coder: 开始生成代码..."]

    if state.get("error"):
        return state

    try:
        blueprint = json.dumps(state["page_blueprint"], ensure_ascii=False)
        user_req = state["user_input"]
        req_spec = state.get("requirement_spec") or {}

        # Include data source info if available
        ds_info = ""
        if req_spec.get("use_real_data") and req_spec.get("data_source"):
            ds = req_spec["data_source"]
            ds_info = f"""
真实数据源:
- 文件名: {ds.get('filename', 'data.csv')}
- 列名: {', '.join(ds.get('columns', []))}
- 行数: {ds.get('row_count', 0)}
- 重要: 不要生成 mockData，在 App.tsx 中用 fetch('/data.csv') 加载真实 CSV 数据。手动解析 CSV（用 split），取前 50 行展示。
- 根据 data_source 的 columns 选择最相关的字段展示在对应组件中。
"""

        prompt = f"""需求规格:
{json.dumps(req_spec, ensure_ascii=False)}

页面蓝图:
{blueprint}

用户原始需求:
{user_req}
{ds_info}
请生成完整代码。"""
        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=prompt, temperature=0.4)

        # Extract JSON from response
        from app.agents.llm import parse_json_response
        files = parse_json_response(raw)

        state["generated_files"] = files
        state["log_messages"] = state.get("log_messages", []) + [
            f"Coder: 生成了 {len(files)} 个文件: {', '.join(list(files.keys())[:5])}..."
        ]
    except Exception as e:
        state["error"] = f"代码生成失败: {e}"
        state["status"] = "error"

    return state
