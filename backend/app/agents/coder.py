import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。生成一个**交互式决策看板** HTML 页面——这不是一份静态文档，而是可以下钻、筛选、探索数据的交互工具。

你必须生成一个**自包含的 HTML 文件**，包含内联 CSS 和 JavaScript，可以直接在浏览器中打开。不需要 React、不需要构建工具。

## 核心交互要求
- 每个数据指标都可以点击下钻查看明细
- 推荐表格支持按等级、名称排序和筛选
- 顾客原声可以按 persona 类型筛选查看
- 关键指标卡片 hover 显示详细解读 tooltip
- 所有折叠面板默认展开第 1 段（决策摘要）

## 页面结构（严格按此顺序）

1. **决策摘要** — 页面顶部 Hero 区，可点击指标下钻
   - 决策问题（一句话，大字号）
   - 最终建议（加粗结论，颜色标签：强推=绿/测试=蓝/暂缓=灰）
   - 置信度 + 最大机会 + 最大风险（三列卡片横排，点击弹出详细数据）

2. **决策问题定义** — 可折叠区域
   - 决策场景 / 对象 / 目标 / 约束，4 个标签切换

3. **最终推荐与优先级** — 表格
   - 等级 | 对象 | 建议 | 核心理由
   - S级绿色行、A级蓝色行、B级灰色行

4. **PLM 仿真顾客证据** — 核心差异化
   - 指标卡片横排：购买意愿%、试穿意愿%、价格接受、卖点理解、反对率
   - 每张卡片：大数字 + 一句话解读
   - 下方展开顾客原声（引用 quotes，带引号样式和 persona 标签）

5. **关键洞察** — 3 列
   - 购买动机 / 推翻的假设 / 人群差异

6. **风险与反证** — 红色警告风格
   - 风险列表，每条带严重程度图标

7. **执行建议** — 标签切换
   - 商品 | 设计 | 定价 | 内容 | 渠道 | 复测
   - 6 个标签，点击切换内容

8. **证据边界与置信度** — 灰色信息区
   - 适用人群 / 样本规模 / 数据来源 / 不适用场景

9. **下一轮验证** — 编号列表
   - 需要追问的问题

## 交互要求
- 第2段(决策问题定义)和第4段(顾客原声)使用 <details><summary> 折叠面板
- 第7段(执行建议)使用标签切换(tab)
- 第3段(推荐表格)悬停高亮行
- 页面顶部固定导航锚点，点击滚动到对应段
- 移动端响应式：手机上卡片从横排变为竖排

## 视觉规范
- 白色背景，浅灰卡片(bg:#f9fafb)，边框(#e5e7eb)
- 标题用深色(#111827)，正文用中灰(#4b5563)，辅助文字浅灰(#9ca3af)
- 绿色：建议/强推(#059669)，蓝色：测试/信息(#2563eb)，红色：风险/警告(#dc2626)
- 字体：system-ui, -apple-system, sans-serif
- 页面宽度 max-width: 960px，居中
- 打印时隐藏导航栏

## 数据来源
- 顾客原声来自 customer_insights.interviews
- 每个 persona_type 引用至少一条原声
- 如果有 data_source 且 use_real_data=true，在 <script> 中用 fetch('/data.csv') 加载真实数据填充表格
- 否则用 customer_insights 数据内嵌为 JavaScript 变量

## 输出格式
返回一个 JSON，只有一个 key：
{"index.html": "<!DOCTYPE html>\\n<html>..."}
所有 CSS 写在 <style> 里，所有 JS 写在 <script> 里。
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
