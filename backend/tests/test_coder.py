import pytest, os
from app.core.state import make_initial_state
from app.agents.coder import run_coder


@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_coder_generates_files():
    state = make_initial_state("proj_test", "做一个简单的商品列表页", "/tmp/proj_test")
    state["requirement_spec"] = {"product_type": "商品列表", "style": "极简白", "sections": ["商品表格"]}
    state["page_blueprint"] = {
        "layout": "single-column",
        "title": "商品列表",
        "sections": [
            {"id": "s1", "name": "商品表格", "position": "center", "width_percent": 100,
             "component_type": "table", "data_binding": "products", "description": "商品列表表格"}
        ],
        "data_contracts": {"products": ["id:string", "name:string", "price:number"]}
    }
    result = await run_coder(state)
    files = result["generated_files"]
    assert files is not None
    assert "App.tsx" in files
    assert len(files) >= 2  # At least App.tsx + one component
