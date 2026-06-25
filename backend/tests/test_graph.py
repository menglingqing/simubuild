from app.agents.graph import build_builder_graph


def test_graph_compiles():
    graph = build_builder_graph()
    assert graph is not None
    # Verify nodes exist
    nodes = graph.get_graph().nodes
    node_names = {n for n in nodes.keys() if not n.startswith("__")}
    expected = {"understand", "architect", "generate", "sandbox", "modify", "error_handler"}
    assert expected.issubset(node_names), f"Missing nodes: {expected - node_names}"
