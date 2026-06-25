import json
from typing import Literal
from pathlib import Path

from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver

from app.core.state import BuilderState
from app.agents.analyst import run_analyst
from app.agents.architect import run_architect
from app.agents.coder import run_coder
from app.agents.editor import run_editor


async def run_sandbox_node(state: BuilderState) -> BuilderState:
    """Write generated files to disk, build Docker, return preview URL."""
    state["current_node"] = "sandbox"
    state["status"] = "running"
    state["log_messages"] = state.get("log_messages", []) + ["Sandbox: 准备启动预览..."]

    if state.get("error"):
        return state

    try:
        from app.sandbox.manager import sandbox_manager

        project_dir = state["project_dir"]
        files = state.get("generated_files", {})
        if not files:
            state["error"] = "没有生成的文件可预览"
            state["status"] = "error"
            return state

        state["log_messages"] = state.get("log_messages", []) + [
            f"Sandbox: 写入 {len(files)} 个文件到 {project_dir}"
        ]

        # For initial build, use build_and_run; for subsequent, use hot_update
        if state.get("preview_url") is None:
            preview_url = sandbox_manager.build_and_run(state["project_id"], project_dir)
        else:
            # Hot update: just write modified files, Vite HMR handles the rest
            for fname, content in files.items():
                sandbox_manager.hot_update(state["project_id"], fname, content)
            preview_url = state["preview_url"]

        state["preview_url"] = preview_url
        state["status"] = "done"
        state["log_messages"] = state.get("log_messages", []) + [
            f"Sandbox: 预览就绪 -> {preview_url}"
        ]
    except Exception as e:
        state["error"] = f"沙箱启动失败: {e}"
        state["status"] = "error"

    return state


async def error_handler_node(state: BuilderState) -> BuilderState:
    """Handle errors from any node."""
    state["current_node"] = "error_handler"
    state["log_messages"] = state.get("log_messages", []) + [
        f"Error: {state.get('error', 'Unknown error')}"
    ]
    return state


def decide_after_error(state: BuilderState) -> Literal["retry", "__end__"]:
    """Decide whether to retry or end after an error."""
    error_msg = state.get("error", "")
    # Retry on timeout errors
    if "timeout" in error_msg.lower():
        state["log_messages"] = state.get("log_messages", []) + ["正在重试..."]
        return "retry"
    return "__end__"


def decide_after_feedback(state: BuilderState) -> Literal["modify", "__end__"]:
    """Route based on whether user wants modifications."""
    if state.get("modification_request"):
        return "modify"
    return "__end__"


def build_builder_graph():
    graph = StateGraph(BuilderState)

    # Add nodes
    graph.add_node("understand", run_analyst)
    graph.add_node("architect", run_architect)
    graph.add_node("generate", run_coder)
    graph.add_node("sandbox", run_sandbox_node)
    graph.add_node("modify", run_editor)
    graph.add_node("error_handler", error_handler_node)

    # Happy path
    graph.set_entry_point("understand")
    graph.add_edge("understand", "architect")
    graph.add_edge("architect", "generate")
    graph.add_edge("generate", "sandbox")
    # sandbox routes to modify (if feedback) or END
    graph.add_conditional_edges(
        "sandbox",
        decide_after_feedback,
        {"modify": "modify", "__end__": END}
    )
    graph.add_edge("modify", "sandbox")

    # Error handling conditional edges -- check after each agent node
    def _make_error_router():
        def _route(state: BuilderState) -> Literal["error_handler", None]:
            if state.get("error"):
                return "error_handler"
            return None
        return _route

    for node in ["understand", "architect", "generate", "sandbox", "modify"]:
        graph.add_conditional_edges(
            node,
            _make_error_router(),
            {"error_handler": "error_handler"},
        )

    graph.add_edge("error_handler", END)

    memory = MemorySaver()
    return graph.compile(checkpointer=memory)


# Singleton
_builder_graph = None

def get_graph():
    global _builder_graph
    if _builder_graph is None:
        _builder_graph = build_builder_graph()
    return _builder_graph
