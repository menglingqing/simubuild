from app.sandbox.manager import SandboxManager


def test_allocate_port_is_in_range():
    mgr = SandboxManager()
    port = mgr._allocate_port()
    assert 3000 <= port <= 3999


def test_allocate_port_no_duplicate():
    mgr = SandboxManager()
    mgr.used_ports = {"a": 3001, "b": 3002}
    port = mgr._allocate_port()
    assert port not in (3001, 3002)
