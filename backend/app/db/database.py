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
        items = [
            MarketplaceItem(
                id="community_simulated_customer",
                type="agent",
                name="仿真顾客专家",
                description="生成仿真顾客原声、感知基因和购买动机，为研报注入消费者视角。适用于服装品牌、消费品等需要顾客洞察的行业。",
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
            ),
            MarketplaceItem(
                id="pool_commuter_mature_women",
                type="persona_pool",
                name="轻熟通勤女性样本库",
                description="覆盖质感通勤、显瘦优先、理性复购和内容种草等典型人群，可按样本数和并发计划调用。",
                author="SimuBuild PLM Network",
                version="1.0.0",
                installs=0,
                tags=json.dumps(["仿真顾客池", "通勤", "中高客单", "小红书"]),
                icon="PL",
                rating=json.dumps({"avg": 0, "count": 0}),
                schema_json=json.dumps({"asset_type": "persona_pool", "billing": "simu_plan"}),
            ),
            MarketplaceItem(
                id="pool_xhs_seeded_buyers",
                type="persona_pool",
                name="小红书种草敏感人群",
                description="用于验证标题、主图、笔记角度和平台语气对购买意愿的影响，适合卖点表达测试。",
                author="SimuBuild PLM Network",
                version="1.0.0",
                installs=0,
                tags=json.dumps(["仿真顾客池", "小红书", "种草", "内容表达"]),
                icon="PL",
                rating=json.dumps({"avg": 0, "count": 0}),
                schema_json=json.dumps({"asset_type": "persona_pool", "billing": "simu_plan"}),
            ),
        ]

        for item in items:
            result = await db.execute(select(MarketplaceItem).where(MarketplaceItem.id == item.id))
            if not result.scalar_one_or_none():
                db.add(item)
        await db.commit()
