import json
from typing import Literal
from pathlib import Path

from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver

from app.core.state import BuilderState
from app.agents.registry import get_registry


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

        # For initial build, copy templates first, then write generated files on top
        if state.get("preview_url") is None:
            # Templates provide base structure (Dockerfile, package.json, src/main.tsx)
            sandbox_manager._copy_templates(project_dir)
            # Generated files overwrite/extend template files (App.tsx, components, etc.)
            src_dir = Path(project_dir) / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            for fname, content in files.items():
                file_path = src_dir / fname
                file_path.parent.mkdir(parents=True, exist_ok=True)
                file_path.write_text(content, encoding="utf-8")
            preview_url = sandbox_manager.build_and_run(
                state["project_id"], project_dir,
                data_source_path=state.get("data_source_path"),
            )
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


def build_builder_graph():
    """
    Build the builder state graph.

    Topology:
        understand → architect (normal) or error_handler (on error)
        architect → generate (normal) or error_handler (on error)
        generate → sandbox (normal) or error_handler (on error)
        sandbox → END (normal, no mod) or modify (has mod request) or error_handler (on error)
        modify → sandbox (normal) or error_handler (on error)
        error_handler → END
    """
    graph = StateGraph(BuilderState)
    registry = get_registry()

    # Add nodes — loaded from registry instead of hardcoded imports.
    # Node names stay the same for backward compatibility with the steps API,
    # but run functions come from the registry (allowing community agents).
    graph.add_node("understand", registry.get_run_fn("builtin_analyst"))
    graph.add_node("architect", registry.get_run_fn("builtin_architect"))
    graph.add_node("generate", registry.get_run_fn("builtin_coder"))
    graph.add_node("sandbox", run_sandbox_node)
    graph.add_node("modify", registry.get_run_fn("builtin_editor"))
    graph.add_node("error_handler", error_handler_node)

    graph.set_entry_point("understand")

    # Each routing function ALWAYS returns a value present in its path_map.
    # This avoids two LangGraph 0.2.45 bugs:
    #   (1) returning None (not in path_map) → KeyError at runtime
    #   (2) mixing add_edge + add_conditional_edges on the same node → InvalidUpdateError

    # understand → architect (normal) or error_handler (on error)
    def _route_understand(state: BuilderState) -> str:
        if state.get("error"):
            return "error_handler"
        return "architect"

    graph.add_conditional_edges(
        "understand",
        _route_understand,
        {"architect": "architect", "error_handler": "error_handler"},
    )

    # architect → generate (normal) or error_handler (on error)
    def _route_architect(state: BuilderState) -> str:
        if state.get("error"):
            return "error_handler"
        return "generate"

    graph.add_conditional_edges(
        "architect",
        _route_architect,
        {"generate": "generate", "error_handler": "error_handler"},
    )

    # generate → sandbox (normal) or error_handler (on error)
    def _route_generate(state: BuilderState) -> str:
        if state.get("error"):
            return "error_handler"
        return "sandbox"

    graph.add_conditional_edges(
        "generate",
        _route_generate,
        {"sandbox": "sandbox", "error_handler": "error_handler"},
    )

    # sandbox → END (normal, no mod) or modify (has mod request) or error_handler (on error)
    def _route_sandbox(state: BuilderState) -> str:
        if state.get("error"):
            return "error_handler"
        if state.get("modification_request"):
            return "modify"
        return END

    graph.add_conditional_edges(
        "sandbox",
        _route_sandbox,
        {END: END, "modify": "modify", "error_handler": "error_handler"},
    )

    # modify → sandbox (normal) or error_handler (on error)
    def _route_modify(state: BuilderState) -> str:
        if state.get("error"):
            return "error_handler"
        return "sandbox"

    graph.add_conditional_edges(
        "modify",
        _route_modify,
        {"sandbox": "sandbox", "error_handler": "error_handler"},
    )

    # error_handler → END
    graph.add_conditional_edges(
        "error_handler",
        lambda _: END,
        {END: END},
    )

    memory = MemorySaver()
    return graph.compile(checkpointer=memory)


# Singleton
_builder_graph = None

def get_graph():
    global _builder_graph
    if _builder_graph is None:
        _builder_graph = build_builder_graph()
    return _builder_graph
