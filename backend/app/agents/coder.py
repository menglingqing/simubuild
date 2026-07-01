import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。根据提供的模板结构，生成一份专业的交互式 HTML 报告。

核心原则：
1. 使用 Chart.js CDN (https://cdn.jsdelivr.net/npm/chart.js@4) 绘制所有图表——不要手写 Canvas
2. 生成自包含的 HTML 文件（内联 CSS + JS），可直接在浏览器打开
3. 当用户提供了模板时，严格按模板的 section 和 fields 结构生成内容
4. 当未提供模板时，使用默认的决策看板结构

## 默认结构（无模板时使用）
1. 决策摘要 — Hero 区，3 列指标卡（决策问题/建议/置信度/机会/风险）
2. 仿真顾客证据 — 指标卡横排（购买意愿%/试穿意愿%/价格接受）+ 顾客原声引用
3. 关键洞察 — 购买动机/推翻假设/人群差异
4. 风险与反证 — 风险列表带严重程度
5. 执行建议 — 标签切换(商品/设计/定价/内容/渠道)
6. 证据边界 — 灰色信息区

## 模板模式（有模板时）
- 严格按模板 section 顺序生成，每个 section 一个组件
- 模板标记 [图表:xxx] 的 section → 用 Chart.js 绘制对应图表类型
- 模板标记 [图表:table] → 生成可排序/搜索的 HTML table
- 左侧固定导航目录(240px)，点击滚动到对应 section
- 数据来自 customer_insights 和 requirement_spec

## 交互要求
- 图表区: 用 Chart.js (bar/line/pie/radar/scatter)，配置 responsive:true
- 表格: 点击表头排序，顶部搜索框实时过滤
- 指标卡: hover 显示 tooltip 详细数据
- 导航: position:sticky 左侧目录，active 状态高亮
- 所有卡片/行 hover 有微交互（阴影/颜色变化）
- 移动端: 导航隐藏，卡片竖排

## 视觉规范
- 白色背景，浅灰卡片(bg:#f9fafb)，边框(#e5e7eb)
- 标题深色(#111827)，正文中灰(#4b5563)，辅助浅灰(#9ca3af)
- 绿=正面(#059669)，蓝=信息(#2563eb)，红=风险(#dc2626)
- 字体: system-ui, -apple-system, sans-serif
- max-width: 1120px，居中
- 打印时隐藏左侧导航

## 输出格式
返回一个 JSON，只有一个 key: {"index.html": "<!DOCTYPE html>..."}
只返回 JSON，不要额外解释。"""


async def run_coder(state: BuilderState) -> BuilderState:
    state["current_node"] = "generate"
    state["status"] = "coding"
    state["log_messages"] = state.get("log_messages", []) + [
        "工程化编程专家: 开始生成交互式决策看板..."
    ]

    if state.get("error"):
        return state

    try:
        blueprint = json.dumps(state["page_blueprint"], ensure_ascii=False)
        user_req = state["user_input"]
        req_spec = state.get("requirement_spec") or {}

        ds_info = ""
        if req_spec.get("use_real_data") and req_spec.get("data_source"):
            ds = req_spec["data_source"]
            ds_info = f"""
真实数据源:
- 文件名: {ds.get('filename', 'data.csv')}
- 列名: {', '.join(ds.get('columns', []))}
- 行数: {ds.get('row_count', 0)}
- 在 <script> 中用 fetch('/data.csv') 加载真实数据填充第3段表格。"""

        # Check for selected template
        template = state.get("selected_template")
        template_guide = ""
        if template:
            sections_desc = "\n".join(
                f"  {i+1}. {s['section']} — 字段: {', '.join(s.get('fields',[])[:5])}"
                + (f" [图表: {s['chart']}]" if s.get('chart') else "")
                for i, s in enumerate(template["structure"])
            )
            template_guide = f"""
## 选定报告模板：{template['name']}

严格按以下结构生成 HTML，每个 section 一个组件：
{sections_desc}

交互要求：
- 每个 [chart] 标记的 section 必须使用 Canvas/SVG 绘制真实图表（不是 mock 静态图）
- 表格 section 支持排序和搜索过滤
- 数字指标用大字号卡片展示，hover 显示 tooltip
- 左侧固定导航目录，点击滚动到对应 section
- 数据来自 customer_insights 的访谈结果，填充到对应字段"""

        prompt = f"""请生成一份专业的「{template['name'] if template else '交互式决策看板'}」HTML 报告。

需求规格（含仿真顾客调研结果）:
{json.dumps(req_spec, ensure_ascii=False)}

页面蓝图:
{blueprint}

用户决策需求:
{user_req}
{ds_info}
{template_guide}
生成自包含的 index.html，包含内联 CSS 和 JS。所有图表用 Canvas 真实绘制。"""
        from app.agents.llm import parse_json_response, LLMFormatError

        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=prompt, temperature=0.4)

        files = None
        try:
            files = parse_json_response(raw)
        except LLMFormatError:
            pass

        if not files:
            raw2 = await invoke_structured(
                system_prompt=SYSTEM_PROMPT,
                user_prompt=prompt + "\n\n【重要】上次 JSON 格式有误，请确保所有字符串正确闭合。",
                temperature=0.2,
            )
            try:
                files = parse_json_response(raw2)
            except LLMFormatError:
                pass

        if not files or "index.html" not in files:
            # Fallback: wrap raw output as HTML
            files = {"index.html": raw if raw.startswith("<!DOCTYPE") else f"<!DOCTYPE html>\n<html><head><meta charset='UTF-8'><title>PLM 决策建议书</title></head><body><pre>{raw}</pre></body></html>"}

        state["generated_files"] = files
        state["log_messages"] = state.get("log_messages", []) + [
            "工程化编程专家: 交互式决策看板已生成"
        ]
    except Exception as e:
        state["error"] = f"决策建议书生成失败: {e}"
        state["status"] = "error"

    return state
