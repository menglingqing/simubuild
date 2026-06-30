from app.agents.consulting import ConsultingSkill, SkillResult

class TestSkill(ConsultingSkill):
    name = "Test"
    async def run(self, state, persona_call=None):
        return SkillResult(
            artifact_title="Test Artifact",
            artifact_content="# Test",
            state=state,
        )

def test_skill_interface():
    skill = TestSkill()
    assert skill.name == "Test"
    assert skill.input_fields == []
    assert skill.output_fields == []
