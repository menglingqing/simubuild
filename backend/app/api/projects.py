import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, ConfigDict

from app.db.database import get_db
from app.services import project_service

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _stored_project_status(project) -> str:
    """Return the user-facing lifecycle status inferred from persisted artifacts."""
    try:
        requirement_spec = json.loads(project.requirement_spec) if project.requirement_spec else {}
    except Exception:
        requirement_spec = {}
    if requirement_spec.get("_artifact_Recommendation") or requirement_spec.get("_artifacts_html"):
        return "done"
    return project.status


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
            "status": _stored_project_status(p),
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
    conversations = await project_service.list_conversations(project_id, db)
    return {
        "id": project.id,
        "name": project.name,
        "prompt": project.prompt,
        "status": _stored_project_status(project),
        "preview_url": project.preview_url,
        "requirement_spec": json.loads(project.requirement_spec) if project.requirement_spec else None,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "conversations": [
            {
                "role": c.role,
                "content": c.content,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in conversations
        ],
        "created_at": project.created_at.isoformat() if project.created_at else None,
        "updated_at": project.updated_at.isoformat() if project.updated_at else None,
    }


class ClarifyRequest(BaseModel):
    answers: list[str] = Field(..., min_length=3, max_length=3)


class ClarifyOptionsRequest(BaseModel):
    prompt: str = Field(..., min_length=5, max_length=2000)


@router.post("/{project_id}/clarify-options")
async def generate_clarify_options(project_id: str, req: ClarifyOptionsRequest, db: AsyncSession = Depends(get_db)):
    """Generate contextual Socratic question options via LLM."""
    from app.agents.llm import invoke_structured, parse_json_response

    system = """你是一个决策教练。根据用户的需求描述，生成3个苏格拉底式选择题，帮助用户理清ta真正要做的决策。

返回 JSON：
{
  "questions": [
    {
      "question": "你具体要做什么决策？",
      "options": ["选项A：具体描述", "选项B：具体描述", "选项C：具体描述"]
    },
    {
      "question": "你最不确定的是什么？",
      "options": ["选项A", "选项B", "选项C"]
    },
    {
      "question": "如果判断错了，最可能的原因是什么？",
      "options": ["选项A", "选项B", "选项C"]
    }
  ]
}

规则：
- 每个问题2-3个选项
- 选项要具体，结合用户的实际场景，不要泛泛而谈
- 选项之间要有区分度，覆盖不同的判断方向
- 只返回JSON"""

    try:
        raw = await invoke_structured(system_prompt=system, user_prompt=req.prompt, temperature=0.5)
        result = parse_json_response(raw)
        return {"questions": result.get("questions", [])}
    except Exception:
        # Fallback: generic questions
        return {"questions": [
            {"question": "你具体要做什么决策？", "options": ["该不该做某个品类/产品", "该选哪个方案/款式", "该定什么价格/策略"]},
            {"question": "你最不确定的是什么？", "options": ["顾客会不会买单", "竞品会不会跟进", "成本划不划算"]},
            {"question": "如果判断错了，最可能的原因？", "options": ["高估了顾客需求", "低估了竞争压力", "忽略了执行难度"]},
        ]}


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
    await project_service.add_conversation(project_id, "user", clarification, db)
    await db.commit()
    return {"status": "clarified", "project_id": project_id}


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await project_service.delete_project(project_id, db)
    if not deleted:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {"ok": True}
