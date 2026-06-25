from langgraph.graph.graph import CompiledGraph

from app.agents.graph import build_builder_graph


def test_graph_compiles():
    """Verify the graph compiles and produces a runnable object."""
    graph = build_builder_graph()
    assert isinstance(graph, CompiledGraph), "Graph must compile to a CompiledGraph"
    assert hasattr(graph, "invoke"), "Graph must be runnable (have invoke method)"

    # Verify nodes exist
    nodes = graph.get_graph().nodes
    node_names = {n for n in nodes.keys() if not n.startswith("__")}
    expected = {"understand", "architect", "generate", "sandbox", "modify", "error_handler"}
    assert expected.issubset(node_names), f"Missing nodes: {expected - node_names}"
