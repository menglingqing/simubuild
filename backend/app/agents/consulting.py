from dataclasses import dataclass
from typing import Callable, Awaitable, Optional
from app.core.state import BuilderState


@dataclass
class SkillResult:
    artifact_title: str
    artifact_content: str        # Markdown or HTML content
    state: BuilderState
    artifact_type: str = "markdown"


class ConsultingSkill:
    name: str = ""
    description: str = ""
    input_fields: list[str] = []
    output_fields: list[str] = []
    output_artifact: str = ""

    async def run(
        self,
        state: BuilderState,
        persona_call: Optional[Callable[[list[str]], Awaitable[list[dict]]]] = None,
    ) -> SkillResult:
        raise NotImplementedError
