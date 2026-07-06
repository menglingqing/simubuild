"""Consulting Skills — the AI consultant's toolkit."""

import json
from html import escape
from app.agents.consulting import ConsultingSkill, SkillResult
from app.core.state import BuilderState
from app.core.user_context import get_current_user_profile


def _as_list(value) -> list[str]:
    if isinstance(value, list):
        return [str(item) for item in value if str(item).strip()]
    if value:
        return [str(value)]
    return []


def _infer_planning_scene(text: str) -> str:
    if any(word in text for word in ["爆款", "复盘"]):
        return "爆款复盘"
    if any(word in text for word in ["竞品", "对标"]):
        return "竞品对标"
    if any(word in text for word in ["价格", "定价", "价格带"]):
        return "价格带调整"
    if any(word in text for word in ["波段", "季度", "系列"]):
        return "波段/系列规划"
    return "新品开发"


def _infer_category(text: str) -> str:
    categories = ["衬衫", "连衣裙", "针织", "外套", "羽绒服", "裤", "半裙", "T恤", "卫衣", "防晒衣"]
    for category in categories:
        if category in text:
            return category
    return "待补充品类/款式"


def _render_list(items: list[str]) -> str:
    if not items:
        return '<li class="muted">待补充</li>'
    return ''.join(f'<li>{escape(item)}</li>' for item in items)


def _render_field(label: str, value: str) -> str:
    return f"""<div class="field">
<span class="field-label">{escape(label)}</span>
<span class="field-value">{escape(value or "待补充")}</span>
</div>"""


def _render_check_items(items: list[tuple[str, str]]) -> str:
    return ''.join(
        f"""<div class="check-item">
<span class="check-dot"></span>
<div><span class="check-label">{escape(label)}</span><span class="check-value">{escape(value or "待补充")}</span></div>
</div>"""
        for label, value in items
    )


def _render_business_data_context(context: dict) -> str:
    if not context:
        return ""
    tables = context.get("tables") or []
    table_text = "、".join(
        f"{table.get('business_name', '数据表')}（{table.get('row_count', 0)}行）"
        for table in tables
    ) or "待确认"
    supported = "、".join(context.get("supported_scenarios") or []) or "待确认"
    coverage = _render_list(context.get("coverage_notes") or [])
    missing = _render_list(context.get("missing_context") or [])
    sensitive = "、".join(context.get("sensitive_fields_excluded") or []) or "无"
    return f"""
<div class="section data-context">
<h3>本次可用业务数据</h3>
<div class="two-col">
{_render_field("数据集", context.get("dataset_name", ""))}
{_render_field("已识别表", table_text)}
{_render_field("可支持判断", supported)}
{_render_field("已排除敏感字段", sensitive)}
</div>
<div class="data-subsection"><span class="kicker">可用边界</span><ul class="question-list">{coverage}</ul></div>
<div class="data-subsection"><span class="kicker">仍需补充</span><ul class="risk-list">{missing}</ul></div>
</div>"""


def _merge_existing_harness(spec: dict, existing_harness: dict | None) -> dict:
    if existing_harness and "_consulting_harness" not in spec:
        spec["_consulting_harness"] = existing_harness
    return spec


def _build_merchandise_scoping_spec(state: BuilderState, spec: dict, user_profile: dict) -> dict:
    user_input = state.get("user_input", "")
    joined = f"{user_input} {spec.get('core_problem', '')} {' '.join(_as_list(spec.get('data_entities')))}"
    research_questions = _as_list(spec.get("research_questions"))
    target_user = spec.get("target_user") or "待明确目标客群"
    planning_scene = _infer_planning_scene(joined)
    category = _infer_category(joined)

    validation_questions = research_questions or [
        "目标客群是否有足够高频的穿着场景？",
        "这个款式/品类的核心卖点是否能被顾客清楚感知？",
        "目标价格带是否匹配顾客的价值感知和竞品锚点？",
    ]

    merchandise_spec = {
        **spec,
        "user_role": user_profile["role"],
        "user_role_label": user_profile["role_label"],
        "planning_scene": planning_scene,
        "planning_decision": spec.get("core_problem") or user_input,
        "merchandise_scope": {
            "category": category,
            "season_wave": "待补充季节/波段",
            "product_range": category,
            "price_band": "待验证价格带",
        },
        "target_customer_scene": {
            "target_customer": target_user,
            "wearing_scene": "待通过顾客访谈验证",
            "purchase_motivation": "待通过顾客原声提炼",
        },
        "working_assumptions": [
            f"{target_user} 对「{category}」存在明确穿着/购买场景。",
            "商品卖点、价格带和上市节奏需要先验证再进入开发优先级判断。",
        ],
        "key_uncertainties": [
            "真实穿着频率和购买意愿是否足够支撑开发。",
            "目标价格带是否会削弱转化或伤害品牌感知。",
            "当前卖点表达是否能区别于竞品。",
        ],
        "validation_questions": validation_questions,
        "recommended_next_skills": [
            "仿真调研：验证客群、场景、价格和卖点假设",
            "综合分析：把顾客反馈转成开发优先级",
            "决策看板：输出可确认的企划建议",
        ],
    }
    return merchandise_spec


def _build_merchandise_scoping_artifact(spec: dict) -> str:
    scope = spec.get("merchandise_scope", {})
    customer_scene = spec.get("target_customer_scene", {})
    assumptions = _as_list(spec.get("working_assumptions"))
    uncertainties = _as_list(spec.get("key_uncertainties"))
    validation_questions = _as_list(spec.get("validation_questions"))
    next_skills = _as_list(spec.get("recommended_next_skills"))
    business_data = _render_business_data_context(spec.get("business_data_context", {}))

    return f"""<div class="artifact consultation-confirmation">
<style>
.artifact{{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:900px;margin:0 auto;padding:28px;color:#1f2933;background:#fff}}
.artifact .hero{{border:1px solid #e4e9f0;border-radius:18px;background:linear-gradient(135deg,#fbfcf9,#f7fafc);padding:24px 26px;margin-bottom:18px}}
.artifact .eyebrow{{display:inline-flex;align-items:center;gap:8px;border-radius:999px;background:#edf6e9;color:#416a39;padding:6px 11px;font-size:13px;font-weight:750;margin-bottom:14px}}
.artifact .eyebrow::before{{content:"";width:7px;height:7px;border-radius:999px;background:#6f9f5e}}
.artifact h2{{font-size:26px;font-weight:800;margin:0;color:#121926;letter-spacing:-.03em}}
.artifact .subtitle{{font-size:14px;color:#697586;margin:8px 0 0;line-height:1.65}}
.artifact .decision{{margin-top:18px;padding-top:18px;border-top:1px solid #e7ebf0}}
.artifact .kicker{{display:block;font-size:13px;font-weight:720;color:#667085;margin-bottom:6px}}
.artifact .decision-text{{font-size:20px;font-weight:800;line-height:1.55;color:#111827;letter-spacing:-.02em}}
.artifact .section{{border:1px solid #e4e9f0;border-radius:16px;padding:20px 22px;margin-bottom:14px;background:#fff}}
.artifact .section h3{{font-size:17px;font-weight:780;color:#303847;margin:0 0 14px;letter-spacing:-.02em}}
.artifact .two-col{{display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.artifact .field{{display:flex;flex-direction:column;gap:5px;padding:14px 15px;background:#fbfcfe;border:1px solid #edf1f5;border-radius:12px;min-height:70px}}
.artifact .field-label{{font-size:12px;color:#7c8798;font-weight:650}}
.artifact .field-value{{font-size:15px;font-weight:760;color:#202939;line-height:1.45}}
.artifact .check-grid{{display:grid;grid-template-columns:1fr 1fr;gap:12px}}
.artifact .check-item{{display:flex;gap:10px;padding:13px 14px;border-radius:12px;background:#fbfcfe;border:1px solid #edf1f5}}
.artifact .check-dot{{width:9px;height:9px;border-radius:999px;background:#87936a;margin-top:6px;flex:0 0 auto}}
.artifact .check-label{{display:block;font-size:12px;color:#7c8798;font-weight:650;margin-bottom:4px}}
.artifact .check-value{{display:block;font-size:14px;color:#202939;font-weight:720;line-height:1.45}}
.artifact .risk-list,.artifact .question-list,.artifact .next-list{{list-style:none;padding:0;margin:0;display:grid;gap:9px}}
.artifact .risk-list li,.artifact .question-list li,.artifact .next-list li{{font-size:14px;color:#364152;line-height:1.55;background:#fbfcfe;border:1px solid #edf1f5;border-radius:11px;padding:11px 13px}}
.artifact .risk-list li{{border-left:3px solid #d18b47}}
.artifact .question-list li{{border-left:3px solid #66785c}}
.artifact .next-list li{{border-left:3px solid #56637a}}
.artifact .data-subsection{{margin-top:14px}}
.artifact .muted{{color:#9aa4b2}}
@media(max-width:720px){{.artifact{{padding:18px}}.artifact .two-col,.artifact .check-grid{{grid-template-columns:1fr}}.artifact h2{{font-size:23px}}}}
</style>
<div class="hero">
<span class="eyebrow">{escape(spec.get("planning_scene", "新品开发"))}</span>
<h2>咨询任务确认</h2>
<p class="subtitle">先把业务问题、商品对象和验证重点对齐，再进入调研与建议生成。</p>
<div class="decision">
<span class="kicker">这次要解决什么</span>
<div class="decision-text">{escape(spec.get("planning_decision", ""))}</div>
</div>
</div>
<div class="section">
<h3>商品范围</h3>
<div class="two-col">
{_render_field("品类/款式", scope.get("category", ""))}
{_render_field("季节/波段", scope.get("season_wave", ""))}
{_render_field("商品对象", scope.get("product_range", ""))}
{_render_field("价格带", scope.get("price_band", ""))}
</div>
</div>
<div class="section">
<h3>目标客群与穿着场景</h3>
<div class="two-col">
{_render_field("目标客群", customer_scene.get("target_customer", ""))}
{_render_field("穿着场景", customer_scene.get("wearing_scene", ""))}
{_render_field("购买动机", customer_scene.get("purchase_motivation", ""))}
{_render_field("当前判断", "需要用顾客反馈验证")}
</div>
</div>
{business_data}
<div class="section">
<h3>先按这些判断推进</h3>
<div class="check-grid">
{_render_check_items([(f"判断 {index + 1}", item) for index, item in enumerate(assumptions)])}
</div>
</div>
<div class="section">
<h3>最大不确定性</h3>
<ul class="risk-list">{_render_list(uncertainties)}</ul>
</div>
<div class="section">
<h3>需要验证的问题</h3>
<ul class="question-list">{_render_list(validation_questions)}</ul>
</div>
<div class="section">
<h3>下一步怎么做</h3>
<ul class="next-list">{_render_list(next_skills)}</ul>
</div>
</div>"""


class ScopingSkill(ConsultingSkill):
    name = "Scoping"
    description = "按登录用户岗位界定业务决策问题"
    input_fields = ["user_input"]
    output_fields = ["requirement_spec"]
    output_artifact = "咨询任务确认"

    async def run(self, state, persona_call=None):
        from app.agents.analyst import run_analyst
        user_profile = get_current_user_profile()
        existing_harness = (state.get("requirement_spec") or {}).get("_consulting_harness")
        existing_business_data = (state.get("requirement_spec") or {}).get("business_data_context")
        state = await run_analyst(state, on_subagent_progress=None)
        spec = _merge_existing_harness(state.get("requirement_spec", {}), existing_harness)
        if existing_business_data:
            spec["business_data_context"] = existing_business_data
        if user_profile["role"] == "merchandise_planner":
            spec = _build_merchandise_scoping_spec(state, spec, user_profile)
            state["requirement_spec"] = spec
            content = _build_merchandise_scoping_artifact(spec)
        else:
            spec["user_role"] = user_profile["role"]
            spec["user_role_label"] = user_profile["role_label"]
            state["requirement_spec"] = spec
            content = _build_merchandise_scoping_artifact(
                _build_merchandise_scoping_spec(state, spec, user_profile)
            )
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state, artifact_type="html")


class DiscoverySkill(ConsultingSkill):
    name = "Discovery"
    description = "派 8 位仿真顾客并行访谈，收集原声和决策因子"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "访谈记录"

    async def run(self, state, persona_call=None):
        req_spec = state.get("requirement_spec", {})
        questions = req_spec.get("research_questions", [])
        if not questions:
            questions = ["您对这个产品/品类的购买意愿如何？", "影响您购买决策的关键因素是什么？", "您认为这个价格合理吗？"]
        modification = state.get("modification_request") or req_spec.get("_latest_feedback") or ""
        if modification:
            questions = [
                *questions,
                f"请补充回应这条修改意见涉及的位置和内容：{modification[:240]}",
            ]

        harness = req_spec.get("_consulting_harness", {})
        research_context = {
            "intent": harness.get("intent", "new_product_opportunity"),
            "user_input": state.get("user_input", ""),
            "category": req_spec.get("merchandise_scope", {}).get("category", ""),
            "target_customer": req_spec.get("target_customer", ""),
        }

        if persona_call:
            interviews = await persona_call(questions)
            research_events = []
            total = len(interviews)
            for index, interview in enumerate(interviews):
                voice = ""
                for response in interview.get("responses", []):
                    if response.get("answer"):
                        voice = response["answer"]
                        break
                research_events.append({
                    "type": "customer_interview",
                    "persona": interview.get("persona_type", "仿真顾客"),
                    "completed": index + 1,
                    "total": total,
                    "voice": voice or interview.get("summary", ""),
                    "analysis_tags": [interview.get("persona_type", "仿真顾客")],
                    "summary": interview.get("summary", ""),
                })
        else:
            from app.agents.customer_source import DemoCustomerSource
            interviews, research_events = await DemoCustomerSource().interview_customers(
                research_context,
                questions,
            )

        harness["research_events"] = research_events
        harness["customer_sample"] = [
            {
                "persona": event.get("persona", ""),
                "summary": event.get("summary", ""),
                "tags": event.get("analysis_tags", []),
            }
            for event in research_events
        ]
        req_spec["_consulting_harness"] = harness

        ci = req_spec.get("customer_insights", {})
        ci["interviews"] = interviews
        req_spec["customer_insights"] = ci
        state["requirement_spec"] = req_spec

        sample_items = ''.join(
            f'<div class="sample-card"><strong>{escape(event.get("persona", ""))}</strong><span>{escape(event.get("summary", ""))}</span></div>'
            for event in research_events
        )
        voice_items = ''.join(
            f'<li><strong>{escape(event.get("persona", ""))}</strong><p>{escape(event.get("voice", ""))}</p></li>'
            for event in research_events[:6]
        )
        tag_counts = {}
        for event in research_events:
            for tag in event.get("analysis_tags", []):
                tag_counts[tag] = tag_counts.get(tag, 0) + 1
        insight_items = ''.join(
            f'<li>{escape(tag)}：{count} 位顾客提到或表现出相关信号</li>'
            for tag, count in sorted(tag_counts.items(), key=lambda item: item[1], reverse=True)[:5]
        )
        divergence_items = ''.join(
            f'<li>{escape(event.get("persona", ""))} 的反馈与其他样本形成差异：{escape(event.get("voice", ""))}</li>'
            for event in research_events[-2:]
        )

        content = f"""<div class="artifact research-panel">
<style>
.artifact{{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;max-width:900px;margin:0 auto;padding:28px;color:#202939;background:#fff}}
.artifact h2{{font-size:26px;font-weight:800;margin:0 0 8px;color:#121926}}
.artifact .subtitle{{font-size:14px;color:#697586;line-height:1.6;margin:0 0 20px}}
.artifact .section{{border:1px solid #e4e9f0;border-radius:16px;padding:18px 20px;margin-bottom:14px;background:#fff}}
.artifact .section h3{{font-size:17px;font-weight:780;color:#303847;margin:0 0 12px}}
.artifact .sample-grid{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
.artifact .sample-card{{display:flex;flex-direction:column;gap:5px;background:#fbfcfe;border:1px solid #edf1f5;border-radius:12px;padding:12px}}
.artifact .sample-card strong{{font-size:13px;color:#334155}}
.artifact .sample-card span{{font-size:12px;color:#697586;line-height:1.5}}
.artifact ul{{list-style:none;padding:0;margin:0;display:grid;gap:9px}}
.artifact li{{background:#fbfcfe;border:1px solid #edf1f5;border-radius:12px;padding:12px 14px;font-size:14px;color:#364152;line-height:1.55}}
.artifact li strong{{display:block;color:#111827;margin-bottom:5px}}
.artifact li p{{margin:0;color:#475467}}
@media(max-width:720px){{.artifact{{padding:18px}}.artifact .sample-grid{{grid-template-columns:1fr}}}}
</style>
<h2>{escape(harness.get("plan_title", "仿真顾客调研"))}</h2>
<p class="subtitle">本轮调研模拟 {len(interviews)} 位顾客，重点验证商品对象、购买动机、顾虑和企划判断风险。</p>
<div class="section"><h3>样本结构</h3><div class="sample-grid">{sample_items}</div></div>
<div class="section"><h3>顾客原声摘录</h3><ul>{voice_items}</ul></div>
<div class="section"><h3>共性洞察</h3><ul>{insight_items or '<li>当前样本没有形成明显共性，需要追加访谈。</li>'}</ul></div>
<div class="section"><h3>分歧点</h3><ul>{divergence_items}</ul></div>
<div class="section"><h3>对企划决策的影响</h3><ul><li>后续分析需要把顾客原声转成商品定位、价格带、卖点表达和开发优先级判断。</li></ul></div>
</div>"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state, artifact_type="html")


class CrossExamSkill(ConsultingSkill):
    name = "CrossExam"
    description = "让不同 Persona 互相质疑对方观点"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "交叉质证报告"

    async def run(self, state, persona_call=None):
        from app.agents.llm import invoke_structured, parse_json_response
        req_spec = state.get("requirement_spec", {})
        interviews = req_spec.get("customer_insights", {}).get("interviews", [])
        modification = state.get("modification_request") or req_spec.get("_latest_feedback") or ""
        if len(interviews) < 2:
            return SkillResult(artifact_title=self.output_artifact, artifact_content="## 交叉质证\n\n受访顾客不足2位，跳过交叉质证。", state=state)

        # Pick two contrasting personas
        p1 = interviews[0]
        p2 = interviews[-1]

        raw = await invoke_structured(
            system_prompt="你是分析专家。下面是两位不同消费者的访谈结果，找出她们的共识和分歧。返回JSON: {\"consensus\": [\"共识1\"], \"divergence\": [\"分歧1\"], \"insight\": \"综合分析一句话\"}",
            user_prompt=f"顾客A({p1.get('persona_type')}): {json.dumps(p1.get('responses',[]), ensure_ascii=False)}\n\n顾客B({p2.get('persona_type')}): {json.dumps(p2.get('responses',[]), ensure_ascii=False)}\n\n用户定位修改意见（如有，需优先修正对应报告区域）:\n{modification}",
            temperature=0.3,
        )
        result = parse_json_response(raw)

        consensus_items = ''.join(f'<li>{c}</li>' for c in result.get('consensus', []))
        divergence_items = ''.join(f'<li>{d}</li>' for d in result.get('divergence', []))
        content = f"""<div class="artifact">
<style>
.artifact{{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#1a1a2e}}
.artifact h2{{font-size:22px;font-weight:700;margin:0 0 20px;color:#111827}}
.artifact .compare{{display:flex;gap:12px;margin-bottom:18px}}
.artifact .compare-card{{flex:1;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:14px}}
.artifact .compare-card h4{{font-size:14px;font-weight:700;margin:0 0 4px}}
.artifact .compare-card .type{{font-size:12px;color:#6b7280}}
.artifact .section{{margin-bottom:16px}}
.artifact .section h3{{font-size:15px;font-weight:700;color:#4f46e5;margin:0 0 8px}}
.artifact .section ul{{margin:0;padding:0;list-style:none}}
.artifact .section li{{padding:8px 12px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:6px;font-size:14px;color:#374151}}
.artifact .section.consensus li{{border-left:3px solid #10b981}}
.artifact .section.divergence li{{border-left:3px solid #f59e0b}}
.artifact .insight-box{{background:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;font-size:14px;color:#92400e;line-height:1.5}}
</style>
<h2>🔬 交叉质证报告</h2>
<div class="compare"><div class="compare-card"><h4>{p1.get('persona_type','A')}</h4><div class="type">对比对象 A</div></div><div class="compare-card"><h4>{p2.get('persona_type','B')}</h4><div class="type">对比对象 B</div></div></div>
<div class="section consensus"><h3>✅ 共识点</h3><ul>{consensus_items}</ul></div>
<div class="section divergence"><h3>⚠️ 分歧点</h3><ul>{divergence_items}</ul></div>
<div class="insight-box"><strong>综合分析：</strong>{result.get('insight','')}</div>
</div>"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state, artifact_type="html")


class SynthesisSkill(ConsultingSkill):
    name = "Synthesis"
    description = "因果链分析、因子提取、反事实推演"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "分析底稿"

    async def run(self, state, persona_call=None):
        from app.agents.llm import invoke_structured, parse_json_response
        req_spec = state.get("requirement_spec", {})
        interviews = req_spec.get("customer_insights", {}).get("interviews", [])
        modification = state.get("modification_request") or req_spec.get("_latest_feedback") or ""

        raw = await invoke_structured(
            system_prompt="你是战略分析专家。基于仿真顾客调研数据，进行因果链分析。返回JSON: {\"causal_chain\": [\"链路1\"], \"key_factors\": [{\"factor\": \"因子名\", \"direction\": \"正向/负向\", \"strength\": \"强/中/弱\"}], \"counterfactual\": \"如果关键假设不成立，最可能的替代解释是？\", \"confidence\": \"高/中/低\"}",
            user_prompt=json.dumps({
                "research_questions": req_spec.get("research_questions", []),
                "interviews": [{"persona": i.get("persona_type"), "summary": i.get("summary"), "responses": i.get("responses", [])[:2]} for i in interviews],
                "modification_request": modification,
            }, ensure_ascii=False),
            temperature=0.3,
        )
        result = parse_json_response(raw)
        req_spec["synthesis"] = result
        state["requirement_spec"] = req_spec

        factors_html = ''.join(
            f'<div class="factor"><span class="factor-name">{f["factor"]}</span><span class="badge {f["direction"]}">{f["direction"]}</span><span class="strength">{f["strength"]}</span></div>'
            for f in result.get("key_factors", [])
        )
        chain_html = ''.join(f'<li>{c}</li>' for c in result.get("causal_chain", []))
        content = f"""<div class="artifact">
<style>
.artifact{{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#1a1a2e}}
.artifact h2{{font-size:22px;font-weight:700;margin:0 0 20px;color:#111827}}
.artifact .section{{margin-bottom:18px}}
.artifact .section h3{{font-size:15px;font-weight:700;color:#4f46e5;margin:0 0 8px}}
.artifact .chain{{list-style:none;padding:0}}
.artifact .chain li{{padding:10px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:6px;font-size:14px;color:#374151;position:relative;padding-left:28px}}
.artifact .chain li::before{{content:"→";position:absolute;left:10px;color:#6366f1;font-weight:700}}
.artifact .factor{{display:flex;align-items:center;gap:10px;padding:10px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:6px}}
.artifact .factor-name{{flex:1;font-size:14px;font-weight:600;color:#374151}}
.artifact .badge{{padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700}}
.artifact .badge.正向{{background:#ecfdf5;color:#059669}}
.artifact .badge.负向{{background:#fef2f2;color:#dc2626}}
.artifact .strength{{font-size:12px;color:#6b7280;background:#f3f4f6;padding:2px 8px;border-radius:6px}}
.artifact .counterfactual{{background:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;font-size:14px;color:#92400e;line-height:1.5}}
.artifact .confidence{{display:inline-block;padding:6px 14px;border-radius:8px;font-size:14px;font-weight:700;margin-top:8px}}
.artifact .confidence.高{{background:#ecfdf5;color:#059669}}
.artifact .confidence.中{{background:#fefce8;color:#d97706}}
.artifact .confidence.低{{background:#fef2f2;color:#dc2626}}
</style>
<h2>🧩 综合分析底稿</h2>
<div class="section"><h3>因果链</h3><ul class="chain">{chain_html}</ul></div>
<div class="section"><h3>关键决策因子</h3>{factors_html}</div>
<div class="counterfactual"><strong>🔄 反事实推演：</strong>{result.get('counterfactual','')}</div>
<div class="confidence {result.get('confidence','中')}">置信度：{result.get('confidence','中')}</div>
</div>"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state, artifact_type="html")


class RecommendationSkill(ConsultingSkill):
    name = "Recommendation"
    description = "生成交互式决策看板——支持下钻、筛选、数据探索"
    input_fields = ["requirement_spec", "page_blueprint"]
    output_fields = ["generated_files"]
    output_artifact = "交互式决策看板"

    async def run(self, state, persona_call=None):
        from app.agents.coder import run_coder
        from app.agents.templates import select_template

        # Select the best template based on requirement analysis
        req_spec = state.get("requirement_spec", {})
        template = await select_template(req_spec)
        # Inject template into state so coder can use it
        state["selected_template"] = template

        state = await run_coder(state)
        return SkillResult(
            artifact_title=f"{template['name']}",
            artifact_content=state.get("generated_files", {}).get("index.html", ""),
            artifact_type="html",
            state=state,
        )


# ── Skill Registry ────────────────────────────

_SKILLS = {
    "Scoping": ScopingSkill(),
    "Discovery": DiscoverySkill(),
    "CrossExam": CrossExamSkill(),
    "Synthesis": SynthesisSkill(),
    "Recommendation": RecommendationSkill(),
}


def get_skill(name: str) -> ConsultingSkill:
    return _SKILLS.get(name)


def list_skills() -> list[ConsultingSkill]:
    return list(_SKILLS.values())


async def plan_engagement_detail(user_input: str) -> dict:
    from app.agents.harness import ConsultingHarness
    return await ConsultingHarness().plan(user_input)


async def plan_engagement(user_input: str) -> list[str]:
    """Backward-compatible plan for callers that still expect skill names."""
    engagement = await plan_engagement_detail(user_input)
    return [step["skillName"] for step in engagement["steps"]]
