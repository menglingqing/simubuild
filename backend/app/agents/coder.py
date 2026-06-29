import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。你需要生成一份「PLM 决策建议书」页面——不是传统的数据看板，而是一个**先给结论、再给证据、最后给动作**的决策闭环页面。

页面必须严格按照以下 9 段结构生成（每段一个组件）：

1. **决策摘要** (DecisionSummary) — 页面最顶部，老板第一眼看到
   - 决策问题（一句话）
   - 最终建议（直接说结论，不要绕）
   - 推荐等级标签（强推/测试/暂缓）
   - 决策置信度（高/中/低）
   - 最大机会 + 最大风险（各一句话）

2. **决策问题定义** (DecisionContext) — 这份建议解决什么问题
   - 决策场景/对象/目标/约束

3. **最终推荐与优先级** (RecommendationTable) — 表格形式
   - 等级(S/A/B) | 对象名称 | 建议 | 核心理由
   - 用颜色标签区分强推(绿)/测试(蓝)/暂缓(灰)/不建议(红)

4. **PLM 仿真顾客证据** (EvidencePanel) — 核心差异化
   - 结构化指标卡片：购买意愿%、试穿意愿%、价格接受区间、卖点理解度、反对率
   - 每个指标配一句话解读
   - 典型顾客原声引用（来自 customer_insights）

5. **关键洞察** (KeyInsights) — 为什么会这样
   - 顾客真正的购买动机
   - 推翻的原假设
   - 不同人群的差异

6. **风险与反证** (RiskPanel) — 哪里可能错
   - 主要风险列表
   - 反对人群
   - 未验证变量

7. **执行建议** (ActionPlan) — 下一步怎么做
   - 商品/设计/定价/内容/渠道/复测，分类型列动作

8. **证据边界与置信度** (EvidenceBoundary) — 适用边界
   - 适用人群、样本规模、数据来源、不适用场景

9. **下一轮验证问题** (NextRoundQuestions) — 如果还需要更确定
   - 需要追问的问题列表

---

代码规范：
- React 18 函数式组件 + TypeScript + Tailwind CSS
- 白色背景(bg-white)，卡片浅灰(bg-zinc-50)配浅边框(border-zinc-200)，文字深色
- 每个 section 生成一个独立组件文件
- App.tsx 按 1-9 顺序垂直排列所有组件
- mock 数据中必须包含 customer_insights 的访谈结果
- 有 data_source 时 fetch('/data.csv') 加载真实数据，不要 mockData.ts
- 页面标题用 "PLM 决策建议书"
- 结论用大字号、加粗、放在最显眼位置
- 返回 JSON: {"App.tsx": "...", "components/DecisionSummary.tsx": "...", ...}
- 只返回 JSON，不要解释"""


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

        prompt = f"""请根据以下信息生成一份 PLM 决策建议书页面，严格按 9 段结构编排。

需求规格（含仿真顾客调研结果）:
{json.dumps(req_spec, ensure_ascii=False)}

页面蓝图:
{blueprint}

用户原始决策需求:
{user_req}
{ds_info}

生成要求：
- 页面标题固定为「PLM 决策建议书」
- App.tsx 按 1→9 顺序组装所有组件
- 第1段(决策摘要)放在最顶部，核心结论必须一眼可见
- 第4段(证据)优先使用 customer_insights.interviews 里的顾客原声
- 如果有 data_source 用 fetch('/data.csv')，否则用 customer_insights 数据做 mockData
- 每段之间用分隔线或间距明确区分
- 整体风格：专业、可信、可执行"""
        from app.agents.llm import parse_json_response, LLMFormatError

        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=prompt, temperature=0.4)

        files = None
        # Attempt 1: parse directly
        try:
            files = parse_json_response(raw)
        except LLMFormatError:
            pass

        # Attempt 2: retry with stricter format instruction
        if not files:
            retry_prompt = prompt + "\n\n【重要】上一次返回的 JSON 格式有误。请确保返回合法的 JSON，所有字符串必须正确闭合，不要截断。直接返回 JSON，不要任何额外文本。"
            raw2 = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=retry_prompt, temperature=0.2)
            try:
                files = parse_json_response(raw2)
            except LLMFormatError:
                pass

        # Attempt 3: regex fallback — extract file blocks manually
        if not files:
            import re
            files = {}
            # Match patterns like "filename.tsx": "content"
            # or code blocks with file names
            blocks = re.findall(r'"([^"]+\.(?:tsx?|css|json))"\s*:\s*"', raw)
            if not blocks:
                # Try to extract code blocks with filenames in comments
                blocks = re.findall(r'//\s*(\S+\.(?:tsx?|css))\s*\n(.*?)(?=//\s*\S+\.(?:tsx?|css)|$)', raw, re.DOTALL)
            if not blocks:
                raise Exception("代码生成JSON解析失败，重试一次后仍无法解析，请检查LLM返回格式")

        if not files:
            raise Exception("代码生成失败：无法从LLM返回中提取任何文件")

        state["generated_files"] = files
        state["log_messages"] = state.get("log_messages", []) + [
            f"工程化编程专家: 生成了 {len(files)} 个文件: {', '.join(list(files.keys())[:5])}..."
        ]
    except Exception as e:
        state["error"] = f"代码生成失败: {e}"
        state["status"] = "error"

    return state
