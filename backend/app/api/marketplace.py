"""Marketplace API — browse, search, install, and publish Agents, Templates, and Components."""

import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.db.database import get_db
from app.db.models import MarketplaceItem, AgentInstall
from app.agents.registry import get_registry, reload_registry

router = APIRouter(prefix="/api/marketplace", tags=["marketplace"])


# ── Browse / Search ──────────────────────────────────────

@router.get("/items")
async def list_items(
    type: str | None = Query(None, description="agent | template | component"),
    tag: str | None = Query(None),
    search: str | None = Query(None),
    sort: str = Query("installs", description="installs | rating | newest"),
    db: AsyncSession = Depends(get_db),
):
    """List marketplace items with optional filtering and sorting."""
    q = select(MarketplaceItem)

    if type:
        q = q.where(MarketplaceItem.type == type)
    if search:
        q = q.where(
            (MarketplaceItem.name.ilike(f"%{search}%"))
            | (MarketplaceItem.description.ilike(f"%{search}%"))
        )
    if tag:
        q = q.where(MarketplaceItem.tags.ilike(f"%{tag}%"))

    if sort == "newest":
        q = q.order_by(MarketplaceItem.created_at.desc())
    else:
        q = q.order_by(MarketplaceItem.installs.desc())

    result = await db.execute(q)
    items = result.scalars().all()
    return [_item_to_dict(i) for i in items]


@router.get("/items/{item_id}")
async def get_item(item_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single marketplace item by ID."""
    result = await db.execute(
        select(MarketplaceItem).where(MarketplaceItem.id == item_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail={"message": "未找到该物品"})
    return _item_to_dict(item)


# ── Install / Uninstall ──────────────────────────────────

@router.post("/items/{item_id}/install")
async def install_item(item_id: str, db: AsyncSession = Depends(get_db)):
    """Install an Agent from the marketplace."""
    result = await db.execute(
        select(MarketplaceItem).where(MarketplaceItem.id == item_id)
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail={"message": "未找到该物品"})

    # Check if already installed
    existing = await db.execute(
        select(AgentInstall).where(AgentInstall.agent_id == item_id)
    )
    if existing.scalar_one_or_none():
        return {"status": "already_installed", "item_id": item_id}

    # Record install
    install = AgentInstall(agent_id=item_id, installed_version=item.version)
    db.add(install)

    # Increment install count
    item.installs = (item.installs or 0) + 1
    await db.commit()

    # Reload registry to pick up new Agent if it's local
    if item.type == "agent":
        reload_registry()

    return {"status": "installed", "item_id": item_id, "version": item.version}


@router.delete("/items/{item_id}/install")
async def uninstall_item(item_id: str, db: AsyncSession = Depends(get_db)):
    """Uninstall a previously installed Agent."""
    result = await db.execute(
        select(AgentInstall).where(AgentInstall.agent_id == item_id)
    )
    install = result.scalar_one_or_none()
    if not install:
        raise HTTPException(status_code=404, detail={"message": "未安装该物品"})

    await db.delete(install)
    await db.commit()

    reload_registry()
    return {"status": "uninstalled", "item_id": item_id}


# ── Installed Agents ─────────────────────────────────────

@router.get("/installed")
async def list_installed(db: AsyncSession = Depends(get_db)):
    """List all installed Agents."""
    result = await db.execute(select(AgentInstall))
    installs = result.scalars().all()
    return [{"agent_id": i.agent_id, "version": i.installed_version,
             "installed_at": i.installed_at.isoformat() if i.installed_at else None}
            for i in installs]


# ── Registry info ────────────────────────────────────────

@router.get("/agents")
async def list_registry_agents():
    """List all Agents currently in the Registry (builtin + community)."""
    registry = get_registry()
    return [a.to_dict() for a in registry.list_all()]


@router.get("/agents/validate")
async def validate_pipeline(agents: str = Query(..., description="Comma-separated agent IDs")):
    """Validate whether a sequence of agent IDs forms a valid pipeline."""
    agent_ids = [a.strip() for a in agents.split(",")]
    registry = get_registry()
    error = registry.validate_pipeline(agent_ids)
    if error:
        return {"valid": False, "error": error}
    return {"valid": True, "agents": [a.to_dict() for a in registry.resolve_pipeline(agent_ids)]}


# ── Helpers ──────────────────────────────────────────────

def _item_to_dict(item: MarketplaceItem) -> dict:
    return {
        "id": item.id,
        "type": item.type,
        "name": item.name,
        "description": item.description,
        "author": item.author,
        "version": item.version,
        "installs": item.installs,
        "tags": json.loads(item.tags) if item.tags else [],
        "icon": item.icon,
        "rating": json.loads(item.rating) if item.rating else {"avg": 0, "count": 0},
        "schema": json.loads(item.schema_json) if item.schema_json else None,
        "created_at": item.created_at.isoformat() if item.created_at else None,
    }
