"""Simu Plan and subscribed PLM persona asset APIs."""

from fastapi import APIRouter

router = APIRouter(prefix="/api/simu", tags=["simu"])


SIMU_PLANS = [
    {
        "id": "free",
        "name": "Free",
        "concurrency": 2,
        "monthly_interviews": 20,
        "sample_limit": 5,
        "price": "¥0/月",
        "description": "体验基础 PLM 访谈，适合验证单个研究问题。",
    },
    {
        "id": "basic",
        "name": "Simu Basic",
        "concurrency": 4,
        "monthly_interviews": 120,
        "sample_limit": 12,
        "price": "¥299/月",
        "description": "适合个人研究者和小团队，支持标准深访和基础顾客池。",
    },
    {
        "id": "pro",
        "name": "Simu Pro",
        "concurrency": 8,
        "monthly_interviews": 600,
        "sample_limit": 30,
        "price": "¥999/月",
        "description": "适合品牌市场与商品团队，高并发完成多样本 PLM 调研。",
    },
    {
        "id": "team",
        "name": "Simu Team",
        "concurrency": 16,
        "monthly_interviews": 2000,
        "sample_limit": 80,
        "price": "¥2999/月",
        "description": "支持团队共享顾客池、私有知识注入和更高频研报任务。",
    },
]


SUBSCRIBED_PERSONA_POOLS = [
    {
        "id": "pool_commuter_mature_women",
        "name": "轻熟通勤女性样本库",
        "segment": "28-40 岁通勤女装消费者",
        "sample_count": 1200,
        "included_in": ["free", "basic", "pro", "team"],
        "tags": ["通勤", "中高客单", "质感", "小红书"],
        "description": "覆盖质感通勤、显瘦优先、理性复购和内容种草等典型人群。",
    },
    {
        "id": "pool_xhs_seeded_buyers",
        "name": "小红书种草敏感人群",
        "segment": "内容平台高互动女装消费者",
        "sample_count": 860,
        "included_in": ["basic", "pro", "team"],
        "tags": ["小红书", "种草", "内容表达", "冲动购买"],
        "description": "适合验证标题、主图、笔记角度和平台语气对购买意愿的影响。",
    },
    {
        "id": "pool_rational_repurchase",
        "name": "高客单理性复购人群",
        "segment": "高客单、低冲动、重证据消费者",
        "sample_count": 640,
        "included_in": ["pro", "team"],
        "tags": ["高客单", "复购", "面料", "品牌信任"],
        "description": "适合测试价格带、面料证据、品牌可信度和长期穿着价值。",
    },
    {
        "id": "pool_lower_tier_value",
        "name": "下沉市场性价比女装人群",
        "segment": "价格敏感与实穿导向消费者",
        "sample_count": 980,
        "included_in": ["pro", "team"],
        "tags": ["性价比", "直播间", "实穿", "退货风险"],
        "description": "适合判断低客单款式、直播间话术、组合优惠和退货风险。",
    },
]


CURRENT_PLAN_ID = "pro"


@router.get("/plans")
async def list_simu_plans():
    return {
        "current_plan_id": CURRENT_PLAN_ID,
        "plans": SIMU_PLANS,
    }


@router.get("/persona-pools")
async def list_persona_pools():
    current_plan = next((p for p in SIMU_PLANS if p["id"] == CURRENT_PLAN_ID), SIMU_PLANS[0])
    pools = [
        {
            **pool,
            "subscribed": CURRENT_PLAN_ID in pool["included_in"],
        }
        for pool in SUBSCRIBED_PERSONA_POOLS
    ]
    return {
        "current_plan": current_plan,
        "pools": pools,
    }
