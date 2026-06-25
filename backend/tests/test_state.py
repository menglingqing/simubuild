from app.core.state import make_initial_state


def test_make_initial_state():
    state = make_initial_state("proj_abc", "make a dashboard", "/tmp/proj_abc")
    assert state["project_id"] == "proj_abc"
    assert state["user_input"] == "make a dashboard"
    assert state["status"] == "analyzing"
    assert state["current_node"] == "understand"
    assert state["iteration_count"] == 0
    assert state["error"] is None
    assert state["requirement_spec"] is None
