"""
Agent Registry — dynamic discovery, loading, and validation of Agents.

This is the engine that turns a hardcoded 4-Agent pipeline into an
N-Agent ecosystem. Agents register themselves here, and the graph
builder loads them by ID rather than by hardcoded import.
"""

import importlib
import os
from pathlib import Path
from typing import Optional

from app.agents.schema import AgentSchema, AgentRole, BUILTIN_AGENTS


class AgentRegistry:
    """Central registry for all Agents in the ecosystem.

    Built-in Agents are registered by default. Community Agents
    are discovered from the `agents/community/` directory.
    """

    def __init__(self):
        self._agents: dict[str, AgentSchema] = {}
        self._run_fns: dict[str, callable] = {}
        self._load_builtins()
        self._discover_community()

    # ── Registration ────────────────────────────────

    def register(self, schema: AgentSchema, run_fn: callable) -> None:
        """Register an Agent and its run function."""
        schema.run_fn = run_fn
        self._agents[schema.id] = schema
        self._run_fns[schema.id] = run_fn

    def _load_builtins(self) -> None:
        """Load the four built-in Agents with their actual run functions."""
        from app.agents.analyst import run_analyst
        from app.agents.architect import run_architect
        from app.agents.coder import run_coder
        from app.agents.editor import run_editor

        fn_map = {
            "builtin_analyst": run_analyst,
            "builtin_architect": run_architect,
            "builtin_coder": run_coder,
            "builtin_editor": run_editor,
        }

        for schema in BUILTIN_AGENTS:
            fn = fn_map.get(schema.id)
            if fn:
                self.register(schema, fn)

    def _discover_community(self) -> None:
        """Scan the community agents directory for installable Agents."""
        community_dir = Path(__file__).parent / "community"
        if not community_dir.exists():
            community_dir.mkdir(parents=True, exist_ok=True)
            # Write a .gitkeep so the dir is tracked
            (community_dir / ".gitkeep").touch(exist_ok=True)
            return

        for item in community_dir.iterdir():
            if item.is_dir() and (item / "agent.py").exists():
                try:
                    spec = importlib.util.spec_from_file_location(
                        f"community_{item.name}",
                        str(item / "agent.py"),
                    )
                    module = importlib.util.module_from_spec(spec)
                    spec.loader.exec_module(module)

                    schema: AgentSchema = module.SCHEMA
                    run_fn: callable = module.run
                    self.register(schema, run_fn)
                except Exception as e:
                    print(f"[Registry] Failed to load community agent '{item.name}': {e}")

    # ── Query ────────────────────────────────────────

    def get(self, agent_id: str) -> Optional[AgentSchema]:
        """Get an Agent schema by ID."""
        return self._agents.get(agent_id)

    def get_run_fn(self, agent_id: str) -> Optional[callable]:
        """Get an Agent's run function by ID."""
        return self._run_fns.get(agent_id)

    def list_all(self) -> list[AgentSchema]:
        """List all registered Agents."""
        return list(self._agents.values())

    def list_by_role(self, role: AgentRole) -> list[AgentSchema]:
        """List Agents filtered by role."""
        return [a for a in self._agents.values() if a.role == role]

    def list_by_tag(self, tag: str) -> list[AgentSchema]:
        """List Agents that have a specific tag."""
        return [a for a in self._agents.values() if tag in a.tags]

    def search(self, query: str) -> list[AgentSchema]:
        """Search Agents by name, description, or tags."""
        q = query.lower()
        results = []
        for a in self._agents.values():
            if (q in a.name.lower()
                or q in a.description.lower()
                or any(q in t.lower() for t in a.tags)):
                results.append(a)
        return results

    # ── Pipeline helpers ─────────────────────────────

    def resolve_pipeline(self, agent_ids: list[str]) -> list[AgentSchema]:
        """Resolve a list of agent IDs into valid Agent schemas.
        Raises ValueError if any agent is not found.
        """
        resolved = []
        for aid in agent_ids:
            agent = self.get(aid)
            if not agent:
                raise ValueError(f"Agent not found: {aid}")
            resolved.append(agent)
        return resolved

    def validate_pipeline(self, agent_ids: list[str]) -> Optional[str]:
        """Check if a sequence of Agents forms a valid pipeline.
        Returns None if valid, or an error message.
        """
        agents = self.resolve_pipeline(agent_ids)
        for i in range(len(agents) - 1):
            current = agents[i]
            next_agent = agents[i + 1]
            # Check that the current agent produces what the next needs
            # Fields that are externally supplied (not produced by any agent)
            external_fields = {"user_input", "project_id", "project_dir",
                               "modification_request", "preview_url", "status",
                               "current_node", "error", "iteration_count",
                               "messages", "log_messages", "active_agents", "feedback_chain"}
            missing = [f for f in next_agent.input_fields
                       if f not in current.output_fields
                       and f not in external_fields]
            if missing:
                return (f"Pipeline break at {current.name} → {next_agent.name}: "
                        f"{next_agent.name} needs {missing} but {current.name} doesn't produce them")
        return None


# ── Singleton ──────────────────────────────────────────

_registry: Optional[AgentRegistry] = None


def get_registry() -> AgentRegistry:
    global _registry
    if _registry is None:
        _registry = AgentRegistry()
    return _registry


def reload_registry() -> AgentRegistry:
    """Force-reload the registry (e.g., after installing a new Agent)."""
    global _registry
    _registry = AgentRegistry()
    return _registry
