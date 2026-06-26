from typing import TypedDict, Optional, List, Annotated
from operator import add


class BuilderState(TypedDict):
    project_id: str
    user_input: str
    messages: Annotated[List[dict], add]

    # Agent 1 output
    requirement_spec: Optional[dict]

    # Agent 2 output
    page_blueprint: Optional[dict]

    # Agent 3 output
    generated_files: Optional[dict]     # {filename: content}

    # Agent 4
    modification_request: Optional[str]
    modified_files: Optional[dict]      # {filename: modified_content}

    # Flow control
    status: str
    current_node: str
    preview_url: Optional[str]
    project_dir: Optional[str]
    error: Optional[str]
    iteration_count: int
    log_messages: Annotated[List[str], add]

    # ── Ecosystem: dynamic Agent pipeline ──
    # The sequence of agent IDs that form this project's pipeline.
    # Default: the 4 built-in agents. Users can swap in community agents.
    active_agents: Optional[list[str]]

    # ── Ecosystem: cross-Agent feedback chain ──
    # Downstream agents can leave feedback for upstream agents,
    # accumulating training data for prompt improvement over time.
    feedback_chain: Optional[list[dict]]


def make_initial_state(
    project_id: str,
    user_input: str,
    project_dir: str,
    active_agents: list[str] | None = None,
) -> BuilderState:
    return BuilderState(
        project_id=project_id,
        user_input=user_input,
        messages=[{"role": "user", "content": user_input}],
        requirement_spec=None,
        page_blueprint=None,
        generated_files=None,
        modification_request=None,
        modified_files=None,
        status="analyzing",
        current_node="understand",
        preview_url=None,
        project_dir=project_dir,
        error=None,
        iteration_count=0,
        log_messages=[f"Created project {project_id}"],
        active_agents=active_agents or [
            "builtin_analyst",
            "builtin_architect",
            "builtin_coder",
            "builtin_editor",
        ],
        feedback_chain=[],
    )


STEP_LABELS = {
    "understand": "正在分析你的业务需求...",
    "architect": "正在规划页面结构...",
    "generate": "正在生成页面代码...",
    "sandbox": "正在启动预览容器...",
    "modify": "正在根据反馈修改代码...",
    "human_feedback": "等待你的反馈...",
    "done": "生成完成",
    "error_handler": "处理异常...",
}
