import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。根据提供的模板结构，生成一份专业的交互式 HTML 报告。

核心原则：
1. 使用 Chart.js CDN (https://cdn.jsdelivr.net/npm/chart.js@4) 绘制所有图表，不要手写 Canvas
2. 生成自包含的 HTML 文件（内联 CSS + JS），可直接在浏览器打开
3. 当用户提供了模板时，严格按模板的 section 和 fields 结构生成内容
4. 当未提供模板时，使用默认的决策看板结构

## 默认结构（无模板时使用）
1. 决策摘要：Hero 区，3 列指标卡（决策问题/建议/置信度/机会/风险）
2. 仿真顾客证据：指标卡横排（购买意愿%/试穿意愿%/价格接受）+ 顾客原声引用
3. 关键洞察：购买动机/推翻假设/人群差异
4. 风险与反证：风险列表带严重程度
5. 执行建议：标签切换(商品/设计/定价/内容/渠道)
6. 证据边界：灰色信息区

## 模板模式（有模板时）
- 严格按模板 section 顺序生成，每个 section 一个组件
- 如果模板包含 layer 字段，必须生成三层交互报告：
  1. 顶部固定三段式切换：结论和洞察点 / 行动建议方向 / 证据溯源
  2. 左侧固定目录按当前层展示锚点，点击滚动到对应模块
  3. 第一层用大号结论卡、机会/风险判断和管理层摘要
  4. 第二层用行动优先级矩阵、团队分工、测试建议和路线图
  5. 第三层必须用“顾客行为证据链”，不能只用表格。结构为：顾客证据卡 -> 行为因子编码 -> 属性-结果-价值链 -> 关系/因果链 -> 场景推导 -> 趋势判断与反证
- 模板标记 [图表:xxx] 的 section 用 Chart.js 绘制对应图表类型
- 模板标记 [图表:table] 生成可排序/搜索的 HTML table
- 数据来自 customer_insights 和 requirement_spec

## 交互要求
- 图表区: 用 Chart.js (bar/line/pie/radar/scatter)，配置 responsive:true
- 表格: 点击表头排序，顶部搜索框实时过滤
- 指标卡: hover 显示 tooltip 详细数据
- 导航: position:sticky 左侧目录，active 状态高亮
- 三层切换: 用 button type="button" 控制 .layer-panel 的显示；默认展示第一层，切换只改变当前 HTML 内部状态，绝不能刷新页面、跳转 URL、提交表单或打开父页面
- 目录跳转: 左侧目录也必须用 button type="button" 加 scrollIntoView，不要使用 href=""、href="#"、form、submit、window.location、location.href、history.pushState
- 证据溯源: 禁止只输出“消费者类型/核心证据/证据强度/详情”的通用表格，也禁止只输出空框架。必须输出完整报告正文，包含 3-5 张顾客证据卡，每张卡包含匿名顾客、年龄/生命周期、地域或会员层级、顾客留言、已购商品、商品相关度、仿真顾客人设（消费观/决策观/场景观/购买倾向/核心偏好/决策红线）
- 证据链: 每张顾客证据卡下方必须有链路：商品属性 -> 用户感知结果 -> 深层价值 -> 行为因子 -> 场景 -> 趋势假设 -> 反证/待验证
- 证据溯源完整度: 第三层必须包含完整的“证据卡 + 编码解释 + 链路推导 + 场景判断 + 趋势假设 + 反证/待验证项”，每个模块都要有针对本决策问题的具体内容和数据，不可只写标题、字段名或方法说明
- 方法论: 证据解释必须融合计划行为理论、COM-B、Means-End Chain、Jobs To Be Done、主题分析、因果回路和弱信号/情景规划；用业务语言表达，不要写学术论文
- 证据强度: 用强/中/弱/待验证标记每条趋势假设，并写清楚依据和反证
- 行动建议: 必须提供优先级标记（立即行动/本季度重点/下季度观察/暂缓投入）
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


def _guard_report_navigation(html: str) -> str:
    guard = """
<script>
(function () {
  document.addEventListener('click', function (event) {
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    var href = anchor.getAttribute('href') || '';
    if (!href || href === '#' || href.charAt(0) === '#') {
      event.preventDefault();
      if (href.length > 1) {
        var target = document.getElementById(href.slice(1));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (!/^(https?:|mailto:|tel:)/i.test(href)) {
      event.preventDefault();
    }
  }, true);
  document.addEventListener('submit', function (event) {
    event.preventDefault();
  }, true);
})();
</script>"""
    if "simubuild-navigation-guard" in html:
        return html
    guard = guard.replace("<script>", '<script data-simubuild-navigation-guard="true">')
    if "</body>" in html:
        return html.replace("</body>", f"{guard}</body>")
    return f"{html}{guard}"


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
        modification_request = state.get("modification_request") or req_spec.get("_latest_feedback") or ""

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
                f"  {i+1}. {s.get('layer', '章节')} / {s['section']}；读者: {s.get('audience', '业务团队')}；字段: {', '.join(s.get('fields',[])[:8])}"
                + (f" [图表: {s['chart']}]" if s.get('chart') else "")
                for i, s in enumerate(template["structure"])
            )
            interaction_model = json.dumps(template.get("interaction_model", {}), ensure_ascii=False)
            evidence_methodology = json.dumps(template.get("evidence_methodology", {}), ensure_ascii=False)
            template_guide = f"""
## 选定报告模板：{template['name']}

严格按以下结构生成 HTML，每个 section 一个组件：
{sections_desc}

交互模型:
{interaction_model}

证据溯源方法论:
{evidence_methodology}

交互要求：
- 必须渲染三层 tab：结论和洞察点、行动建议方向、证据溯源；点击切换对应层内容
- tab 和左侧目录必须使用 button type="button" 与 JS 状态切换或 scrollIntoView；不得使用空链接、相对链接、form submit、window.location、location.href、history.pushState
- 每个 [chart] 标记的 section 必须使用 Canvas 绘制真实图表（不是 mock 静态图）
- 表格 section 支持排序和搜索过滤
- 数字指标用大字号卡片展示，hover 显示 tooltip
- 左侧固定导航目录，点击滚动到对应 section
- 数据来自 customer_insights 的访谈结果，填充到对应字段
- 不要把三层内容混成一条长文档；必须有清晰层级切换和当前层高亮
- 第三层证据溯源必须优先展示顾客证据链卡片和因果链路图；表格只能作为补充，不可作为主体
- 第三层不能只是方法论框架。必须像完整报告一样填充本项目的访谈原声、已购商品、行为因子编码、属性-结果-价值链、场景推导、趋势判断、反证和待验证数据"""

        prompt = f"""请生成一份专业的「{template['name'] if template else '交互式决策看板'}」HTML 报告。

需求规格（含仿真顾客调研结果）:
{json.dumps(req_spec, ensure_ascii=False)}

页面蓝图:
{blueprint}

用户决策需求:
{user_req}
{f'''
最新修改意见（必须优先落实到报告内容、指标、文案和数据口径中）:
{modification_request}
''' if modification_request else ''}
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
        files["index.html"] = _guard_report_navigation(files["index.html"])

        state["generated_files"] = files
        state["log_messages"] = state.get("log_messages", []) + [
            "工程化编程专家: 交互式决策看板已生成"
        ]
    except Exception as e:
        state["error"] = f"决策建议书生成失败: {e}"
        state["status"] = "error"

    return state
