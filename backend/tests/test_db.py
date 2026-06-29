import pytest
import asyncio
from app.db.database import engine, init_db
from app.db.models import Base

@pytest.mark.asyncio
async def test_tables_created():
    await init_db()
    async with engine.begin() as conn:
        tables = await conn.run_sync(lambda sync_conn: Base.metadata.tables.keys())
    assert "projects" in tables
    assert "conversations" in tables
    assert "file_snapshots" in tables
