import json
from pathlib import Path
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.db.models import Project, Conversation
from app.sandbox.manager import sandbox_manager


async def create_project(prompt: str, db: AsyncSession, data_source_id: str | None = None) -> Project:
    project = Project(
        name=_extract_name(prompt),
        prompt=prompt,
        status="created",
        data_source_id=data_source_id,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    await add_conversation(project.id, "user", prompt, db)

    # Create project directory
    project_dir = Path.home() / "simubuild" / "projects" / project.id
    project_dir.mkdir(parents=True, exist_ok=True)

    return project


async def list_projects(db: AsyncSession) -> list[Project]:
    result = await db.execute(
        select(Project).order_by(desc(Project.updated_at)).limit(20)
    )
    return list(result.scalars().all())


async def get_project(project_id: str, db: AsyncSession) -> Project | None:
    result = await db.execute(select(Project).where(Project.id == project_id))
    return result.scalar_one_or_none()


async def list_conversations(project_id: str, db: AsyncSession) -> list[Conversation]:
    result = await db.execute(
        select(Conversation)
        .where(Conversation.project_id == project_id)
        .order_by(Conversation.created_at.asc(), Conversation.id.asc())
    )
    return list(result.scalars().all())


async def update_project_status(
    project_id: str,
    status: str,
    preview_url: str | None = None,
    preview_port: int | None = None,
    requirement_spec: str | None = None,
    page_blueprint: str | None = None,
    db: AsyncSession | None = None,
) -> None:
    if db is None:
        return
    project = await get_project(project_id, db)
    if project:
        project.status = status
        if preview_url:
            project.preview_url = preview_url
        if preview_port:
            project.preview_port = preview_port
        if requirement_spec:
            project.requirement_spec = requirement_spec
        if page_blueprint:
            project.page_blueprint = page_blueprint
        await db.commit()


async def delete_project(project_id: str, db: AsyncSession) -> bool:
    project = await get_project(project_id, db)
    if not project:
        return False
    await db.delete(project)
    await db.commit()

    # Clean up sandbox
    sandbox_manager.stop(project_id)

    # Clean up project directory
    project_dir = Path.home() / "simubuild" / "projects" / project_id
    if project_dir.exists():
        import shutil
        shutil.rmtree(project_dir)

    return True


async def add_conversation(project_id: str, role: str, content: str, db: AsyncSession) -> None:
    conv = Conversation(project_id=project_id, role=role, content=content)
    db.add(conv)
    await db.commit()


def _extract_name(prompt: str) -> str:
    """Derive a short project name from the prompt."""
    # Take first 20 chars, trim to last complete Chinese/English word
    cleaned = prompt.strip()
    # Remove common prefixes
    for prefix in ["帮我", "做一个", "生成一个", "创建一个", "我要", "请"]:
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix):]
    if len(cleaned) > 20:
        cleaned = cleaned[:20] + "..."
    return cleaned or "未命名项目"
