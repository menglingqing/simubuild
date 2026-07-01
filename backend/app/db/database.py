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
    """Ensure built-in skills, agents, and templates are registered."""
    import json
    from sqlalchemy import select
    from app.db.models import MarketplaceItem

    SEEDS = [
        # ── Consulting Skills (type=skill) ──
        {"id": "skill_scoping", "type": "skill", "name": "界定问题",
         "desc": "Socratic 决策树引导 + 需求澄清，输出结构化咨询项目章程。顾问工作流第一步。",
         "tags": ["咨询", "决策", "界定", "Socratic"], "icon": "🎯",
         "schema": {"role": "analyst", "input_fields": ["user_input"], "output_fields": ["requirement_spec"]}},
        {"id": "skill_discovery", "type": "skill", "name": "仿真调研",
         "desc": "并行派发 8 位仿真顾客进行消费者访谈，收集购买决策原声和感知因子。",
         "tags": ["调研", "仿真", "顾客", "访谈"], "icon": "🔬",
         "schema": {"role": "reviewer", "input_fields": ["requirement_spec"], "output_fields": ["requirement_spec"]}},
        {"id": "skill_crossexam", "type": "skill", "name": "交叉质证",
         "desc": "对比不同 Persona 的访谈结果，提取共识点和分歧点，输出交叉质证报告。",
         "tags": ["分析", "对比", "质证"], "icon": "⚖️",
         "schema": {"role": "reviewer", "input_fields": ["requirement_spec"], "output_fields": ["requirement_spec"]}},
        {"id": "skill_synthesis", "type": "skill", "name": "综合分析",
         "desc": "因果链分析 + 决策因子提取 + 反事实推演，输出结构化的分析底稿。",
         "tags": ["分析", "因果", "推演"], "icon": "🧩",
         "schema": {"role": "reviewer", "input_fields": ["requirement_spec"], "output_fields": ["requirement_spec"]}},
        {"id": "skill_recommendation", "type": "skill", "name": "决策看板",
         "desc": "基于所有前置分析生成交互式 HTML 决策看板，支持下钻、筛选、数据探索。",
         "tags": ["生成", "看板", "交互", "HTML"], "icon": "📊",
         "schema": {"role": "coder", "input_fields": ["requirement_spec", "page_blueprint"], "output_fields": ["generated_files"]}},
        # ── Built-in Agents ──
        {"id": "builtin_analyst", "type": "agent", "name": "需求分析专家",
         "desc": "将自然语言需求转换为结构化需求规格，自动生成调研问题。",
         "tags": ["核心", "需求", "分析"], "icon": "🔍",
         "schema": {"role": "analyst"}},
        {"id": "builtin_architect", "type": "agent", "name": "架构设计专家",
         "desc": "设计页面布局、组件树和数据绑定方案。",
         "tags": ["核心", "架构", "布局"], "icon": "🏗️",
         "schema": {"role": "architect"}},
        {"id": "builtin_coder", "type": "agent", "name": "工程化编程专家",
         "desc": "生成自包含的 HTML 页面，包含内联 CSS 和 JavaScript，交互式数据展示。",
         "tags": ["核心", "代码", "HTML"], "icon": "💻",
         "schema": {"role": "coder"}},
        {"id": "builtin_editor", "type": "agent", "name": "代码优化专家",
         "desc": "根据用户反馈精准修改已有代码，保留未改部分不动。",
         "tags": ["核心", "修改", "编辑"], "icon": "✏️",
         "schema": {"role": "editor"}},
        # ── Templates ──
        {"id": "template_decision", "type": "template", "name": "决策建议书模板",
         "desc": "9段结构 PLM 决策建议书：决策摘要 → 问题定义 → 推荐排序 → 证据 → 洞察 → 风险 → 执行 → 边界 → 验证",
         "tags": ["模板", "决策", "报告"], "icon": "📄", "schema": {}},
        {"id": "template_dashboard", "type": "template", "name": "交互式看板模板",
         "desc": "可下钻、可筛选、可排序的交互式数据决策看板，支持 Hover Tooltip 和指标联动。",
         "tags": ["模板", "看板", "交互"], "icon": "📊", "schema": {}},
    ]

    async with async_session() as db:
        for seed in SEEDS:
            existing = await db.execute(
                select(MarketplaceItem).where(MarketplaceItem.id == seed["id"])
            )
            if existing.scalar_one_or_none():
                continue
            item = MarketplaceItem(
                id=seed["id"],
                type=seed["type"],
                name=seed["name"],
                description=seed["desc"],
                author="SimuBuild",
                version="1.0.0",
                installs=0,
                tags=json.dumps(seed["tags"], ensure_ascii=False),
                icon=seed["icon"],
                rating=json.dumps({"avg": 0, "count": 0}),
                schema_json=json.dumps(seed["schema"], ensure_ascii=False),
            )
            db.add(item)
        await db.commit()
