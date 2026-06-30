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
        content = f"""## 咨询项目章程

### 决策问题
{spec.get('core_problem', state.get('user_input', ''))}

### 目标用户
{spec.get('target_user', '未指定')}

### 页面模块
{', '.join(spec.get('sections', []))}

### 视觉风格
{spec.get('style', '专业数据看板')}

### 调研问题
{chr(10).join(f'- {q}' for q in spec.get('research_questions', []))}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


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

        # Build memo
        lines = ["## 调研发现备忘录\n", f"### 调研问题\n"]
        for q in questions:
            lines.append(f"- {q}")
        lines.append(f"\n### 受访顾客：{len(interviews)} 位\n")
        for iv in interviews:
            lines.append(f"#### {iv.get('persona_type', '未知')}")
            lines.append(f"**概要：** {iv.get('summary', '')}")
            for r in iv.get("responses", [])[:2]:
                lines.append(f"- Q: {r.get('question', '')}")
                lines.append(f"  A: {r.get('answer', '')}")
            lines.append("")

        return SkillResult(
            artifact_title=self.output_artifact,
            artifact_content="\n".join(lines),
            state=state,
        )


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

        content = f"""## 交叉质证报告

### 对比对象
- A: {p1.get('persona_type', '顾客A')}
- B: {p2.get('persona_type', '顾客B')}

### 共识点
{chr(10).join(f'- {c}' for c in result.get('consensus', []))}

### 分歧点
{chr(10).join(f'- {d}' for d in result.get('divergence', []))}

### 综合分析
{result.get('insight', '')}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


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

        factors = "\n".join(f"- {f['factor']}（{f['direction']}，强度：{f['strength']}）" for f in result.get("key_factors", []))
        content = f"""## 分析底稿

### 因果链
{chr(10).join(f'- {c}' for c in result.get('causal_chain', []))}

### 关键决策因子
{factors}

### 反事实推演
{result.get('counterfactual', '')}

### 置信度
{result.get('confidence', '未评估')}
"""
        return SkillResult(artifact_title=self.output_artifact, artifact_content=content, state=state)


class RecommendationSkill(ConsultingSkill):
    name = "Recommendation"
    description = "生成交互式决策看板——支持下钻、筛选、数据探索"
    input_fields = ["requirement_spec", "page_blueprint"]
    output_fields = ["generated_files"]
    output_artifact = "交互式决策看板"

    async def run(self, state, persona_call=None):
        from app.agents.coder import run_coder
        state = await run_coder(state)
        return SkillResult(
            artifact_title=self.output_artifact,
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
