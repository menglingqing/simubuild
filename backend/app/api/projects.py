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
    project = await project_service.create_project(req.prompt, db, data_source_id=ds_id)
    print(f"[CREATE] stored ds_id={project.data_source_id}")
    return {
        "project_id": project.id,
        "name": project.name,
        "status": "created",
    }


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


class ClarifyRequest(BaseModel):
    answers: list[str] = Field(..., min_length=3, max_length=3)


@router.post("/{project_id}/clarify")
async def clarify_decision(project_id: str, req: ClarifyRequest, db: AsyncSession = Depends(get_db)):
    """Inject Socratic clarification answers into the project prompt."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    clarification = (
        f"【决策者自述——请优先依据此信息进行需求分析】\n"
        f"1. 决策问题：{req.answers[0]}\n"
        f"2. 最不确定的因素：{req.answers[1]}\n"
        f"3. 可能的错误原因：{req.answers[2]}\n"
        f"---\n"
        f"原始需求：{project.prompt}"
    )
    project.prompt = clarification
    await db.commit()
    return {"status": "clarified", "project_id": project_id}


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await project_service.delete_project(project_id, db)
    if not deleted:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {"ok": True}
