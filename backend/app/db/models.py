import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Integer, DateTime, ForeignKey, func
from sqlalchemy.orm import DeclarativeBase, relationship

class Base(DeclarativeBase):
    pass

def generate_id() -> str:
    return "proj_" + uuid.uuid4().hex[:12]

class Project(Base):
    __tablename__ = "projects"

    id = Column(String, primary_key=True, default=generate_id)
    name = Column(String, nullable=False)
    prompt = Column(Text, nullable=False)
    status = Column(String, default="created")
    preview_url = Column(String, nullable=True)
    preview_port = Column(Integer, nullable=True)
    data_source_id = Column(String, nullable=True)   # FK to DataSource.id
    requirement_spec = Column(Text, nullable=True)   # JSON string
    page_blueprint = Column(Text, nullable=True)     # JSON string
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    conversations = relationship("Conversation", back_populates="project", cascade="all, delete-orphan")
    file_snapshots = relationship("FileSnapshot", back_populates="project", cascade="all, delete-orphan")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    project_id = Column(String, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    role = Column(String, nullable=False)   # "user" | "agent"
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="conversations")


class FileSnapshot(Base):
    __tablename__ = "file_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    project_id = Column(String, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    version = Column(Integer, nullable=False)
    files = Column(Text, nullable=False)   # JSON: {filename: filepath}
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    project = relationship("Project", back_populates="file_snapshots")


# ── Ecosystem: Marketplace ──────────────────────────────

class MarketplaceItem(Base):
    """An item in the Agent/Template/Component marketplace."""
    __tablename__ = "marketplace_items"

    id = Column(String, primary_key=True)            # "agent_fashion_analyst_v2"
    type = Column(String, nullable=False)            # "agent" | "template" | "component"
    name = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    author = Column(String, nullable=False)
    version = Column(String, nullable=False)         # "2.1.0"
    rating = Column(String, default="0")             # JSON: {"avg": 4.7, "count": 23}
    installs = Column(Integer, default=0)
    tags = Column(Text, default="[]")                # JSON: ["服装", "企划"]
    icon = Column(String, default="🧩")
    schema_json = Column(Text, nullable=True)        # AgentSchema or blueprint JSON
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc),
                        onupdate=lambda: datetime.now(timezone.utc))


class AgentInstall(Base):
    """Records which Agents a user has installed from the marketplace."""
    __tablename__ = "agent_installs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(String, nullable=False)         # References MarketplaceItem.id
    installed_version = Column(String, nullable=False)
    installed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class DataSource(Base):
    """Uploaded data sources (CSV files) available for project generation."""
    __tablename__ = "data_sources"

    id = Column(String, primary_key=True, default=lambda: "ds_" + uuid.uuid4().hex[:10])
    name = Column(String, nullable=False)               # User-given name or filename
    original_filename = Column(String, nullable=False)  # Original CSV filename
    file_path = Column(String, nullable=False)          # Absolute path on disk
    file_size = Column(Integer, default=0)              # File size in bytes
    row_count = Column(Integer, default=0)              # Number of data rows
    columns_json = Column(Text, default="[]")           # JSON: [{"name":"col1","type":"str","sample":["a","b"]}]
    sample_data = Column(Text, default="[]")            # JSON: first 10 rows
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Dataset(Base):
    """Business-facing multi-table datasets used by consulting projects."""
    __tablename__ = "datasets"

    id = Column(String, primary_key=True, default=lambda: "dataset_" + uuid.uuid4().hex[:10])
    name = Column(String, nullable=False)
    status = Column(String, default="ready")
    table_count = Column(Integer, default=0)
    total_rows = Column(Integer, default=0)
    date_range_json = Column(Text, default="{}")
    supported_scenarios_json = Column(Text, default="[]")
    semantic_summary_json = Column(Text, default="{}")
    quality_notes_json = Column(Text, default="[]")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class DatasetTable(Base):
    """One uploaded CSV table inside a business dataset."""
    __tablename__ = "dataset_tables"

    id = Column(String, primary_key=True, default=lambda: "dt_" + uuid.uuid4().hex[:10])
    dataset_id = Column(String, nullable=False)
    logical_name = Column(String, default="other")
    business_name = Column(String, default="其他数据表")
    original_filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    file_size = Column(Integer, default=0)
    row_count = Column(Integer, default=0)
    columns_json = Column(Text, default="[]")
    semantic_columns_json = Column(Text, default="[]")
    sensitive_columns_json = Column(Text, default="[]")
    sample_data = Column(Text, default="[]")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
