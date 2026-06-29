import pytest
import os
from app.core.state import make_initial_state
from app.agents.analyst import run_analyst

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_analyst_returns_structured_spec():
    state = make_initial_state("proj_test", "做一个服装爆款分析看板", "/tmp/proj_test")
    result = await run_analyst(state)
    spec = result["requirement_spec"]
    assert spec is not None
    assert "product_type" in spec
    assert "sections" in spec
    assert len(spec["sections"]) >= 3
    assert "style" in spec
