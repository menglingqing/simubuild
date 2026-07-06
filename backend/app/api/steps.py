"""
Step-by-step generation API with human-in-the-loop.
Each endpoint runs ONE agent step, streams progress via SSE,
and returns the step's output document for user review.
"""
import json
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
try:
    from fastapi import Query
except ImportError:  # pragma: no cover - supports lightweight test stubs.
    def Query(default=None, **_kwargs):
        return default
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel, Field

from app.db.database import get_db, async_session
from app.core.state import make_initial_state, BuilderState
from app.services import project_service
from app.sandbox.manager import sandbox_manager

router = APIRouter(prefix="/api/projects", tags=["steps"])

STEPS = ["understand", "architect", "generate", "sandbox"]


def _build_research_context(state: BuilderState) -> dict:
    requirement_spec = state.get("requirement_spec") or {}
    harness = requirement_spec.get("_consulting_harness") or {}
    merchandise_scope = requirement_spec.get("merchandise_scope") or {}
    customer_scene = requirement_spec.get("target_customer_scene") or {}

    context = {
        "intent": harness.get("intent") or requirement_spec.get("intent") or "new_product_opportunity",
        "user_input": state.get("user_input") or requirement_spec.get("planning_decision") or "",
    }
    category = (
        requirement_spec.get("category")
        or merchandise_scope.get("category")
        or merchandise_scope.get("product_range")
    )
    if category:
        context["category"] = category
    target_customer = (
        requirement_spec.get("target_customer")
        or requirement_spec.get("target_user")
        or customer_scene.get("target_customer")
    )
    if target_customer:
        context["target_customer"] = target_customer
    return context


def _get_harness_step_for_skill(requirement_spec: dict, step_id: str | None, skill_name: str) -> dict | None:
    if not step_id:
        return None
    harness = (requirement_spec or {}).get("_consulting_harness") or {}
    for step in harness.get("steps") or []:
        if step.get("id") != step_id:
            continue
        if step.get("skillName") != skill_name:
            raise ValueError(f"step_id {step_id} does not belong to skill {skill_name}")
        return step
    raise ValueError(f"step_id {step_id} was not found in consulting harness")


def _mark_harness_step(requirement_spec: dict, step_id: str | None, status: str, artifact: dict | None = None) -> dict | None:
    if not step_id:
        return None
    harness = (requirement_spec or {}).get("_consulting_harness") or {}
    for step in harness.get("steps") or []:
        if step.get("id") != step_id:
            continue
        step["status"] = status
        if artifact:
            if artifact.get("title"):
                step["artifactTitle"] = artifact["title"]
            if artifact.get("type"):
                step["artifactType"] = artifact["type"]
        requirement_spec["_consulting_harness"] = harness
        return step
    return None


async def _attach_business_data_context(state: BuilderState, db: AsyncSession) -> BuilderState:
    if not hasattr(project_service, "get_project"):
        return state
    project = await project_service.get_project(state["project_id"], db)
    if not project or not project.data_source_id:
        return state
    requirement_spec = state.get("requirement_spec") or {}
    try:
        from app.data_context.service import dataset_to_context
        from app.db.models import Dataset, DatasetTable, DataSource as DsModel
        from sqlalchemy import select as sa_select

        dataset_result = await db.execute(sa_select(Dataset).where(Dataset.id == project.data_source_id))
        dataset = dataset_result.scalar_one_or_none()
        if dataset:
            table_result = await db.execute(sa_select(DatasetTable).where(DatasetTable.dataset_id == dataset.id))
            tables = table_result.scalars().all()
            requirement_spec["business_data_context"] = dataset_to_context(dataset, tables)
            state["requirement_spec"] = requirement_spec
            return state

        ds_result = await db.execute(sa_select(DsModel).where(DsModel.id == project.data_source_id))
        ds = ds_result.scalar_one_or_none()
        if ds:
            requirement_spec["data_source"] = {
                "id": ds.id,
                "name": ds.name,
                "filename": ds.original_filename,
                "file_path": ds.file_path,
                "columns": [c["name"] for c in (json.loads(ds.columns_json) if ds.columns_json else [])],
                "row_count": ds.row_count,
            }
            requirement_spec["use_real_data"] = True
            state["requirement_spec"] = requirement_spec
    except Exception:
        return state
    return state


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

    requirement_spec = json.loads(project.requirement_spec) if project.requirement_spec else None

    return {
        "project_id": project_id,
        "user_input": project.prompt,
        "messages": [],
        "requirement_spec": requirement_spec,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "generated_files": generated_files or None,
        "modification_request": requirement_spec.get("_latest_feedback") if requirement_spec else None,
        "modified_files": None,
        "status": project.status,
        "current_node": "",
        "preview_url": project.preview_url,
        "project_dir": project_dir,
        "error": None,
        "iteration_count": 0,
        "log_messages": [],
        "active_agents": None,
        "feedback_chain": [],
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


async def _run_step(step: str, run_fn, state: BuilderState) -> dict:
    """Run one agent step, save to DB, return output document."""
    try:
        result = await run_fn(state)
    except Exception as e:
        return {"error": f"执行失败: {str(e)}"}

    if result.get("error"):
        return {"error": result["error"]}

    # Extract output document
    if step == "understand":
        doc = result.get("requirement_spec")
    elif step == "architect":
        doc = result.get("page_blueprint")
    elif step == "generate":
        files = result.get("generated_files", {})
        doc = {"file_count": len(files), "files": sorted(files.keys())}
    elif step == "sandbox":
        doc = {"preview_url": result.get("preview_url")}
    else:
        doc = None

    return {"step": step, "output": doc}


# ── Step endpoints ──────────────────────────────────────────────

@router.get("/{project_id}/steps/understand")
async def step_understand(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Analyst agent with subagent progress, return via SSE."""
    from app.agents.analyst import run_analyst

    state = await _load_state(project_id, db)

    # Collect progress events into a list; the generator yields them all at once.
    # SSE client receives them as they are yielded.
    progress_events = []

    async def on_progress(persona_type: str, completed: int, total: int):
        progress_events.append({
            "event": "subagent_progress",
            "persona": persona_type,
            "completed": completed,
            "total": total,
        })

    # Check if project has a data source
    project = await project_service.get_project(project_id, db)
    from app.db.models import DataSource as DsModel
    from sqlalchemy import select as sa_select

    ds_info = None
    if project and project.data_source_id:
        ds_result = await db.execute(sa_select(DsModel).where(DsModel.id == project.data_source_id))
        ds = ds_result.scalar_one_or_none()
        if ds:
            ds_info = {
                "id": ds.id,
                "name": ds.name,
                "filename": ds.original_filename,
                "file_path": ds.file_path,
                "columns": [c["name"] for c in (json.loads(ds.columns_json) if ds.columns_json else [])],
                "row_count": ds.row_count,
            }

    async def generator():
        import asyncio

        # Yield initial working event
        yield {
            "event": "working",
            "data": json.dumps({"step": "understand", "message": "需求分析专家: 正在分析需求..."}, ensure_ascii=False),
        }

        # Run analyst in background, yield heartbeats to keep SSE alive
        analyst_task = asyncio.ensure_future(
            run_analyst(state, on_subagent_progress=on_progress)
        )

        while not analyst_task.done():
            await asyncio.sleep(1)
            while progress_events:
                evt = progress_events.pop(0)
                yield {"event": evt["event"], "data": json.dumps(evt, ensure_ascii=False)}
            yield {"event": "heartbeat", "data": json.dumps({"step": "understand"}, ensure_ascii=False)}

        while progress_events:
            evt = progress_events.pop(0)
            yield {"event": evt["event"], "data": json.dumps(evt, ensure_ascii=False)}

        try:
            result = analyst_task.result()
        except Exception as e:
            yield {"event": "error", "data": json.dumps({"message": f"需求分析失败: {str(e)}"}, ensure_ascii=False)}
            return

        # Inject data source info into requirement_spec
        if ds_info and result.get("requirement_spec"):
            result["requirement_spec"]["data_source"] = ds_info
            result["requirement_spec"]["use_real_data"] = True

        # Save to DB
        async with async_session() as sdb:
            await _save_state(result, sdb)

        if result.get("error"):
            yield {
                "event": "error",
                "data": json.dumps({"message": result["error"]}, ensure_ascii=False),
            }
        else:
            doc = result.get("requirement_spec")
            yield {
                "event": "done",
                "data": json.dumps({"step": "understand", "output": doc}, ensure_ascii=False),
            }

    return EventSourceResponse(generator())


async def _run_step_with_save(step: str, run_fn, state, on_progress=None) -> dict:
    """Run an agent step, save to DB, return result dict."""
    try:
        if on_progress:
            result = await run_fn(state, on_subagent_progress=on_progress)
        else:
            result = await run_fn(state)
        async with async_session() as sdb:
            await _save_state(result, sdb)
    except Exception as e:
        return {"error": f"执行失败: {str(e)}"}

    if result.get("error"):
        return {"error": result["error"]}

    if step == "understand":
        doc = result.get("requirement_spec")
    elif step == "architect":
        doc = result.get("page_blueprint")
    elif step == "generate":
        files = result.get("generated_files", {})
        doc = {"file_count": len(files), "files": sorted(files.keys())}
    elif step == "sandbox":
        doc = {"preview_url": result.get("preview_url")}
    else:
        doc = None

    return {"step": step, "output": doc, "error": None}


@router.get("/{project_id}/steps/architect")
async def step_architect(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Architect agent, return page blueprint for review."""
    from app.agents.architect import run_architect
    state = await _load_state(project_id, db)
    if not state.get("requirement_spec"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先完成需求分析"})

    async def run_and_save(s):
        r = await run_architect(s)
        async with async_session() as sdb:
            await _save_state(r, sdb)
        return r

    return await _run_step("architect", run_and_save, state)


@router.get("/{project_id}/steps/generate")
async def step_generate(project_id: str, db: AsyncSession = Depends(get_db)):
    """Run Coder agent, return list of generated files for review."""
    from app.agents.coder import run_coder
    state = await _load_state(project_id, db)
    if not state.get("page_blueprint"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先完成页面架构"})

    async def run_and_save(s):
        r = await run_coder(s)
        if r.get("generated_files"):
            src_dir = Path(s["project_dir"]) / "src"
            src_dir.mkdir(parents=True, exist_ok=True)
            for fname, content in r["generated_files"].items():
                fp = src_dir / fname
                fp.parent.mkdir(parents=True, exist_ok=True)
                fp.write_text(content, encoding="utf-8")
        async with async_session() as sdb:
            await _save_state(r, sdb)
        return r

    return await _run_step("generate", run_and_save, state)


@router.get("/{project_id}/steps/sandbox")
async def step_sandbox(project_id: str, db: AsyncSession = Depends(get_db)):
    """Write generated HTML to static dir and return preview URL. No Docker needed."""
    import shutil

    state = await _load_state(project_id, db)
    if not state.get("generated_files"):
        raise HTTPException(status_code=400, detail={"code": "NEEDS_PRIOR_STEP", "message": "请先生成代码"})

    # Write HTML to static preview directory
    preview_dir = Path.home() / "simubuild" / "previews" / project_id
    preview_dir.mkdir(parents=True, exist_ok=True)

    try:
        for fname, content in state["generated_files"].items():
            fp = preview_dir / fname
            fp.parent.mkdir(parents=True, exist_ok=True)
            fp.write_text(content, encoding="utf-8")

        # Copy CSV if data source exists
        project = await project_service.get_project(project_id, db)
        if project and project.data_source_id:
            from app.db.models import DataSource as DsModel
            from sqlalchemy import select as sa_select
            ds_result = await db.execute(sa_select(DsModel).where(DsModel.id == project.data_source_id))
            ds = ds_result.scalar_one_or_none()
            if ds and Path(ds.file_path).exists():
                shutil.copy2(ds.file_path, preview_dir / "data.csv")
    except Exception as e:
        return {"error": f"文件写入失败: {str(e)}"}

    preview_url = f"http://localhost:8001/preview/{project_id}/index.html"

    # Update project status
    state["preview_url"] = preview_url
    state["status"] = "done"
    async with async_session() as sdb:
        await _save_state(state, sdb)

    # Save generated HTML to requirement_spec for persistence
    if state.get("requirement_spec") and state.get("generated_files", {}).get("index.html"):
        state["requirement_spec"]["_artifacts_html"] = state["generated_files"]["index.html"]
        async with async_session() as sdb:
            await _save_state(state, sdb)

    return {"step": "sandbox", "output": {"preview_url": preview_url}}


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


# ── Skill dispatch endpoints ──────────────────────────────────────


class EngageRequest(BaseModel):
    prompt: str = Field(default="", min_length=0, max_length=5000)


@router.post("/{project_id}/engage")
async def engage_consultant(project_id: str, req: EngageRequest, db: AsyncSession = Depends(get_db)):
    """AI consultant plans the engagement. Returns dynamic steps and legacy plan."""
    from app.agents.skills import plan_engagement_detail
    from app.agents.harness import init_harness_state

    prompt = req.prompt
    project = await project_service.get_project(project_id, db)
    if not prompt and project:
        prompt = project.prompt

    engagement = await plan_engagement_detail(prompt)
    legacy_plan = [step["skillName"] for step in engagement["steps"]]

    if project:
        existing_spec = json.loads(project.requirement_spec) if project.requirement_spec else {}
        state_spec = init_harness_state(existing_spec, engagement)
        await project_service.update_project_status(
            project_id=project_id,
            status=project.status,
            preview_url=project.preview_url,
            preview_port=None,
            requirement_spec=json.dumps(state_spec, ensure_ascii=False),
            page_blueprint=project.page_blueprint,
            db=db,
        )

    return {
        "plan": legacy_plan,
        "steps": engagement["steps"],
        "intent": engagement["intent"],
        "plan_id": engagement["plan_id"],
        "plan_title": engagement["plan_title"],
        "project_id": project_id,
    }


@router.get("/{project_id}/skills/{skill_name}")
async def run_skill(
    project_id: str,
    skill_name: str,
    step_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    """Execute one consulting skill. Returns artifact content."""
    from app.agents.skills import get_skill

    skill = get_skill(skill_name)
    if not skill:
        raise HTTPException(status_code=404, detail={"message": f"Skill not found: {skill_name}"})

    state = await _load_state(project_id, db)
    state = await _attach_business_data_context(state, db)
    try:
        expected_step = _get_harness_step_for_skill(state.get("requirement_spec") or {}, step_id, skill_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"message": str(exc)}) from exc
    if expected_step:
        req = state.get("requirement_spec") or {}
        _mark_harness_step(req, expected_step.get("id"), "running")
        state["requirement_spec"] = req
        async with async_session() as sdb:
            await _save_state(state, sdb)

    async def persona_call(questions: list[str]) -> list[dict]:
        from app.agents.customer_source import DemoCustomerSource

        interviews, research_events = await DemoCustomerSource().interview_customers(
            _build_research_context(state),
            questions,
        )
        requirement_spec = state.get("requirement_spec") or {}
        harness = requirement_spec.get("_consulting_harness")
        if isinstance(harness, dict):
            harness["research_events"] = [
                *(harness.get("research_events") or []),
                *research_events,
            ]
            harness["customer_sample"] = [
                interview.get("persona_profile", {})
                for interview in interviews
                if interview.get("persona_profile")
            ]
        return interviews

    try:
        result = await skill.run(state, persona_call=persona_call)
    except Exception as exc:
        if expected_step:
            req = state.get("requirement_spec") or {}
            _mark_harness_step(req, expected_step.get("id"), "error")
            state["requirement_spec"] = req
            async with async_session() as sdb:
                await _save_state(state, sdb)
        raise HTTPException(status_code=500, detail={"message": f"{skill_name} failed: {str(exc)}"}) from exc

    # Persist artifact + messages for history restoration
    if result.state.get("requirement_spec") and result.artifact_content:
        req = result.state["requirement_spec"]
        req[f"_artifact_{skill_name}"] = {
            "title": result.artifact_title,
            "content": result.artifact_content,
            "type": result.artifact_type,
        }
        req["_messages"] = result.state.get("log_messages", [])
    step_payload = None
    req = result.state.get("requirement_spec") or {}
    harness = req.get("_consulting_harness", {})
    if expected_step and harness.get("steps"):
        step_payload = _mark_harness_step(req, expected_step.get("id"), "done", {
            "title": result.artifact_title,
            "type": result.artifact_type,
        })
        req["_consulting_harness"] = harness
        result.state["requirement_spec"] = req
    if skill_name == "Recommendation" and result.artifact_content:
        result.state["status"] = "done"
    async with async_session() as sdb:
        await _save_state(result.state, sdb)
        await project_service.add_conversation(
            project_id,
            "agent",
            f"{skill_name}:{result.artifact_title}",
            sdb,
        )

    return {
        "skill": skill_name,
        "step": step_payload,
        "artifact_title": result.artifact_title,
        "artifact_content": result.artifact_content,
        "artifact_type": result.artifact_type,
        "research_events": (result.state.get("requirement_spec") or {}).get("_consulting_harness", {}).get("research_events", []) if skill_name == "Discovery" else [],
    }
