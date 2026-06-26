"""
Agent Schema — the universal contract that every Agent in the SimuBuild
ecosystem must implement. This is the glue between Agents, Registry, and
the Marketplace.
"""

from dataclasses import dataclass, field
from typing import Optional
from enum import Enum


class AgentRole(str, Enum):
    ANALYST = "analyst"        # Understands requirements
    ARCHITECT = "architect"     # Designs page structure
    CODER = "coder"            # Generates code
    EDITOR = "editor"          # Modifies existing code
    REVIEWER = "reviewer"      # Reviews/reports on output quality
    DEPLOYER = "deployer"      # Deploys to hosting environment
    CUSTOM = "custom"          # User-defined role


@dataclass
class AgentSchema:
    """Defines what an Agent consumes and produces.

    Every Agent in the marketplace declares its schema.
    The Registry validates compatibility before allowing an Agent
    into a pipeline.
    """
    id: str                              # "agent_fashion_analyst_v2"
    name: str                            # "服装企划分析 Agent"
    role: AgentRole                      # The role this Agent fills in a pipeline
    version: str                         # "2.1.0"

    # What this Agent needs from the BuilderState to function
    input_fields: list[str] = field(default_factory=list)
    # Examples: ["user_input", "requirement_spec"]

    # What this Agent guarantees to produce in the BuilderState
    output_fields: list[str] = field(default_factory=list)
    # Examples: ["requirement_spec", "page_blueprint"]

    # LLM/system requirements
    system_prompt: str = ""
    model_preference: str = ""           # "deepseek-chat" | "gpt-4o" | "claude-sonnet-4-6"

    # Marketplace metadata
    description: str = ""
    author: str = ""
    tags: list[str] = field(default_factory=list)
    icon: str = "🧠"

    # The actual run function reference (set by Registry at load time)
    run_fn: Optional[callable] = None

    def validate_state(self, state: dict) -> Optional[str]:
        """Check that the state has all required input fields.
        Returns None if valid, or an error message string.
        """
        missing = [f for f in self.input_fields if state.get(f) is None]
        if missing:
            return f"Agent '{self.name}' requires: {', '.join(missing)}"
        return None

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "role": self.role.value,
            "version": self.version,
            "input_fields": self.input_fields,
            "output_fields": self.output_fields,
            "description": self.description,
            "author": self.author,
            "tags": self.tags,
            "icon": self.icon,
            "model_preference": self.model_preference,
        }


@dataclass
class AgentFeedback:
    """Downstream Agent gives feedback to an upstream Agent about its output."""
    from_agent: str     # "coder"
    to_agent: str       # "architect"
    step: str           # "generate"
    severity: str       # "info" | "warning" | "error"
    issue: str          # "sections 里少给了组件的 data_binding"
    suggestion: str     # "建议加上 data_binding 字段，指向实际数据实体"


# ── Built-in Agent Schemas ──────────────────────────────────

BUILTIN_AGENTS: list[AgentSchema] = [
    AgentSchema(
        id="builtin_analyst",
        name="需求分析 Agent",
        role=AgentRole.ANALYST,
        version="1.0.0",
        input_fields=["user_input"],
        output_fields=["requirement_spec", "messages", "log_messages"],
        system_prompt="你是一个资深的产品经理...",
        description="将自然语言需求转换为结构化需求规格",
        author="SimuBuild",
        tags=["核心", "需求", "分析"],
        icon="🔍",
    ),
    AgentSchema(
        id="builtin_architect",
        name="页面架构 Agent",
        role=AgentRole.ARCHITECT,
        version="1.0.0",
        input_fields=["requirement_spec"],
        output_fields=["page_blueprint", "messages", "log_messages"],
        description="设计页面布局和组件方案",
        author="SimuBuild",
        tags=["核心", "架构", "布局"],
        icon="🏗️",
    ),
    AgentSchema(
        id="builtin_coder",
        name="代码生成 Agent",
        role=AgentRole.CODER,
        version="1.0.0",
        input_fields=["page_blueprint", "user_input"],
        output_fields=["generated_files", "messages", "log_messages"],
        description="生成完整的 React + Tailwind 页面代码",
        author="SimuBuild",
        tags=["核心", "代码", "React"],
        icon="💻",
    ),
    AgentSchema(
        id="builtin_editor",
        name="代码修改 Agent",
        role=AgentRole.EDITOR,
        version="1.0.0",
        input_fields=["modification_request", "generated_files"],
        output_fields=["modified_files", "generated_files", "messages", "log_messages"],
        description="根据用户反馈精准修改已有代码",
        author="SimuBuild",
        tags=["核心", "修改", "编辑"],
        icon="✏️",
    ),
]
