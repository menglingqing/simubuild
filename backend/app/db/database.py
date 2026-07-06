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
    from app.agents.templates import TEMPLATES
    from app.services.marketplace_deletions import load_deleted_marketplace_ids

    SEEDS = [
        # ── Consulting Skills (type=skill) ──
        {"id": "skill_scoping", "type": "skill", "name": "确认咨询任务",
         "desc": "根据当前账号岗位确认本次服装业务咨询任务，输出清晰的任务确认结果。",
         "tags": ["咨询", "任务确认", "商品企划", "服装"], "icon": "🎯",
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
        # ── 12 Professional Report Templates ──
        {"id": "tpl_industry_trend", "type": "template", "name": "行业趋势报告",
         "desc": "市场规模、增长率、消费者变化、品类趋势、渠道趋势、竞争格局、未来展望。适用于品牌年度/季度战略规划。",
         "tags": ["行业", "趋势", "战略", "市场"], "icon": "📈", "schema": {}},
        {"id": "tpl_consumer_insight", "type": "template", "name": "消费者洞察报告",
         "desc": "消费人群画像、购买行为、购买动机、风格偏好、品类偏好、价格接受度、消费痛点。适用于品牌定位和产品开发。",
         "tags": ["消费者", "洞察", "人群", "行为"], "icon": "👥", "schema": {}},
        {"id": "tpl_category_trend", "type": "template", "name": "品类趋势报告",
         "desc": "品类市场概况、人群分析、价格带分析、风格分析、商品特征、渠道表现、典型品牌案例。适用于品类策略决策。",
         "tags": ["品类", "趋势", "商品", "价格"], "icon": "📦", "schema": {}},
        {"id": "tpl_platform_trend", "type": "template", "name": "平台服饰趋势报告",
         "desc": "平台GMV/用户/搜索/内容/品类/风格/价格带趋势。适用于抖音/天猫/小红书等平台运营策略。",
         "tags": ["平台", "电商", "内容", "运营"], "icon": "🛒", "schema": {}},
        {"id": "tpl_design_trend", "type": "template", "name": "设计趋势报告",
         "desc": "色彩/面料/廓形/图案/细节/搭配趋势 + 商业落地建议。适用于产品设计和企划开发。",
         "tags": ["设计", "色彩", "面料", "廓形"], "icon": "🎨", "schema": {}},
        {"id": "tpl_color_trend", "type": "template", "name": "色彩趋势报告",
         "desc": "年度/季度色彩方向、核心色彩、色彩组合、品类应用、渠道应用、商业建议。适用于视觉企划。",
         "tags": ["色彩", "视觉", "搭配", "企划"], "icon": "🎨", "schema": {}},
        {"id": "tpl_fabric_trend", "type": "template", "name": "面料趋势报告",
         "desc": "季度面料方向、核心材质、触感/功能/环保需求、品类应用、风格应用、商业落地。适用于面料采购决策。",
         "tags": ["面料", "材质", "触感", "功能"], "icon": "🧵", "schema": {}},
        {"id": "tpl_competitive", "type": "template", "name": "竞品分析报告",
         "desc": "竞品定位/商品结构/价格带/风格/爆款/渠道/内容分析 + 差异化机会。适用于品牌竞争策略。",
         "tags": ["竞品", "竞争", "对标", "差异化"], "icon": "🔍", "schema": {}},
        {"id": "tpl_hot_product", "type": "template", "name": "爆款商品分析报告",
         "desc": "爆款定义/商品列表/共性分析/卖点分析/用户评价/内容表达/生命周期。适用于选款和主推决策。",
         "tags": ["爆款", "商品", "卖点", "选款"], "icon": "🔥", "schema": {}},
        {"id": "tpl_brand_diagnosis", "type": "template", "name": "品牌诊断报告",
         "desc": "品牌定位/商品/渠道/用户/内容/经营诊断 + 改善建议。适用于品牌健康度评估和战略调整。",
         "tags": ["品牌", "诊断", "评估", "改善"], "icon": "🏥", "schema": {}},
        {"id": "tpl_quarterly_review", "type": "template", "name": "季度复盘报告",
         "desc": "销售/品类/商品/价格带/渠道/用户表现 + 问题分析 + 下季度建议。适用于定期经营复盘。",
         "tags": ["季度", "复盘", "经营", "回顾"], "icon": "📋", "schema": {}},
        {"id": "tpl_annual_strategy", "type": "template", "name": "年度战略报告",
         "desc": "外部环境/内部经营/品牌定位/年度机会/目标/策略/行动计划/风险预案。适用于年度战略规划。",
         "tags": ["年度", "战略", "规划", "目标"], "icon": "🎯", "schema": {}},
        {"id": "template_decision", "type": "template", "name": "决策建议书模板",
         "desc": "9段结构 PLM 决策建议书：决策摘要 → 问题定义 → 推荐排序 → 证据 → 洞察 → 风险 → 执行 → 边界 → 验证",
         "tags": ["决策", "建议", "咨询"], "icon": "📄", "schema": {}},
        {"id": "template_dashboard", "type": "template", "name": "交互式看板模板",
         "desc": "可下钻、可筛选、可排序的交互式数据决策看板，支持 Hover Tooltip 和指标联动。",
         "tags": ["看板", "交互", "可视化"], "icon": "📊", "schema": {}},
    ]

    deleted_seed_ids = load_deleted_marketplace_ids()
    async with async_session() as db:
        for seed in SEEDS:
            if seed["id"] in deleted_seed_ids:
                continue
            if seed["id"] in TEMPLATES:
                tpl = TEMPLATES[seed["id"]]
                seed["schema"] = {
                    "architecture": tpl.get("architecture"),
                    "interaction_model": tpl.get("interaction_model"),
                    "structure": tpl.get("structure"),
                }
            existing = await db.execute(
                select(MarketplaceItem).where(MarketplaceItem.id == seed["id"])
            )
            existing_item = existing.scalar_one_or_none()
            if existing_item:
                if seed["id"] == "skill_scoping" and existing_item.author == "SimuBuild":
                    existing_item.name = seed["name"]
                    existing_item.description = seed["desc"]
                    existing_item.tags = json.dumps(seed["tags"], ensure_ascii=False)
                if seed["id"] in TEMPLATES and existing_item.author == "SimuBuild":
                    existing_item.schema_json = json.dumps(seed["schema"], ensure_ascii=False)
                    existing_item.description = seed["desc"]
                    existing_item.tags = json.dumps(seed["tags"], ensure_ascii=False)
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
