from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import config

engine = create_async_engine(
    config.database_url,
    echo=False,
    connect_args={"check_same_thread": False},
)

async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db():
    async with async_session() as session:
        yield session

async def init_db():
    from app.db.models import Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Seed community agents into marketplace
    await _seed_marketplace()


async def _seed_marketplace():
    """Ensure community agents are registered in the marketplace."""
    import json
    from sqlalchemy import select
    from app.db.models import MarketplaceItem

    async with async_session() as db:
        # Check if 仿真顾客专家 is already seeded
        result = await db.execute(
            select(MarketplaceItem).where(
                MarketplaceItem.id == "community_simulated_customer"
            )
        )
        if result.scalar_one_or_none():
            return

        item = MarketplaceItem(
            id="community_simulated_customer",
            type="agent",
            name="仿真顾客专家",
            description="生成仿真顾客原声、感知基因和购买动机，为页面注入真实的消费者视角数据。适用于服装品牌、消费品等需要顾客洞察的行业。",
            author="SimuBuild Community",
            version="1.0.0",
            installs=0,
            tags=json.dumps(["服装", "顾客", "仿真", "企划", "洞察"]),
            icon="👥",
            rating=json.dumps({"avg": 0, "count": 0}),
            schema_json=json.dumps({
                "role": "reviewer",
                "input_fields": ["requirement_spec", "page_blueprint"],
                "output_fields": ["requirement_spec"],
            }),
        )
        db.add(item)
        await db.commit()
