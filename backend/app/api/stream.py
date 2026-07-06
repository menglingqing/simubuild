import json
import os
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel, Field

from app.db.database import get_db, async_session
from app.core.state import make_initial_state
from app.services import project_service
from app.agents.graph import get_graph
from app.sandbox.manager import sandbox_manager

router = APIRouter(prefix="/api/projects", tags=["stream"])


class ModifyRequest(BaseModel):
    feedback: str = Field(..., min_length=2, max_length=6000)


@router.get("/{project_id}/stream")
async def stream_generation(project_id: str, db: AsyncSession = Depends(get_db)):
    """Initial generation: runs the full 4-agent pipeline, streams progress via SSE."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    project_dir = str(sandbox_manager._projects_root / project_id)

    async def event_generator():
        # Create a fresh DB session — the one from Depends expires when
        # EventSourceResponse is returned, before the generator starts.
        graph = get_graph()
        state = make_initial_state(project_id, project.prompt, project_dir)
        config = {"configurable": {"thread_id": project_id}}

        async with async_session() as sse_db:
            try:
                async for event in graph.astream(state, config, stream_mode="values"):
                    current_node = event.get("current_node", "")
                    status = event.get("status", "")
                    log_messages = event.get("log_messages", [])

                    yield {
                        "event": "status",
                        "data": json.dumps({
                            "node": current_node,
                            "status": status,
                            "logs": log_messages[-3:],
                            "preview_url": event.get("preview_url"),
                            "error": event.get("error"),
                        }, ensure_ascii=False),
                    }

                    await project_service.update_project_status(
                        project_id=project_id,
                        status=status,
                        preview_url=event.get("preview_url"),
                        requirement_spec=json.dumps(event.get("requirement_spec"), ensure_ascii=False) if event.get("requirement_spec") else None,
                        page_blueprint=json.dumps(event.get("page_blueprint"), ensure_ascii=False) if event.get("page_blueprint") else None,
                        db=sse_db,
                    )

                    if status == "done":
                        yield {
                            "event": "done",
                            "data": json.dumps({"preview_url": event.get("preview_url"), "project_id": project_id}),
                        }
                    elif status == "error":
                        yield {
                            "event": "error",
                            "data": json.dumps({"message": event.get("error", "Unknown error")}),
                        }
                        break
            except Exception as e:
                yield {"event": "error", "data": json.dumps({"message": str(e)})}

    return EventSourceResponse(event_generator())


@router.post("/{project_id}/modify")
async def modify_project(project_id: str, req: ModifyRequest, db: AsyncSession = Depends(get_db)):
    """Handle a modification request: load existing code, run Editor agent, update sandbox."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    await project_service.add_conversation(project_id, "user", req.feedback, db)

    project_dir = str(sandbox_manager._projects_root / project_id)

    # Load existing generated files from disk
    generated_files = {}
    src_dir = sandbox_manager._projects_root / project_id / "src"
    if src_dir.exists():
        for root, _, filenames in os.walk(src_dir):
            for f in filenames:
                rel = os.path.relpath(os.path.join(root, f), src_dir)
                filepath = os.path.join(root, f)
                try:
                    with open(filepath, 'r', encoding='utf-8') as fh:
                        generated_files[rel] = fh.read()
                except Exception:
                    pass

    requirement_spec = json.loads(project.requirement_spec) if project.requirement_spec else None
    if requirement_spec is not None:
        feedback_history = requirement_spec.get("_feedback_history", [])
        feedback_history.append(req.feedback)
        requirement_spec["_feedback_history"] = feedback_history[-20:]
        requirement_spec["_latest_feedback"] = req.feedback

    # Build state for modify flow
    from app.core.state import BuilderState
    state: BuilderState = {
        "project_id": project_id,
        "user_input": project.prompt,
        "messages": [{"role": "user", "content": req.feedback}],
        "requirement_spec": requirement_spec,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "generated_files": generated_files,
        "modification_request": req.feedback,
        "modified_files": None,
        "status": "modifying",
        "current_node": "modify",
        "preview_url": project.preview_url,
        "project_dir": project_dir,
        "error": None,
        "iteration_count": 0,
        "log_messages": [],
        "active_agents": None,
        "feedback_chain": [],
    }

    # Run Editor agent then sandbox update synchronously
    from app.agents.editor import run_editor
    from app.agents.graph import run_sandbox_node

    try:
        state = await run_editor(state)
        if not state.get("error"):
            state = await run_sandbox_node(state)

        await project_service.update_project_status(
            project_id=project_id,
            status=state.get("status", "done"),
            preview_url=state.get("preview_url"),
            requirement_spec=json.dumps(state["requirement_spec"], ensure_ascii=False) if state.get("requirement_spec") else None,
            db=db,
        )

        return {
            "status": state.get("status", "done"),
            "preview_url": state.get("preview_url"),
            "error": state.get("error"),
        }
    except Exception as e:
        return {"status": "error", "error": str(e)}


@router.get("/{project_id}/preview")
async def get_preview(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project or not project.preview_url:
        raise HTTPException(status_code=404, detail={"code": "NOT_READY", "message": "预览尚未就绪"})
    return {"preview_url": project.preview_url}


@router.get("/{project_id}/files")
async def list_files(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    project_src = sandbox_manager._projects_root / project_id / "src"
    files = []
    if project_src.exists():
        for root, _, filenames in os.walk(project_src):
            for f in filenames:
                rel = os.path.relpath(os.path.join(root, f), project_src)
                files.append(rel)
    return {"files": files}
