import pytest, os
from app.core.state import make_initial_state
from app.agents.editor import run_editor

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_editor_modifies_files():
    state = make_initial_state("proj_test", "做一个商品列表", "/tmp/proj_test")
    state["modification_request"] = "把背景色改成白色"
    state["generated_files"] = {
        "App.tsx": "export default function App() { return <div className='bg-zinc-950'>Hello</div> }",
        "components/ProductList.tsx": "export default function ProductList() { return <div>Items</div> }",
    }
    result = await run_editor(state)
    modified = result.get("modified_files")
    assert modified is not None
    assert len(modified) >= 1
    # modification_request should be cleared
    assert result["modification_request"] is None
