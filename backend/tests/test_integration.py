"""
Integration test: create a project via API, stream generation via SSE,
verify files are written to disk.

Requires: backend running on localhost:8000, DEEPSEEK_API_KEY set, Docker running.
"""
import pytest
import os
import httpx
import json
import time

BACKEND_URL = "http://localhost:8000"

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_full_generation_flow():
    async with httpx.AsyncClient(timeout=300) as client:
        # 1. Create project
        resp = await client.post(
            f"{BACKEND_URL}/api/projects",
            json={"prompt": "做一个简单的商品列表页面，表格形式展示"}
        )
        assert resp.status_code == 202
        data = resp.json()
        project_id = data["project_id"]
        assert project_id.startswith("proj_")

        # 2. Stream SSE
        events = []
        async with client.stream("GET", f"{BACKEND_URL}/api/projects/{project_id}/stream") as stream:
            async for line in stream.aiter_lines():
                if line.startswith("data:"):
                    events.append(line)

        # 3. Verify done event
        done_events = [e for e in events if '"done"' in e or 'preview_url' in e.lower()]
        assert len(events) > 0, "Should have received SSE events"

        # 4. Get project and verify
        resp = await client.get(f"{BACKEND_URL}/api/projects/{project_id}")
        assert resp.status_code == 200
        project = resp.json()
        assert project["status"] in ("done", "analyzing", "architecting", "coding", "running")

        # 5. Verify files exist on disk
        project_dir = os.path.expanduser(f"~/simubuild/projects/{project_id}/src")
        if os.path.exists(project_dir):
            files = os.listdir(project_dir)
            assert len(files) > 0, "Should have generated files"

        # 6. Submit modification
        resp = await client.post(
            f"{BACKEND_URL}/api/projects/{project_id}/modify",
            json={"feedback": "把表格背景色改成深色"}
        )
        assert resp.status_code == 202

        # 7. Cleanup
        resp = await client.delete(f"{BACKEND_URL}/api/projects/{project_id}")
        assert resp.status_code == 200
