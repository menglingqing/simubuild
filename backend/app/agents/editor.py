import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response

SYSTEM_PROMPT = """你是一个资深的前端工程师。用户看了页面预览后提出修改意见。你需要精准定位要修改的文件，并只修改必要的部分。

输出格式 —— 返回一个 JSON:

{
  "analysis": "对修改需求的理解，一句话",
  "changes": {
    "components/ProductCard.tsx": "修改后的完整文件内容",
    "App.tsx": "修改后的完整文件内容"
  }
}

修改原则：
1. 只输出确实需要修改的文件，不需要改的文件不要列出来
2. 每个文件输出完整的修改后内容，不要 diff
3. 保持代码风格一致
4. 如果用户的修改意见模糊，选择最合理的理解
5. 不要破坏已有的组件结构
6. 只返回 JSON，不要额外解释
"""


async def run_editor(state: BuilderState) -> BuilderState:
    state["current_node"] = "modify"
    state["status"] = "modifying"
    state["iteration_count"] = state.get("iteration_count", 0) + 1
    state["log_messages"] = state.get("log_messages", []) + ["Editor: 开始分析修改意见..."]

    if state.get("error"):
        return state

    try:
        modification = state.get("modification_request", "")
        existing_files = state.get("generated_files", {})
        file_list = "\n".join([f"- {path}" for path in existing_files.keys()])

        user_prompt = f"""当前项目文件列表:
{file_list}

用户修改意见:
{modification}

以下是需要参考的现有文件内容:
"""
        for fname, content in list(existing_files.items())[:10]:  # Limit context
            user_prompt += f"\n=== {fname} ===\n{content[:3000]}\n"

        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=user_prompt, temperature=0.3)
        edit_result = parse_json_response(raw)

        changes = edit_result.get("changes", {})
        state["modified_files"] = changes

        # Apply changes to generated_files
        for fname, new_content in changes.items():
            state["generated_files"][fname] = new_content

        state["log_messages"] = state.get("log_messages", []) + [
            f"Editor: 修改了 {len(changes)} 个文件: {', '.join(changes.keys())}"
        ]
        state["modification_request"] = None  # Clear for next round
        state["messages"] = state.get("messages", []) + [
            {"role": "agent", "content": f"已根据你的意见修改了 {len(changes)} 个文件"}
        ]
    except Exception as e:
        state["error"] = f"代码修改失败: {e}"
        state["status"] = "error"

    return state
