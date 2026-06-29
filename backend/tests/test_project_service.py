import pytest
from app.services.project_service import _extract_name

def test_extract_name_short():
    assert len(_extract_name("帮我做一个库存分析看板")) < 30

def test_extract_name_strips_prefix():
    name = _extract_name("帮我做一个爆款基因分析页面，用于商品企划决策")
    assert not name.startswith("帮我做一个")
    assert "爆款" in name
