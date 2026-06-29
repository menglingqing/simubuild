import pytest, os
from app.core.state import make_initial_state
from app.agents.architect import run_architect


@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_architect_with_valid_spec():
    state = make_initial_state("proj_test", "做一个库存分析页面", "/tmp/proj_test")
    state["requirement_spec"] = {
        "product_type": "库存分析报表",
        "target_user": "仓库管理员",
        "core_problem": "监控库存水平和周转率",
        "sections": ["库存概览", "品类明细", "预警列表"],
        "style": "数据看板",
        "data_entities": ["库存记录", "商品"],
        "key_interactions": ["筛选日期", "下钻品类"]
    }
    result = await run_architect(state)
    blueprint = result["page_blueprint"]
    assert blueprint is not None
    assert "layout" in blueprint
    assert "sections" in blueprint
    assert len(blueprint["sections"]) >= 1
