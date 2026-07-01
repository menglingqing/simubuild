"""Consulting Skills — the AI consultant's toolkit."""

import json
from app.agents.consulting import ConsultingSkill, SkillResult
from app.core.state import BuilderState


class ScopingSkill(ConsultingSkill):
    name = "Scoping"
    description = "界定商业决策问题——决策树引导 + Socratic 澄清"
    input_fields = ["user_input"]
    output_fields = ["requirement_spec"]
    output_artifact = "咨询项目章程"

    async def run(self, state, persona_call=None):
        from app.agents.analyst import run_analyst
        state = await run_analyst(state, on_subagent_progress=None)
        spec = state.get("requirement_spec", {})
        questions_html = ''.join(f'<li class="q-item">{q}</li>' for q in spec.get('research_questions', []))
        sections_html = ''.join(f'<span class="tag">{s}</span>' for s in spec.get('sections', []))
        content = f"""<div class="artifact">
<style>
.artifact{{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#1a1a2e}}
.artifact h2{{font-size:22px;font-weight:700;margin:0 0 20px;color:#111827}}
.artifact .card{{background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:14px}}
.artifact .card h3{{font-size:14px;font-weight:700;color:#6b7280;margin:0 0 8px;text-transform:uppercase;letter-spacing:.5px}}
.artifact .card .value{{font-size:16px;color:#111827;line-height:1.5}}
.artifact .tag{{display:inline-block;background:#eef2ff;color:#4f46e5;padding:4px 10px;border-radius:6px;font-size:13px;margin:3px 4px 3px 0}}
.artifact .q-list{{list-style:none;padding:0;margin:0}}
.artifact .q-item{{padding:10px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:8px;font-size:14px;color:#374151;display:flex;align-items:flex-start;gap:8px}}
.artifact .q-item::before{{content:"🔍";flex-shrink:0}}
</style>
<h2>📋 咨询项目章程</h2>
<div class="card"><h3>决策问题</h3><div class="value">{spec.get('core_problem', state.get('user_input', ''))}</div></div>
<div class="card"><h3>目标用户</h3><div class="value">{spec.get('target_user', '未指定')}</div></div>
<div class="card"><h3>页面模块</h3><div class="value">{sections_html}</div></div>
<div class="card"><h3>视觉风格</h3><div class="value">{spec.get('style', '专业数据看板')}</div></div>
<div class="card"><h3>调研问题</h3><ul class="q-list">{questions_html}</ul></div>
</div>"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state, artifact_type="html")


class DiscoverySkill(ConsultingSkill):
    name = "Discovery"
    description = "派 8 位仿真顾客并行访谈，收集原声和决策因子"
    input_fields = ["requirement_spec"]
    output_fields = ["requirement_spec"]
    output_artifact = "调研发现备忘录"

    async def run(self, state, persona_call=None):
        req_spec = state.get("requirement_spec", {})
        questions = req_spec.get("research_questions", [])
        if not questions:
            questions = ["您对这个产品/品类的购买意愿如何？", "影响您购买决策的关键因素是什么？", "您认为这个价格合理吗？"]

        if persona_call:
            interviews = await persona_call(questions)
        else:
            from app.agents.subagent import dispatch_customer_interviews
            interviews = await dispatch_customer_interviews(questions, max_parallel=8)

        ci = req_spec.get("customer_insights", {})
        ci["interviews"] = interviews
        req_spec["customer_insights"] = ci
        state["requirement_spec"] = req_spec

        # Build HTML memo
        q_html = ''.join(f'<li>{q}</li>' for q in questions)
        cards = ''
        for iv in interviews:
            responses = ''.join(
                f'<div class="qa"><span class="q">Q: {r.get("question","")}</span><span class="a">{r.get("answer","")}</span></div>'
                for r in iv.get("responses", [])[:2]
            )
            cards += f"""<div class="persona-card">
<div class="persona-header"><span class="persona-name">{iv.get('persona_type','未知')}</span></div>
<p class="summary">{iv.get('summary','')}</p>
{responses}
</div>"""

        content = f"""<div class="artifact">
<style>
.artifact{{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px;color:#1a1a2e}}
.artifact h2{{font-size:22px;font-weight:700;margin:0 0 20px;color:#111827}}
.artifact .questions{{background:#f0f4ff;border-radius:10px;padding:14px 18px;margin-bottom:18px}}
.artifact .questions li{{font-size:14px;color:#374151;padding:4px 0}}
.artifact .persona-card{{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin-bottom:12px}}
.artifact .persona-header{{margin-bottom:8px}}
.artifact .persona-name{{font-weight:700;font-size:15px;color:#1e40af;background:#eef2ff;padding:3px 10px;border-radius:6px}}
.artifact .summary{{font-size:14px;color:#6b7280;margin:8px 0;line-height:1.5;font-style:italic}}
.artifact .qa{{margin-top:8px;font-size:13px}}
.artifact .qa .q{{display:block;color:#9ca3af;font-size:12px;margin-bottom:2px}}
.artifact .qa .a{{display:block;color:#374151;line-height:1.5;padding-left:8px;border-left:2px solid #e5e7eb}}
.artifact .count{{font-size:13px;color:#6b7280;margin-bottom:16px}}
</style>
<h2>📋 调研发现备忘录</h2>
<div class="questions"><h3 style="font-size:14px;font-weight:700;color:#4f46e5;margin:0 0 8px">调研问题</h3><ul style="margin:0;padding-left:18px">{q_html}</ul></div>
<p class="count">👥 受访顾客：{len(interviews)} 位</p>
{cards}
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
        interviews = state.get("requirement_spec", {}).get("customer_insights", {}).get("interviews", [])
        if len(interviews) < 2:
            return SkillResult(artifact_title=self.output_artifact, artifact_content="## 交叉质证\n\n受访顾客不足2位，跳过交叉质证。", state=state)

        # Pick two contrasting personas
        p1 = interviews[0]
        p2 = interviews[-1]

        raw = await invoke_structured(
            system_prompt="你是分析专家。下面是两位不同消费者的访谈结果，找出她们的共识和分歧。返回JSON: {\"consensus\": [\"共识1\"], \"divergence\": [\"分歧1\"], \"insight\": \"综合分析一句话\"}",
            user_prompt=f"顾客A({p1.get('persona_type')}): {json.dumps(p1.get('responses',[]), ensure_ascii=False)}\n\n顾客B({p2.get('persona_type')}): {json.dumps(p2.get('responses',[]), ensure_ascii=False)}",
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

        raw = await invoke_structured(
            system_prompt="你是战略分析专家。基于仿真顾客调研数据，进行因果链分析。返回JSON: {\"causal_chain\": [\"链路1\"], \"key_factors\": [{\"factor\": \"因子名\", \"direction\": \"正向/负向\", \"strength\": \"强/中/弱\"}], \"counterfactual\": \"如果关键假设不成立，最可能的替代解释是？\", \"confidence\": \"高/中/低\"}",
            user_prompt=json.dumps({"research_questions": req_spec.get("research_questions", []), "interviews": [{"persona": i.get("persona_type"), "summary": i.get("summary"), "responses": i.get("responses", [])[:2]} for i in interviews]}, ensure_ascii=False),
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


async def plan_engagement(user_input: str) -> list[str]:
    """AI consultant decides which skills to use based on user question type."""
    from app.agents.llm import invoke_structured, parse_json_response

    try:
        raw = await invoke_structured(
            system_prompt="你是战略顾问。判断用户问题需要哪些咨询服务。返回JSON: {\"skills\": [\"Scoping\", \"Discovery\", ...]}\n可用Skills: Scoping, Discovery, CrossExam, Synthesis, Sensitivity, Recommendation, FollowUp",
            user_prompt=user_input,
            temperature=0.2,
        )
        result = parse_json_response(raw)
        skills = result.get("skills", [])
        # Always include Scoping first, Recommendation last
        if "Scoping" not in skills:
            skills.insert(0, "Scoping")
        if "Recommendation" not in skills:
            skills.append("Recommendation")
        return [s for s in skills if s in _SKILLS]
    except Exception:
        return ["Scoping", "Discovery", "CrossExam", "Synthesis", "Recommendation"]
