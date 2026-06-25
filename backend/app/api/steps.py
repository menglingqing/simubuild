"""
Step-by-step generation API with human-in-the-loop.
Each endpoint runs ONE agent step, streams progress via SSE,
and returns the step's output document for user review.
"""
import json
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel, Field

from app.db.database import get_db, async_session
from app.core.state import make_initial_state, BuilderState
from app.services import project_service
from app.sandbox.manager import sandbox_manager

router = APIRouter(prefix="/api/projects", tags=["steps"])

STEPS = ["understand", "architect", "generate", "sandbox"]


async def _load_state(project_id: str, db: AsyncSession) -> BuilderState:
    """Reconstruct BuilderState from DB."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    project_dir = str(sandbox_manager._projects_root / project_id)

    # Load generated files from disk if they exist
    generated_files = {}
    src_dir = sandbox_manager._projects_root / project_id / "src"
    if src_dir.exists():
        for root, _, filenames in os.walk(src_dir):
            for f in filenames:
                rel = os.path.relpath(os.path.join(root, f), src_dir)
                fp = os.path.join(root, f)
                try:
                    with open(fp, "r", encoding="utf-8") as fh:
                        generated_files[rel] = fh.read()
                except Exception:
                    pass

    return {
        "project_id": project_id,
        "user_input": project.prompt,
        "messages": [],
        "requirement_spec": json.loads(project.requirement_spec) if project.requirement_spec else None,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "generated_files": generated_files or None,
        "modification_request": None,
        "modified_files": None,
        "status": project.status,
        "current_node": "",
        "preview_url": project.preview_url,
        "project_dir": project_dir,
        "error": None,
        "iteration_count": 0,
        "log_messages": [],
    }


async def _save_state(state: BuilderState, db: AsyncSession) -> None:
    """Persist agent outputs to DB."""
    await project_service.update_project_status(
        project_id=state["project_id"],
        status=state["status"],
        preview_url=state.get("preview_url"),
        preview_port=None,
        requirement_spec=json.dumps(state["requirement_spec"], ensure_ascii=False) if state.get("requirement_spec") else None,
        page_blueprint=json.dumps(state["page_blueprint"], ensure_ascii=False) if state.get("page_blueprint") else None,
        db=db,
    )


def _step_sse(step: str, run_fn, state: BuilderState) -> EventSourceResponse:
    """Run one agent step and stream progress + final document via SSE."""
    async def generator():
        # Emit working status
        yield {
            "event": "working",
            "data": json.dumps({"step": step, "message": f"正在执行: {step}"}, ensure_ascii=False),
        }

        # Run the agent (catch any unhandled exceptions)
        try:
            result = await run_fn(state)
        except Exception as e:
            yield {
                "event": "error",
                "data": json.dumps({"message": f"执行失败: {str(e)}"}, ensure_ascii=False),
            }
            return

        if result.get("error"):
            yield {
                "event": "error",
                "data": json.dumps({"message": result["error"]}, ensure_ascii=False),
            }
            return

        # Extract output document based on step
        doc = None
        if step == "understand":
            doc = result.get("requirement_spec")
        elif step == "architect":
            doc = result.get("page_blueprint")
        elif step == "generate":
            files = result.get("generated_files", {})
            doc = {
                "file_count": len(files),
                "files": sorted(files.keys()),
                "preview": {k: v[:200] for k, v in list(files.items())[:3]},
            }
        elif step == "sandbox":
            doc = {"preview_url": result.get("preview_url")}

        yield {
            "event": "done",
            "data": json.dumps({"step": step, "output": doc}, ensure_ascii=False),
        }

    return EventSourceResponse(generator())


# ── Step endpoints ──────────────────────────────────────────────

@router.get("/{project_id}/steps/understand")
async def step_understand(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Analyst agent, return requirement spec for review."""
    from app.agents.analyst import run_analyst

    state = await _load_state(project_id, db)

    async def run_and_save(s: BuilderState) -> BuilderState:
        result = await run_analyst(s)
        async with async_session() as sdb:
            await _save_state(result, sdb)
        return result

    return _step_sse("understand", run_and_save, state)


@router.get("/{project_id}/steps/architect")
async def step_architect(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Architect agent, return page blueprint for review."""
    from app.agents.architect import run_architect

    state = await _load_state(project_id, db)
    if not state.get("requirement_spec"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先完成需求分析"})

    async def run_and_save(s: BuilderState) -> BuilderState:
        result = await run_architect(s)
        async with async_session() as sdb:
            await _save_state(result, sdb)
        return result

    return _step_sse("architect", run_and_save, state)


@router.get("/{project_id}/steps/generate")
async def step_generate(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Coder agent, return list of generated files for review."""
    from app.agents.coder import run_coder

    state = await _load_state(project_id, db)
    if not state.get("page_blueprint"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先完成页面架构"})

    async def run_and_save(s: BuilderState) -> BuilderState:
        result = await run_coder(s)
        # Write files to disk so we can show them
        if result.get("generated_files"):
            src_dir = Path(s["project_dir"]) / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            for fname, content in result["generated_files"].items():
                fp = src_dir / fname
                fp.parent.mkdir(parents=True, exist_ok=True)
                fp.write_text(content, encoding="utf-8")
        async with async_session() as sdb:
            await _save_state(result, sdb)
        return result

    return _step_sse("generate", run_and_save, state)


@router.get("/{project_id}/steps/sandbox")
async def step_sandbox(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run sandbox — copy templates, write files, build Docker, return preview URL."""
    from app.agents.graph import run_sandbox_node

    state = await _load_state(project_id, db)
    if not state.get("generated_files"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先生成代码"})

    async def run_and_save(s: BuilderState) -> BuilderState:
        # Copy templates first
        sandbox_manager._copy_templates(s["project_dir"])
        # Write generated files on top
        src_dir = Path(s["project_dir"]) / "src"
        src_dir.mkdir(parents=True, exist_ok=True)
        for fname, content in (s.get("generated_files") or {}).items():
            fp = src_dir / fname
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text(content, encoding="utf-8")
        # Run sandbox
        result = await run_sandbox_node(s)
        async with async_session() as sdb:
            await _save_state(result, sdb)
        return result

    return _step_sse("sandbox", run_and_save, state)


# ── Back / Modify actions ───────────────────────────────────────

class StepFeedback(BaseModel):
    action: str = Field(..., pattern="^(confirm|back)$")
    feedback: str = Field(default="", max_length=2000)


@router.post("/{project_id}/steps/back")
async def step_back(project_id: str, req: StepFeedback, db: AsyncSession = Depends(get_db)):
    """User wants to go back a step with feedback. Returns which step to redo."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    # Save the feedback as conversation
    await project_service.add_conversation(project_id, "user", req.feedback, db)

    # Clear outputs from the current step and subsequent steps so they re-run
    status = project.status

    if status in ("running", "done") or status == "sandbox":
        # Go back to generate
        project.page_blueprint = None
        project.preview_url = None
        project.status = "architecting"
        back_to = "generate"
    elif status == "generate":
        # Go back to architect
        project.requirement_spec = None
        project.status = "analyzing"
        back_to = "architect"
    elif status in ("architecting", "architect"):
        # Go back to understand
        project.status = "created"
        back_to = "understand"
    else:
        back_to = "understand"

    # Store feedback for the re-run step to use
    await db.commit()

    return {"back_to": back_to, "feedback": req.feedback}
