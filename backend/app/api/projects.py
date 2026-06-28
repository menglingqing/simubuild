import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, ConfigDict

from app.db.database import get_db
from app.services import project_service

router = APIRouter(prefix="/api/projects", tags=["projects"])


class CreateProjectRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    prompt: str = Field(..., min_length=5, max_length=5000)
    data_source_id: Optional[str] = None
    simu_plan_id: Optional[str] = None
    simu_plan_name: Optional[str] = None
    simu_concurrency: Optional[int] = None
    simu_sample_size: Optional[int] = None
    simu_interview_depth: Optional[str] = None
    persona_pool_ids: list[str] = Field(default_factory=list)
    persona_pool_names: list[str] = Field(default_factory=list)


class ProjectResponse(BaseModel):
    id: str
    name: str
    prompt: str
    status: str
    preview_url: str | None = None
    created_at: str
    updated_at: str


@router.post("", status_code=202)
async def create_project(req: CreateProjectRequest, db: AsyncSession = Depends(get_db)):
    ds_id = req.data_source_id
    print(f"[CREATE] prompt={req.prompt[:40]}... ds_id={ds_id}")
    enriched_prompt = _append_simu_research_config(req)
    project = await project_service.create_project(enriched_prompt, db, data_source_id=ds_id)
    print(f"[CREATE] stored ds_id={project.data_source_id}")
    return {
        "project_id": project.id,
        "name": project.name,
        "status": "created",
    }


def _append_simu_research_config(req: CreateProjectRequest) -> str:
    if not req.simu_plan_id and not req.persona_pool_ids:
        return req.prompt

    config = {
        "simu_plan": {
            "id": req.simu_plan_id,
            "name": req.simu_plan_name,
            "concurrency": req.simu_concurrency,
        },
        "persona_pools": [
            {"id": pool_id, "name": name}
            for pool_id, name in zip(req.persona_pool_ids, req.persona_pool_names)
        ],
        "sample_size": req.simu_sample_size,
        "interview_depth": req.simu_interview_depth,
    }
    return (
        f"{req.prompt}\n\n"
        "[Simu Research Configuration]\n"
        f"{json.dumps(config, ensure_ascii=False)}\n"
        "请将以上 Simu Plan、并发数、样本数、访谈深度和已订阅仿真顾客池写入 requirement_spec，"
        "并在研报中说明本次调用的 PLM 资产与研究边界。"
    )


@router.get("")
async def list_projects(db: AsyncSession = Depends(get_db)):
    projects = await project_service.list_projects(db)
    return [
        {
            "id": p.id,
            "name": p.name,
            "prompt": p.prompt[:200],
            "status": p.status,
            "preview_url": p.preview_url,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        }
        for p in projects
    ]


@router.get("/{project_id}")
async def get_project(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {
        "id": project.id,
        "name": project.name,
        "prompt": project.prompt,
        "status": project.status,
        "preview_url": project.preview_url,
        "requirement_spec": json.loads(project.requirement_spec) if project.requirement_spec else None,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "created_at": project.created_at.isoformat() if project.created_at else None,
        "updated_at": project.updated_at.isoformat() if project.updated_at else None,
    }


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await project_service.delete_project(project_id, db)
    if not deleted:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {"ok": True}
