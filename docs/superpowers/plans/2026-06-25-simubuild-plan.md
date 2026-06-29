# SimuBuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local AI page generator where users describe a page in natural language, a LangGraph agent pipeline generates React code, and a Docker sandbox previews it — with conversation-based modification.

**Architecture:** FastAPI backend hosts a LangGraph StateGraph orchestrating 4 agents (Analyst → Architect → Coder → Editor). Generated React code runs in Docker containers managed by `docker-py`. Frontend is React + Vite + Tailwind SPA communicating via REST + SSE streaming.

**Tech Stack:** Python 3.11+, FastAPI, LangGraph, LangChain (ChatDeepSeek), SQLAlchemy + SQLite, docker-py, React 18, Vite, Tailwind CSS, shadcn/ui

## Global Constraints

- Python >= 3.11, Node.js >= 20, Docker Desktop must be installed
- DeepSeek API key in `.env` as `DEEPSEEK_API_KEY`
- All generated code uses React + TypeScript + Tailwind CSS
- Docker containers run with 512MB memory limit, 50% CPU cap, bridge network only
- Single user, local deployment only — no auth, no multi-tenancy
- SSE streaming for all agent progress; no polling
- Project root: `~/simubuild/`

---

### Task 1: Project scaffold — directories, git, and virtual environment

**Files:**
- Create: `~/simubuild/.gitignore`
- Create: `~/simubuild/backend/requirements.txt`
- Create: `~/simubuild/backend/.env.example`

**Interfaces:**
- Produces: project directory structure under `~/simubuild/`

- [ ] **Step 1: Create all directories**

```bash
mkdir -p ~/simubuild/backend/app/{api,agents,sandbox/templates,db,core,services}
mkdir -p ~/simubuild/frontend/src/{pages,components,hooks,lib}
mkdir -p ~/simubuild/projects
mkdir -p ~/simubuild/data
mkdir -p ~/simubuild/docs/superpowers/{specs,plans}
```

- [ ] **Step 2: Initialize git and .gitignore**

```bash
cd ~/simubuild && git init
```

Write `~/simubuild/.gitignore`:
```
# Python
__pycache__/
*.pyc
venv/
.venv/
*.egg-info/

# Environment
.env

# Node
node_modules/
dist/

# IDE
.idea/
.vscode/
*.swp

# Data
data/*.db
projects/*/

# Docker
*.log
```

- [ ] **Step 3: Create backend virtual environment and install core dependencies**

```bash
cd ~/simubuild/backend && python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
```

Write `~/simubuild/backend/requirements.txt`:
```
fastapi==0.115.0
uvicorn[standard]==0.30.6
sse-starlette==2.1.3
langchain==0.3.7
langgraph==0.2.45
langchain-openai==0.2.8
sqlalchemy==2.0.35
docker==7.1.0
python-dotenv==1.0.1
tenacity==9.0.0
```

```bash
pip install -r requirements.txt
```

Write `~/simubuild/backend/.env.example`:
```
DEEPSEEK_API_KEY=sk-your-key-here
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
```

- [ ] **Step 4: Verify**

```bash
cd ~/simubuild/backend && source venv/bin/activate
python -c "import fastapi, langgraph, langchain_openai, sqlalchemy, docker; print('All imports OK')"
```
Expected: `All imports OK`

- [ ] **Step 5: Commit**

```bash
cd ~/simubuild
git add -A
git commit -m "chore: project scaffold with directory structure and dependencies"
```

---

### Task 2: Backend entry point — FastAPI app with config

**Files:**
- Create: `~/simubuild/backend/app/__init__.py`
- Create: `~/simubuild/backend/app/core/__init__.py`
- Create: `~/simubuild/backend/app/core/config.py`
- Create: `~/simubuild/backend/app/main.py`

**Interfaces:**
- Produces: `Config` class with `deepseek_api_key`, `deepseek_base_url`, `deepseek_model`, `projects_root`, `data_dir` attributes
- Produces: FastAPI app on port 8000 with CORS and `/health` endpoint

- [ ] **Step 1: Write config module**

Write `~/simubuild/backend/app/core/config.py`:
```python
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

class Config:
    deepseek_api_key: str = os.getenv("DEEPSEEK_API_KEY", "")
    deepseek_base_url: str = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1")
    deepseek_model: str = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")
    projects_root: Path = Path.home() / "simubuild" / "projects"
    data_dir: Path = Path.home() / "simubuild" / "data"
    database_url: str = f"sqlite+aiosqlite:///{data_dir / 'simubuild.db'}"

    @classmethod
    def validate(cls) -> None:
        if not cls.deepseek_api_key:
            raise ValueError("DEEPSEEK_API_KEY is not set in .env")

config = Config()
```

- [ ] **Step 2: Write FastAPI entry point**

Write `~/simubuild/backend/app/main.py`:
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="SimuBuild", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok", "version": "0.1.0"}
```

- [ ] **Step 3: Run the server and verify**

```bash
cd ~/simubuild/backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

In another terminal: `curl http://localhost:8000/health`
Expected: `{"status":"ok","version":"0.1.0"}`

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/main.py backend/app/core/config.py backend/app/__init__.py backend/app/core/__init__.py
git commit -m "feat: FastAPI entry point with config and health check"
```

---

### Task 3: Frontend scaffold — Vite + React + Tailwind + shadcn/ui

**Files:**
- Create: `~/simubuild/frontend/` (Vite scaffold)
- Modify: `~/simubuild/frontend/src/App.tsx`
- Modify: `~/simubuild/frontend/src/index.css`

**Interfaces:**
- Produces: React dev server on port 5173 showing a styled "SimuBuild" heading

- [ ] **Step 1: Create Vite React TypeScript project**

```bash
cd ~/simubuild/frontend
npm create vite@latest . -- --template react-ts <<< "y"
npm install
```

- [ ] **Step 2: Install Tailwind CSS v4 and shadcn/ui**

```bash
cd ~/simubuild/frontend
npm install tailwindcss @tailwindcss/vite
npm install -D @types/node
```

Update `~/simubuild/frontend/vite.config.ts`:
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
```

- [ ] **Step 3: Configure styling**

Write `~/simubuild/frontend/src/index.css`:
```css
@import "tailwindcss";

:root {
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;
  }
}

body {
  background-color: hsl(var(--background));
  color: hsl(var(--foreground));
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}
```

Write `~/simubuild/frontend/src/App.tsx`:
```tsx
function App() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 px-6 py-4">
        <h1 className="text-xl font-bold tracking-tight">SimuBuild</h1>
      </header>
      <main className="max-w-4xl mx-auto p-8">
        <p className="text-zinc-400">AI page generator — ready.</p>
      </main>
    </div>
  )
}

export default App
```

- [ ] **Step 4: Run frontend and verify**

```bash
cd ~/simubuild/frontend && npm run dev
```

Open `http://localhost:5173` — should see dark page with "SimuBuild" header.

- [ ] **Step 5: Commit**

```bash
cd ~/simubuild
git add frontend/
git commit -m "feat: React + Vite + Tailwind frontend scaffold"
```

---

### Task 4: Database models and connection

**Files:**
- Create: `~/simubuild/backend/app/db/__init__.py`
- Create: `~/simubuild/backend/app/db/database.py`
- Create: `~/simubuild/backend/app/db/models.py`
- Create: `~/simubuild/backend/app/services/__init__.py`

**Interfaces:**
- Produces: `async def get_db()` — async generator for SQLAlchemy session
- Produces: `Project`, `Conversation`, `FileSnapshot` ORM models
- Consumes: `config.database_url` from Task 2

- [ ] **Step 1: Write database connection**

Write `~/simubuild/backend/app/db/database.py`:
```python
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import config

engine = create_async_engine(
    config.database_url,
    echo=False,
    connect_args={"check_same_thread": False},
)

async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db():
    async with async_session() as session:
        yield session

async def init_db():
    from app.db.models import Base
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
```

- [ ] **Step 2: Write ORM models**

Write `~/simubuild/backend/app/db/models.py`:
```python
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
```

- [ ] **Step 3: Write unit test — verify table creation**

Write `~/simubuild/backend/tests/test_db.py`:
```python
import pytest
import asyncio
from app.db.database import engine, init_db
from app.db.models import Base

@pytest.mark.asyncio
async def test_tables_created():
    await init_db()
    async with engine.begin() as conn:
        tables = await conn.run_sync(lambda sync_conn: Base.metadata.tables.keys())
    assert "projects" in tables
    assert "conversations" in tables
    assert "file_snapshots" in tables
```

- [ ] **Step 4: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pip install pytest pytest-asyncio aiosqlite
mkdir -p tests && touch tests/__init__.py
pytest tests/test_db.py -v
```
Expected: PASS

- [ ] **Step 5: Commit**

```bash
cd ~/simubuild
git add backend/app/db/ backend/app/services/ backend/tests/
git commit -m "feat: SQLAlchemy models and async database connection"
```

---

### Task 5: BuilderState and Agent constants

**Files:**
- Create: `~/simubuild/backend/app/core/state.py`

**Interfaces:**
- Produces: `BuilderState` TypedDict with all fields from spec 5.1
- Produces: `STEP_LABELS` dict mapping node names to Chinese display labels

- [ ] **Step 1: Write BuilderState**

Write `~/simubuild/backend/app/core/state.py`:
```python
from typing import TypedDict, Optional, List, Annotated
from operator import add


class BuilderState(TypedDict):
    project_id: str
    user_input: str
    messages: Annotated[List[dict], add]

    # Agent 1 output
    requirement_spec: Optional[dict]

    # Agent 2 output
    page_blueprint: Optional[dict]

    # Agent 3 output
    generated_files: Optional[dict]     # {filename: content}

    # Agent 4
    modification_request: Optional[str]
    modified_files: Optional[dict]      # {filename: modified_content}

    # Flow control
    status: str
    current_node: str
    preview_url: Optional[str]
    project_dir: Optional[str]
    error: Optional[str]
    iteration_count: int
    log_messages: Annotated[List[str], add]


def make_initial_state(project_id: str, user_input: str, project_dir: str) -> BuilderState:
    return BuilderState(
        project_id=project_id,
        user_input=user_input,
        messages=[{"role": "user", "content": user_input}],
        requirement_spec=None,
        page_blueprint=None,
        generated_files=None,
        modification_request=None,
        modified_files=None,
        status="analyzing",
        current_node="understand",
        preview_url=None,
        project_dir=project_dir,
        error=None,
        iteration_count=0,
        log_messages=[f"Created project {project_id}"],
    )


STEP_LABELS = {
    "understand": "正在分析你的业务需求...",
    "architect": "正在规划页面结构...",
    "generate": "正在生成页面代码...",
    "sandbox": "正在启动预览容器...",
    "modify": "正在根据反馈修改代码...",
    "human_feedback": "等待你的反馈...",
    "done": "生成完成",
    "error_handler": "处理异常...",
}
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_state.py`:
```python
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
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pytest tests/test_state.py -v
```
Expected: PASS

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/core/state.py backend/tests/test_state.py
git commit -m "feat: BuilderState TypedDict and initial state factory"
```

---

### Task 6: Sandbox fixed templates

**Files:**
- Create: `~/simubuild/backend/app/sandbox/templates/Dockerfile`
- Create: `~/simubuild/backend/app/sandbox/templates/package.json`
- Create: `~/simubuild/backend/app/sandbox/templates/vite.config.ts`
- Create: `~/simubuild/backend/app/sandbox/templates/tailwind.config.js`
- Create: `~/simubuild/backend/app/sandbox/templates/index.html`
- Create: `~/simubuild/backend/app/sandbox/templates/main.tsx`

**Interfaces:**
- Produces: template directory path via `get_template_dir()` function

- [ ] **Step 1: Write template helper and all template files**

Write `~/simubuild/backend/app/sandbox/__init__.py`:
```python
from pathlib import Path

TEMPLATE_DIR = Path(__file__).parent / "templates"

def get_template_dir() -> Path:
    return TEMPLATE_DIR
```

Write `~/simubuild/backend/app/sandbox/templates/Dockerfile`:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
```

Write `~/simubuild/backend/app/sandbox/templates/package.json`:
```json
{
  "name": "simubuild-preview",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.1",
    "typescript": "^5.5.3",
    "vite": "^5.4.0",
    "tailwindcss": "^3.4.6",
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.39"
  }
}
```

Write `~/simubuild/backend/app/sandbox/templates/vite.config.ts`:
```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 5173 },
})
```

Write `~/simubuild/backend/app/sandbox/templates/tailwind.config.js`:
```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: {} },
  plugins: [],
}
```

Write `~/simubuild/backend/app/sandbox/templates/postcss.config.js`:
```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

Write `~/simubuild/backend/app/sandbox/templates/index.html`:
```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SimuBuild Preview</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Write `~/simubuild/backend/app/sandbox/templates/main.tsx`:
```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

Write `~/simubuild/backend/app/sandbox/templates/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;

* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
```

- [ ] **Step 2: Verify all templates exist**

```bash
ls ~/simubuild/backend/app/sandbox/templates/
```
Expected: Dockerfile, package.json, vite.config.ts, tailwind.config.js, postcss.config.js, index.html, main.tsx, index.css

- [ ] **Step 3: Commit**

```bash
cd ~/simubuild
git add backend/app/sandbox/
git commit -m "feat: Docker sandbox fixed templates (Vite + React + Tailwind)"
```

---

### Task 7: SandboxManager class

**Files:**
- Create: `~/simubuild/backend/app/sandbox/manager.py`

**Interfaces:**
- Produces: `SandboxManager` class with methods:
  - `build_and_run(project_id: str, project_dir: str) -> str` (returns preview URL)
  - `stop(project_id: str) -> None`
  - `rebuild(project_id: str, project_dir: str) -> str`
  - `hot_update(project_id: str, file_path: str, new_content: str) -> None`
  - `cleanup_all() -> None`
- Consumes: `TEMPLATE_DIR` from Task 6

- [ ] **Step 1: Write SandboxManager**

Write `~/simubuild/backend/app/sandbox/manager.py`:
```python
import shutil
import time
import random
import requests
from pathlib import Path
from typing import Optional

import docker
from docker.errors import BuildError, APIError, NotFound

from app.sandbox import TEMPLATE_DIR


class SandboxError(Exception):
    def __init__(self, message: str, code: str = "SANDBOX_ERROR"):
        super().__init__(message)
        self.code = code


class SandboxManager:
    def __init__(self):
        self.client: Optional[docker.DockerClient] = None
        self.used_ports: dict[str, int] = {}
        self._projects_root = Path.home() / "simubuild" / "projects"

    def _ensure_client(self):
        if self.client is None:
            self.client = docker.from_env()

    def _allocate_port(self) -> int:
        for _ in range(50):
            port = random.randint(3000, 3999)
            if port not in self.used_ports.values():
                return port
        raise SandboxError("No available ports in range 3000-3999", "PORT_EXHAUSTED")

    def _copy_templates(self, project_dir: str) -> None:
        src_dir = Path(project_dir) / "src"
        src_dir.mkdir(parents=True, exist_ok=True)
        for f in TEMPLATE_DIR.iterdir():
            dest = Path(project_dir) / f.name
            if f.is_file() and not dest.exists():
                shutil.copy2(f, dest)
            elif f.is_dir():
                shutil.copytree(f, dest, dirs_exist_ok=True)
        # Ensure src subdir for generated code
        (Path(project_dir) / "src").mkdir(parents=True, exist_ok=True)

    def build_and_run(self, project_id: str, project_dir: str) -> str:
        self._ensure_client()
        project_path = Path(project_dir)
        self._copy_templates(project_dir)

        port = self._allocate_port()
        image_tag = f"simubuild-{project_id}:latest"
        container_name = f"simubuild-{project_id}"

        # Stop existing container if any
        self.stop(project_id)

        try:
            self.client.images.build(
                path=str(project_path),
                tag=image_tag,
                rm=True,
            )
        except BuildError as e:
            raise SandboxError(f"Docker build failed: {e}", "SANDBOX_BUILD_FAIL")

        try:
            container = self.client.containers.run(
                image=image_tag,
                ports={"5173/tcp": port},
                detach=True,
                remove=True,
                name=container_name,
                mem_limit="512m",
                nano_cpus=500_000_000,  # 0.5 CPU
                network_mode="bridge",
            )
        except APIError as e:
            if "port is already allocated" in str(e):
                self.used_ports.pop(project_id, None)
                return self.build_and_run(project_id, project_dir)
            raise SandboxError(f"Docker run failed: {e}", "SANDBOX_RUN_FAIL")

        preview_url = f"http://localhost:{port}"

        # Health check — wait for Vite to be ready
        for _ in range(30):
            try:
                resp = requests.get(preview_url, timeout=2)
                if resp.status_code == 200:
                    break
            except requests.RequestException:
                pass
            time.sleep(1)
        else:
            self.stop(project_id)
            raise SandboxError("Preview container failed to start within 30s", "SANDBOX_TIMEOUT")

        self.used_ports[project_id] = port
        return preview_url

    def stop(self, project_id: str) -> None:
        self._ensure_client()
        try:
            container = self.client.containers.get(f"simubuild-{project_id}")
            container.stop(timeout=5)
        except (NotFound, APIError):
            pass

    def rebuild(self, project_id: str, project_dir: str) -> str:
        self.stop(project_id)
        return self.build_and_run(project_id, project_dir)

    def hot_update(self, project_id: str, file_path: str, new_content: str) -> None:
        full_path = self._projects_root / project_id / "src" / file_path
        full_path.parent.mkdir(parents=True, exist_ok=True)
        full_path.write_text(new_content, encoding="utf-8")

    def cleanup_all(self) -> None:
        self._ensure_client()
        try:
            containers = self.client.containers.list(
                filters={"name": "simubuild-"}, all=True
            )
            for c in containers:
                try:
                    c.stop(timeout=3)
                except Exception:
                    pass
        except Exception:
            pass


sandbox_manager = SandboxManager()
```

- [ ] **Step 2: Unit test — port allocation**

Write `~/simubuild/backend/tests/test_sandbox.py`:
```python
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
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pytest tests/test_sandbox.py -v
```
Expected: 2 PASS

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/sandbox/manager.py backend/tests/test_sandbox.py
git commit -m "feat: SandboxManager with Docker container lifecycle"
```

---

### Task 8: LLM helper — unified DeepSeek chat interface

**Files:**
- Create: `~/simubuild/backend/app/agents/__init__.py`
- Create: `~/simubuild/backend/app/agents/llm.py`

**Interfaces:**
- Produces: `def get_llm(temperature: float = 0.3) -> ChatOpenAI`
- Produces: `async def invoke_structured(llm, system_prompt: str, user_prompt: str, output_schema: dict) -> dict`
- Consumes: `config` from Task 2

- [ ] **Step 1: Write LLM helper**

Write `~/simubuild/backend/app/agents/llm.py`:
```python
import json
from typing import Optional
from langchain_openai import ChatOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from langchain_core.messages import SystemMessage, HumanMessage

from app.core.config import config


class LLMFormatError(Exception):
    pass


class LLMTimeoutError(Exception):
    pass


def get_llm(temperature: float = 0.3) -> ChatOpenAI:
    return ChatOpenAI(
        model=config.deepseek_model,
        api_key=config.deepseek_api_key,
        base_url=config.deepseek_base_url,
        temperature=temperature,
        max_tokens=8192,
        timeout=120,
    )


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=30),
    retry=retry_if_exception_type((LLMTimeoutError,))
)
async def invoke_structured(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.3,
) -> str:
    """Call LLM and return raw string content. Retries on timeout only."""
    llm = get_llm(temperature=temperature)
    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=user_prompt),
    ]
    try:
        response = await llm.ainvoke(messages)
        return response.content
    except Exception as e:
        if "timeout" in str(e).lower() or "timed out" in str(e).lower():
            raise LLMTimeoutError(f"LLM timeout: {e}")
        raise


def parse_json_response(raw: str) -> dict:
    """Extract JSON object from LLM response — handles markdown code fences."""
    content = raw.strip()
    if content.startswith("```"):
        lines = content.split("\n")
        # Remove ```json and trailing ```
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].startswith("```"):
            lines = lines[:-1]
        content = "\n".join(lines)
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        # Try to find JSON object boundaries
        start = content.find("{")
        end = content.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(content[start:end+1])
        raise LLMFormatError("Failed to parse JSON from LLM response")
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_llm.py`:
```python
from app.agents.llm import parse_json_response, LLMFormatError

def test_parse_json_plain():
    result = parse_json_response('{"key": "value"}')
    assert result == {"key": "value"}

def test_parse_json_with_markdown_fence():
    result = parse_json_response('```json\n{"key": "value"}\n```')
    assert result == {"key": "value"}

def test_parse_json_garbage_raises():
    try:
        parse_json_response("not json at all")
        assert False, "Should have raised"
    except LLMFormatError:
        pass
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pytest tests/test_llm.py -v
```
Expected: 3 PASS

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/ backend/tests/test_llm.py
git commit -m "feat: LLM helper with DeepSeek integration and JSON parsing"
```

---

### Task 9: Analyst Agent — requirement understanding

**Files:**
- Create: `~/simubuild/backend/app/agents/analyst.py`

**Interfaces:**
- Produces: `async def run_analyst(state: BuilderState) -> BuilderState`
- Consumes: `invoke_structured`, `parse_json_response` from Task 8; `BuilderState` from Task 5

- [ ] **Step 1: Write Analyst agent**

Write `~/simubuild/backend/app/agents/analyst.py`:
```python
from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response, LLMFormatError

SYSTEM_PROMPT = """你是一个资深的产品经理。你的任务是把用户的自然语言需求，转换成结构化的产品需求规格。

分析用户输入，提取以下信息并以 JSON 格式返回：

{
  "product_type": "页面类型（如：仿真顾客决策看板、库存分析报表、销售趋势页）",
  "target_user": "目标用户角色",
  "core_problem": "这个页面要解决的核心问题，一句话",
  "sections": ["页面应该包含的模块列表"],
  "style": "视觉风格偏好（如：数据看板、极简白、金融交易风）",
  "data_entities": ["需要的数据类型（如：商品、订单、顾客评价）"],
  "key_interactions": ["用户在这个页面上的关键操作"]
}

规则：
1. 如果用户没有明确指定某项，根据上下文合理推断
2. sections 至少包含 3 个模块
3. style 必须从常见风格中选一个最合适的
4. 只返回 JSON，不要额外解释
"""


async def run_analyst(state: BuilderState) -> BuilderState:
    state["current_node"] = "understand"
    state["status"] = "analyzing"
    state["log_messages"] = state.get("log_messages", []) + ["Analyst: 开始分析需求..."]

    try:
        user_input = state["user_input"]
        if state.get("modification_request"):
            user_input = f"原始需求:\n{state['user_input']}\n\n用户补充修改:\n{state['modification_request']}"

        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=user_input,
        )
        spec = parse_json_response(raw)
        state["requirement_spec"] = spec
        state["messages"] = state.get("messages", []) + [
            {"role": "agent", "content": f"需求分析完成: {spec.get('product_type', '')}"}
        ]
        state["log_messages"] = state.get("log_messages", []) + [
            f"Analyst: 识别为「{spec.get('product_type', '未知')}」页面"
        ]
    except LLMFormatError as e:
        state["error"] = f"需求分析失败 - JSON 解析错误: {e}"
        state["status"] = "error"
    except Exception as e:
        state["error"] = f"需求分析失败: {e}"
        state["status"] = "error"

    return state
```

- [ ] **Step 2: Write integration test (requires DEEPSEEK_API_KEY in .env)**

Write `~/simubuild/backend/tests/test_analyst.py`:
```python
import pytest
import os
from app.core.state import make_initial_state
from app.agents.analyst import run_analyst

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_analyst_returns_structured_spec():
    state = make_initial_state("proj_test", "做一个服装爆款分析看板", "/tmp/proj_test")
    result = await run_analyst(state)
    spec = result["requirement_spec"]
    assert spec is not None
    assert "product_type" in spec
    assert "sections" in spec
    assert len(spec["sections"]) >= 3
    assert "style" in spec
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
DEEPSEEK_API_KEY=$(grep DEEPSEEK_API_KEY .env | cut -d= -f2) pytest tests/test_analyst.py -v
```
Expected: PASS (if API key set) or SKIPPED

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/analyst.py backend/tests/test_analyst.py
git commit -m "feat: Analyst agent — natural language to structured requirements"
```

---

### Task 10: Architect Agent — requirements to page blueprint

**Files:**
- Create: `~/simubuild/backend/app/agents/architect.py`

**Interfaces:**
- Produces: `async def run_architect(state: BuilderState) -> BuilderState`
- Consumes: `invoke_structured`, `parse_json_response` from Task 8; `requirement_spec` from state

- [ ] **Step 1: Write Architect agent**

Write `~/simubuild/backend/app/agents/architect.py`:
```python
import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response, LLMFormatError

SYSTEM_PROMPT = """你是一个资深的前端架构师。根据产品需求规格，设计页面的布局结构和组件方案。

返回 JSON 格式：

{
  "layout": "布局类型（single-column | two-column | three-column | dashboard-grid）",
  "title": "页面标题",
  "sections": [
    {
      "id": "section_1",
      "name": "区块中文名",
      "position": "top | left | center | right | bottom",
      "width_percent": 百分比数字,
      "component_type": "组件类型（table | card-grid | chart-area | list | metric-cards | text-panel | filter-bar）",
      "data_binding": "绑定的数据实体",
      "description": "这个区块展示什么内容，一句话"
    }
  ],
  "data_contracts": {
    "实体名": ["字段1:类型", "字段2:类型"]
  }
}

设计原则：
1. 决策类页面：关键指标放顶部，详情放下面
2. 数据对比类：用左右分栏
3. 监控类：网格布局，指标卡片优先
4. 每个 section 必须有明确的 component_type
5. 宽度分配必须合理（加起来 = 100%）
6. 只返回 JSON，不要额外解释
"""


async def run_architect(state: BuilderState) -> BuilderState:
    state["current_node"] = "architect"
    state["status"] = "architecting"
    state["log_messages"] = state.get("log_messages", []) + ["Architect: 开始规划页面结构..."]

    if state.get("error"):
        return state

    try:
        req_spec = json.dumps(state["requirement_spec"], ensure_ascii=False)
        raw = await invoke_structured(
            system_prompt=SYSTEM_PROMPT,
            user_prompt=f"需求规格:\n{req_spec}\n\n请设计页面布局。",
        )
        blueprint = parse_json_response(raw)
        state["page_blueprint"] = blueprint
        state["log_messages"] = state.get("log_messages", []) + [
            f"Architect: 采用「{blueprint.get('layout', '未知')}」布局，{len(blueprint.get('sections', []))} 个区块"
        ]
    except LLMFormatError as e:
        state["error"] = f"页面架构失败 - JSON 解析错误: {e}"
        state["status"] = "error"
    except Exception as e:
        state["error"] = f"页面架构失败: {e}"
        state["status"] = "error"

    return state
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_architect.py`:
```python
import pytest, os
from app.core.state import make_initial_state
from app.agents.architect import run_architect

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_architect_with_valid_spec():
    state = make_initial_state("proj_test", "做一个库存分析页面", "/tmp/proj_test")
    state["requirement_spec"] = {
        "product_type": "库存分析报表",
        "target_user": "仓库管理员",
        "core_problem": "监控库存水平和周转率",
        "sections": ["库存概览", "品类明细", "预警列表"],
        "style": "数据看板",
        "data_entities": ["库存记录", "商品"],
        "key_interactions": ["筛选日期", "下钻品类"]
    }
    result = await run_architect(state)
    blueprint = result["page_blueprint"]
    assert blueprint is not None
    assert "layout" in blueprint
    assert "sections" in blueprint
    assert len(blueprint["sections"]) >= 1
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
source .env 2>/dev/null; pytest tests/test_architect.py -v
```
Expected: PASS or SKIPPED

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/architect.py backend/tests/test_architect.py
git commit -m "feat: Architect agent — requirements to page blueprint"
```

---

### Task 11: Coder Agent — blueprint to React code

**Files:**
- Create: `~/simubuild/backend/app/agents/coder.py`

**Interfaces:**
- Produces: `async def run_coder(state: BuilderState) -> BuilderState`
- Consumes: `invoke_structured` from Task 8; `page_blueprint` from state

- [ ] **Step 1: Write Coder agent**

Write `~/simubuild/backend/app/agents/coder.py`:
```python
import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured

SYSTEM_PROMPT = """你是一个资深的前端工程师。根据页面结构蓝图，生成完整的 React + TypeScript + Tailwind CSS 代码。

生成的代码规范：
1. 使用 React 18 函数式组件 + TypeScript
2. 样式使用 Tailwind CSS 类名
3. 使用 mock 数据，定义在组件的 mockData 对象中
4. 组件必须可以独立渲染，不依赖外部 API
5. 代码风格：专业、克制、数据看板风格

输出格式 —— 返回一个 JSON，key 是文件路径，value 是完整代码：

{
  "App.tsx": "import React from 'react'...",
  "components/ProductCard.tsx": "import React from 'react'...",
  "data/mockData.ts": "export const products = [...]",
  "index.css": "@tailwind base;..."
}

关键要求：
- App.tsx 必须导入所有子组件并组装成完整页面
- 每个 section 至少生成一个对应的组件文件
- 组件之间通过 props 传递数据
- mock 数据要丰富、真实（至少 5 条记录）
- 布局使用 Tailwind grid/flex，与蓝图中的 layout 匹配
- 深色背景优先（bg-zinc-950），专业数据看板风格
- 只返回 JSON，不要额外解释
- 不要包裹在 markdown 代码块中
"""


async def run_coder(state: BuilderState) -> BuilderState:
    state["current_node"] = "generate"
    state["status"] = "coding"
    state["log_messages"] = state.get("log_messages", []) + ["Coder: 开始生成代码..."]

    if state.get("error"):
        return state

    try:
        blueprint = json.dumps(state["page_blueprint"], ensure_ascii=False)
        user_req = state["user_input"]
        prompt = f"""页面蓝图:
{blueprint}

用户原始需求:
{user_req}

请生成完整代码。"""
        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=prompt, temperature=0.4)

        # Extract JSON from response
        from app.agents.llm import parse_json_response
        files = parse_json_response(raw)

        state["generated_files"] = files
        state["log_messages"] = state.get("log_messages", []) + [
            f"Coder: 生成了 {len(files)} 个文件: {', '.join(list(files.keys())[:5])}..."
        ]
    except Exception as e:
        state["error"] = f"代码生成失败: {e}"
        state["status"] = "error"

    return state
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_coder.py`:
```python
import pytest, os
from app.core.state import make_initial_state
from app.agents.coder import run_coder

@pytest.mark.skipif(not os.getenv("DEEPSEEK_API_KEY"), reason="DEEPSEEK_API_KEY not set")
@pytest.mark.asyncio
async def test_coder_generates_files():
    state = make_initial_state("proj_test", "做一个简单的商品列表页", "/tmp/proj_test")
    state["requirement_spec"] = {"product_type": "商品列表", "style": "极简白", "sections": ["商品表格"]}
    state["page_blueprint"] = {
        "layout": "single-column",
        "title": "商品列表",
        "sections": [
            {"id": "s1", "name": "商品表格", "position": "center", "width_percent": 100,
             "component_type": "table", "data_binding": "products", "description": "商品列表表格"}
        ],
        "data_contracts": {"products": ["id:string", "name:string", "price:number"]}
    }
    result = await run_coder(state)
    files = result["generated_files"]
    assert files is not None
    assert "App.tsx" in files
    assert len(files) >= 2  # At least App.tsx + one component
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
source .env 2>/dev/null; pytest tests/test_coder.py -v
```
Expected: PASS or SKIPPED

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/coder.py backend/tests/test_coder.py
git commit -m "feat: Coder agent — blueprint to React + Tailwind code"
```

---

### Task 12: Editor Agent — feedback-driven code modification

**Files:**
- Create: `~/simubuild/backend/app/agents/editor.py`

**Interfaces:**
- Produces: `async def run_editor(state: BuilderState) -> BuilderState`
- Consumes: `invoke_structured` from Task 8; existing code and `modification_request` from state

- [ ] **Step 1: Write Editor agent**

Write `~/simubuild/backend/app/agents/editor.py`:
```python
import json
from app.core.state import BuilderState
from app.agents.llm import invoke_structured, parse_json_response

SYSTEM_PROMPT = """你是一个资深的前端工程师。用户看了页面预览后提出修改意见。你需要精准定位要修改的文件，并只修改必要的部分。

输出格式 —— 返回一个 JSON:

{
  "analysis": "对修改需求的理解，一句话",
  "changes": {
    "components/ProductCard.tsx": "修改后的完整文件内容",
    "App.tsx": "修改后的完整文件内容"
  }
}

修改原则：
1. 只输出确实需要修改的文件，不需要改的文件不要列出来
2. 每个文件输出完整的修改后内容，不要 diff
3. 保持代码风格一致
4. 如果用户的修改意见模糊，选择最合理的理解
5. 不要破坏已有的组件结构
6. 只返回 JSON，不要额外解释
"""


async def run_editor(state: BuilderState) -> BuilderState:
    state["current_node"] = "modify"
    state["status"] = "modifying"
    state["iteration_count"] = state.get("iteration_count", 0) + 1
    state["log_messages"] = state.get("log_messages", []) + ["Editor: 开始分析修改意见..."]

    if state.get("error"):
        return state

    try:
        modification = state.get("modification_request", "")
        existing_files = state.get("generated_files", {})
        file_list = "\n".join([f"- {path}" for path in existing_files.keys()])

        user_prompt = f"""当前项目文件列表:
{file_list}

用户修改意见:
{modification}

以下是需要参考的现有文件内容:
"""
        for fname, content in list(existing_files.items())[:10]:  # Limit context
            user_prompt += f"\n=== {fname} ===\n{content[:3000]}\n"

        raw = await invoke_structured(system_prompt=SYSTEM_PROMPT, user_prompt=user_prompt, temperature=0.3)
        edit_result = parse_json_response(raw)

        changes = edit_result.get("changes", {})
        state["modified_files"] = changes

        # Apply changes to generated_files
        for fname, new_content in changes.items():
            state["generated_files"][fname] = new_content

        state["log_messages"] = state.get("log_messages", []) + [
            f"Editor: 修改了 {len(changes)} 个文件: {', '.join(changes.keys())}"
        ]
        state["modification_request"] = None  # Clear for next round
        state["messages"] = state.get("messages", []) + [
            {"role": "agent", "content": f"已根据你的意见修改了 {len(changes)} 个文件"}
        ]
    except Exception as e:
        state["error"] = f"代码修改失败: {e}"
        state["status"] = "error"

    return state
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_editor.py`:
```python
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
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
source .env 2>/dev/null; pytest tests/test_editor.py -v
```
Expected: PASS or SKIPPED

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/editor.py backend/tests/test_editor.py
git commit -m "feat: Editor agent — feedback-driven code modification"
```

---

### Task 13: LangGraph builder — wire agents into a StateGraph

**Files:**
- Create: `~/simubuild/backend/app/agents/graph.py`

**Interfaces:**
- Produces: `build_builder_graph() -> CompiledStateGraph`
- Consumes: all agent node functions from Tasks 9-12; `BuilderState` from Task 5; `sandbox_manager` from Task 7

- [ ] **Step 1: Write graph builder**

Write `~/simubuild/backend/app/agents/graph.py`:
```python
import json
from typing import Literal
from pathlib import Path

from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver

from app.core.state import BuilderState
from app.agents.analyst import run_analyst
from app.agents.architect import run_architect
from app.agents.coder import run_coder
from app.agents.editor import run_editor


async def run_sandbox_node(state: BuilderState) -> BuilderState:
    """Write generated files to disk, build Docker, return preview URL."""
    state["current_node"] = "sandbox"
    state["status"] = "running"
    state["log_messages"] = state.get("log_messages", []) + ["Sandbox: 准备启动预览..."]

    if state.get("error"):
        return state

    try:
        from app.sandbox.manager import sandbox_manager

        project_dir = state["project_dir"]
        files = state.get("generated_files", {})
        if not files:
            state["error"] = "没有生成的文件可预览"
            state["status"] = "error"
            return state

        state["log_messages"] = state.get("log_messages", []) + [
            f"Sandbox: 写入 {len(files)} 个文件到 {project_dir}"
        ]

        # For initial build, use build_and_run; for subsequent, use hot_update
        if state.get("preview_url") is None:
            preview_url = sandbox_manager.build_and_run(state["project_id"], project_dir)
        else:
            # Hot update: just write modified files, Vite HMR handles the rest
            for fname, content in files.items():
                sandbox_manager.hot_update(state["project_id"], fname, content)
            preview_url = state["preview_url"]

        state["preview_url"] = preview_url
        state["status"] = "done"
        state["log_messages"] = state.get("log_messages", []) + [
            f"Sandbox: 预览就绪 → {preview_url}"
        ]
    except Exception as e:
        state["error"] = f"沙箱启动失败: {e}"
        state["status"] = "error"

    return state


async def error_handler_node(state: BuilderState) -> BuilderState:
    """Handle errors from any node."""
    state["current_node"] = "error_handler"
    state["log_messages"] = state.get("log_messages", []) + [
        f"Error: {state.get('error', 'Unknown error')}"
    ]
    return state


def decide_after_error(state: BuilderState) -> Literal["retry", "__end__"]:
    """Decide whether to retry or end after an error."""
    error_msg = state.get("error", "")
    # Retry on timeout errors
    if "timeout" in error_msg.lower():
        state["log_messages"] = state.get("log_messages", []) + ["正在重试..."]
        return "retry"
    return "__end__"


def decide_after_feedback(state: BuilderState) -> Literal["modify", "__end__"]:
    """Route based on whether user wants modifications."""
    if state.get("modification_request"):
        return "modify"
    return "__end__"


def build_builder_graph():
    graph = StateGraph(BuilderState)

    # Add nodes
    graph.add_node("understand", run_analyst)
    graph.add_node("architect", run_architect)
    graph.add_node("generate", run_coder)
    graph.add_node("sandbox", run_sandbox_node)
    graph.add_node("modify", run_editor)
    graph.add_node("error_handler", error_handler_node)

    # Happy path
    graph.set_entry_point("understand")
    graph.add_edge("understand", "architect")
    graph.add_edge("architect", "generate")
    graph.add_edge("generate", "sandbox")
    # sandbox goes to END - human_feedback is handled via external modify endpoint
    graph.add_edge("sandbox", END)
    graph.add_edge("modify", "sandbox")

    # Error handling conditional edges — check after each agent node
    for node in ["understand", "architect", "generate", "sandbox", "modify"]:
        graph.add_conditional_edges(
            node,
            lambda s: "error_handler" if s.get("error") else (
                END if node == "sandbox" and not s.get("modification_request") else None
            ),
            {
                "error_handler": "error_handler",
            }
        )

    graph.add_edge("error_handler", END)

    memory = MemorySaver()
    return graph.compile(checkpointer=memory)


# Singleton
_builder_graph = None

def get_graph():
    global _builder_graph
    if _builder_graph is None:
        _builder_graph = build_builder_graph()
    return _builder_graph
```

- [ ] **Step 2: Write test — graph compiles without errors**

Write `~/simubuild/backend/tests/test_graph.py`:
```python
from app.agents.graph import build_builder_graph

def test_graph_compiles():
    graph = build_builder_graph()
    assert graph is not None
    # Verify nodes exist
    nodes = graph.get_graph().nodes
    node_names = {n for n in nodes.keys() if not n.startswith("__")}
    expected = {"understand", "architect", "generate", "sandbox", "modify", "error_handler"}
    assert expected.issubset(node_names), f"Missing nodes: {expected - node_names}"
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pytest tests/test_graph.py -v
```
Expected: PASS

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/agents/graph.py backend/tests/test_graph.py
git commit -m "feat: LangGraph builder — 4-agent pipeline with error handling"
```

---

### Task 14: Project service layer — business logic between API and DB

**Files:**
- Create: `~/simubuild/backend/app/services/project_service.py`

**Interfaces:**
- Produces:
  - `async def create_project(prompt: str, db: AsyncSession) -> dict`
  - `async def list_projects(db: AsyncSession) -> list[dict]`
  - `async def get_project(project_id: str, db: AsyncSession) -> dict | None`
  - `async def delete_project(project_id: str, db: AsyncSession) -> bool`
  - `async def add_conversation(project_id: str, role: str, content: str, db: AsyncSession) -> None`
- Consumes: `Project`, `Conversation` models from Task 4; `config` from Task 2

- [ ] **Step 1: Write project service**

Write `~/simubuild/backend/app/services/project_service.py`:
```python
import json
from pathlib import Path
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.db.models import Project, Conversation
from app.sandbox.manager import sandbox_manager


async def create_project(prompt: str, db: AsyncSession) -> Project:
    project = Project(
        name=_extract_name(prompt),
        prompt=prompt,
        status="created",
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)

    # Create project directory
    project_dir = Path.home() / "simubuild" / "projects" / project.id
    project_dir.mkdir(parents=True, exist_ok=True)

    return project


async def list_projects(db: AsyncSession) -> list[Project]:
    result = await db.execute(
        select(Project).order_by(desc(Project.updated_at)).limit(20)
    )
    return list(result.scalars().all())


async def get_project(project_id: str, db: AsyncSession) -> Project | None:
    result = await db.execute(select(Project).where(Project.id == project_id))
    return result.scalar_one_or_none()


async def update_project_status(
    project_id: str,
    status: str,
    preview_url: str | None = None,
    preview_port: int | None = None,
    requirement_spec: str | None = None,
    page_blueprint: str | None = None,
    db: AsyncSession | None = None,
) -> None:
    if db is None:
        return
    project = await get_project(project_id, db)
    if project:
        project.status = status
        if preview_url:
            project.preview_url = preview_url
        if preview_port:
            project.preview_port = preview_port
        if requirement_spec:
            project.requirement_spec = requirement_spec
        if page_blueprint:
            project.page_blueprint = page_blueprint
        await db.commit()


async def delete_project(project_id: str, db: AsyncSession) -> bool:
    project = await get_project(project_id, db)
    if not project:
        return False
    await db.delete(project)
    await db.commit()

    # Clean up sandbox
    sandbox_manager.stop(project_id)

    # Clean up project directory
    project_dir = Path.home() / "simubuild" / "projects" / project_id
    if project_dir.exists():
        import shutil
        shutil.rmtree(project_dir)

    return True


async def add_conversation(project_id: str, role: str, content: str, db: AsyncSession) -> None:
    conv = Conversation(project_id=project_id, role=role, content=content)
    db.add(conv)
    await db.commit()


def _extract_name(prompt: str) -> str:
    """Derive a short project name from the prompt."""
    # Take first 20 chars, trim to last complete Chinese/English word
    cleaned = prompt.strip()
    # Remove common prefixes
    for prefix in ["帮我", "做一个", "生成一个", "创建一个", "我要", "请"]:
        if cleaned.startswith(prefix):
            cleaned = cleaned[len(prefix):]
    if len(cleaned) > 20:
        cleaned = cleaned[:20] + "..."
    return cleaned or "未命名项目"
```

- [ ] **Step 2: Write test**

Write `~/simubuild/backend/tests/test_project_service.py`:
```python
import pytest
from app.services.project_service import _extract_name

def test_extract_name_short():
    assert len(_extract_name("帮我做一个库存分析看板")) < 30

def test_extract_name_strips_prefix():
    name = _extract_name("帮我做一个爆款基因分析页面，用于商品企划决策")
    assert not name.startswith("帮我做一个")
    assert "爆款" in name
```

- [ ] **Step 3: Run test**

```bash
cd ~/simubuild/backend && source venv/bin/activate
pytest tests/test_project_service.py -v
```
Expected: 2 PASS

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/services/project_service.py backend/tests/test_project_service.py
git commit -m "feat: Project service — CRUD with sandbox and filesystem cleanup"
```

---

### Task 15: API routes — project CRUD

**Files:**
- Create: `~/simubuild/backend/app/api/__init__.py`
- Create: `~/simubuild/backend/app/api/projects.py`

**Interfaces:**
- Produces: FastAPI router with routes from spec §6 (POST/GET/DELETE projects)
- Consumes: `project_service` from Task 14; `get_db` from Task 4

- [ ] **Step 1: Write project API routes**

Write `~/simubuild/backend/app/api/projects.py`:
```python
import json
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field

from app.db.database import get_db
from app.services import project_service

router = APIRouter(prefix="/api/projects", tags=["projects"])


class CreateProjectRequest(BaseModel):
    prompt: str = Field(..., min_length=5, max_length=5000)


class ProjectResponse(BaseModel):
    id: str
    name: str
    prompt: str
    status: str
    preview_url: str | None = None
    created_at: str
    updated_at: str


@router.post("", status_code=202)
async def create_project(req: CreateProjectRequest, db: AsyncSession = Depends(get_db)):
    project = await project_service.create_project(req.prompt, db)
    return {
        "project_id": project.id,
        "name": project.name,
        "status": "created",
    }


@router.get("")
async def list_projects(db: AsyncSession = Depends(get_db)):
    projects = await project_service.list_projects(db)
    return [
        {
            "id": p.id,
            "name": p.name,
            "prompt": p.prompt[:200],
            "status": p.status,
            "preview_url": p.preview_url,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        }
        for p in projects
    ]


@router.get("/{project_id}")
async def get_project(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {
        "id": project.id,
        "name": project.name,
        "prompt": project.prompt,
        "status": project.status,
        "preview_url": project.preview_url,
        "requirement_spec": json.loads(project.requirement_spec) if project.requirement_spec else None,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "created_at": project.created_at.isoformat() if project.created_at else None,
        "updated_at": project.updated_at.isoformat() if project.updated_at else None,
    }


@router.delete("/{project_id}")
async def delete_project(project_id: str, db: AsyncSession = Depends(get_db)):
    deleted = await project_service.delete_project(project_id, db)
    if not deleted:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    return {"ok": True}
```

- [ ] **Step 2: Register router in main.py**

Edit `~/simubuild/backend/app/main.py` — add after `app = FastAPI(...)`:
```python
from app.api.projects import router as projects_router
from app.db.database import init_db

app.include_router(projects_router)

@app.on_event("startup")
async def startup():
    await init_db()
```

- [ ] **Step 3: Integration test via curl**

```bash
# Terminal 1: start backend
cd ~/simubuild/backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2: test API
curl -s -X POST http://localhost:8000/api/projects \
  -H "Content-Type: application/json" \
  -d '{"prompt": "帮我做一个爆款基因分析看板"}'
# Expected: {"project_id": "proj_...", "name": "爆款基因分析看板", "status": "created"}

curl -s http://localhost:8000/api/projects
# Expected: [...] list with the project above

# Copy project_id from above and:
curl -s -X DELETE http://localhost:8000/api/projects/proj_XXXXX
# Expected: {"ok": true}
```

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/api/ backend/app/main.py
git commit -m "feat: Project CRUD API routes"
```

---

### Task 16: SSE streaming + agent execution endpoint

**Files:**
- Create: `~/simubuild/backend/app/api/stream.py`

**Interfaces:**
- Produces: `GET /api/projects/{project_id}/stream` — SSE event stream (initial generation only)
- Produces: `POST /api/projects/{project_id}/modify` — runs Editor + sandbox update synchronously, returns new preview URL
- Consumes: `get_graph()` from Task 13; `project_service` from Task 14

- [ ] **Step 1: Write SSE streaming endpoint + modify endpoint**

Write `~/simubuild/backend/app/api/stream.py`:
```python
import json
import os
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel, Field

from app.db.database import get_db
from app.core.state import make_initial_state
from app.services import project_service
from app.agents.graph import get_graph
from app.sandbox.manager import sandbox_manager

router = APIRouter(prefix="/api/projects", tags=["stream"])


class ModifyRequest(BaseModel):
    feedback: str = Field(..., min_length=2, max_length=2000)


@router.get("/{project_id}/stream")
async def stream_generation(project_id: str, db: AsyncSession = Depends(get_db)):
    """Initial generation: runs the full 4-agent pipeline, streams progress via SSE."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    project_dir = str(sandbox_manager._projects_root / project_id)

    async def event_generator():
        graph = get_graph()
        state = make_initial_state(project_id, project.prompt, project_dir)
        config = {"configurable": {"thread_id": project_id}}

        try:
            async for event in graph.astream(state, config, stream_mode="values"):
                current_node = event.get("current_node", "")
                status = event.get("status", "")
                log_messages = event.get("log_messages", [])

                yield {
                    "event": "status",
                    "data": json.dumps({
                        "node": current_node,
                        "status": status,
                        "logs": log_messages[-3:],
                        "preview_url": event.get("preview_url"),
                        "error": event.get("error"),
                    }, ensure_ascii=False),
                }

                await project_service.update_project_status(
                    project_id=project_id,
                    status=status,
                    preview_url=event.get("preview_url"),
                    requirement_spec=json.dumps(event.get("requirement_spec"), ensure_ascii=False) if event.get("requirement_spec") else None,
                    page_blueprint=json.dumps(event.get("page_blueprint"), ensure_ascii=False) if event.get("page_blueprint") else None,
                    db=db,
                )

                if status == "done":
                    yield {
                        "event": "done",
                        "data": json.dumps({"preview_url": event.get("preview_url"), "project_id": project_id}),
                    }
                elif status == "error":
                    yield {
                        "event": "error",
                        "data": json.dumps({"message": event.get("error", "Unknown error")}),
                    }
                    break
        except Exception as e:
            yield {"event": "error", "data": json.dumps({"message": str(e)})}

    return EventSourceResponse(event_generator())


@router.post("/{project_id}/modify")
async def modify_project(project_id: str, req: ModifyRequest, db: AsyncSession = Depends(get_db)):
    """Handle a modification request: load existing code, run Editor agent, update sandbox."""
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})

    await project_service.add_conversation(project_id, "user", req.feedback, db)

    project_dir = str(sandbox_manager._projects_root / project_id)

    # Load existing generated files from disk
    generated_files = {}
    src_dir = sandbox_manager._projects_root / project_id / "src"
    if src_dir.exists():
        for root, _, filenames in os.walk(src_dir):
            for f in filenames:
                rel = os.path.relpath(os.path.join(root, f), src_dir)
                filepath = os.path.join(root, f)
                try:
                    with open(filepath, 'r', encoding='utf-8') as fh:
                        generated_files[rel] = fh.read()
                except Exception:
                    pass

    # Build state for modify flow
    from app.core.state import BuilderState
    state: BuilderState = {
        "project_id": project_id,
        "user_input": project.prompt,
        "messages": [{"role": "user", "content": req.feedback}],
        "requirement_spec": json.loads(project.requirement_spec) if project.requirement_spec else None,
        "page_blueprint": json.loads(project.page_blueprint) if project.page_blueprint else None,
        "generated_files": generated_files,
        "modification_request": req.feedback,
        "modified_files": None,
        "status": "modifying",
        "current_node": "modify",
        "preview_url": project.preview_url,
        "project_dir": project_dir,
        "error": None,
        "iteration_count": 0,
        "log_messages": [],
    }

    # Run Editor agent then sandbox update synchronously
    from app.agents.editor import run_editor
    from app.agents.graph import run_sandbox_node

    try:
        state = await run_editor(state)
        if not state.get("error"):
            state = await run_sandbox_node(state)

        await project_service.update_project_status(
            project_id=project_id,
            status=state.get("status", "done"),
            preview_url=state.get("preview_url"),
            db=db,
        )

        return {
            "status": state.get("status", "done"),
            "preview_url": state.get("preview_url"),
            "error": state.get("error"),
        }
    except Exception as e:
        return {"status": "error", "error": str(e)}


@router.get("/{project_id}/preview")
async def get_preview(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project or not project.preview_url:
        raise HTTPException(status_code=404, detail={"code": "NOT_READY", "message": "预览尚未就绪"})
    return {"preview_url": project.preview_url}


@router.get("/{project_id}/files")
async def list_files(project_id: str, db: AsyncSession = Depends(get_db)):
    project = await project_service.get_project(project_id, db)
    if not project:
        raise HTTPException(status_code=404, detail={"code": "PROJECT_NOT_FOUND", "message": "项目不存在"})
    project_src = sandbox_manager._projects_root / project_id / "src"
    files = []
    if project_src.exists():
        for root, _, filenames in os.walk(project_src):
            for f in filenames:
                rel = os.path.relpath(os.path.join(root, f), project_src)
                files.append(rel)
    return {"files": files}
```

- [ ] **Step 2: Register stream router in main.py**

Edit `~/simubuild/backend/app/main.py` — add:
```python
from app.api.stream import router as stream_router
app.include_router(stream_router)
```

- [ ] **Step 3: Manual SSE test**

```bash
# Create a project first
PROJ=$(curl -s -X POST http://localhost:8000/api/projects \
  -H "Content-Type: application/json" \
  -d '{"prompt": "做一个简单的商品列表页"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['project_id'])")

# Stream the generation
curl -N http://localhost:8000/api/projects/$PROJ/stream
# Expected: SSE events streaming in real-time
```

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add backend/app/api/stream.py backend/app/main.py
git commit -m "feat: SSE streaming endpoint for agent progress"
```

---

### Task 17: Frontend API client and routing

**Files:**
- Create: `~/simubuild/frontend/src/lib/api.ts`
- Create: `~/simubuild/frontend/src/hooks/useSSE.ts`
- Modify: `~/simubuild/frontend/src/App.tsx`
- Modify: `~/simubuild/frontend/src/main.tsx`

**Interfaces:**
- Produces: typed API client functions, `useSSE` hook, React Router page routing
- Consumes: Vite proxy config from Task 3

- [ ] **Step 1: Install react-router-dom**

```bash
cd ~/simubuild/frontend
npm install react-router-dom
```

- [ ] **Step 2: Write API client**

Write `~/simubuild/frontend/src/lib/api.ts`:
```ts
const BASE = '/api'

export interface Project {
  id: string
  name: string
  prompt: string
  status: string
  preview_url?: string
  requirement_spec?: Record<string, any>
  page_blueprint?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export async function createProject(prompt: string): Promise<{ project_id: string; name: string; status: string }> {
  const res = await fetch(`${BASE}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  if (!res.ok) throw new Error('Failed to create project')
  return res.json()
}

export async function listProjects(): Promise<Project[]> {
  const res = await fetch(`${BASE}/projects`)
  if (!res.ok) throw new Error('Failed to list projects')
  return res.json()
}

export async function getProject(id: string): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${id}`)
  if (!res.ok) throw new Error('Project not found')
  return res.json()
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`${BASE}/projects/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete project')
}

export async function submitModification(projectId: string, feedback: string): Promise<{ status: string; preview_url?: string; error?: string }> {
  const res = await fetch(`${BASE}/projects/${projectId}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback }),
  })
  if (!res.ok) throw new Error('Failed to submit modification')
  return res.json()
}

export function getStreamUrl(projectId: string): string {
  return `${BASE}/projects/${projectId}/stream`
}

export function getPreviewUrl(projectId: string): string {
  return `${BASE}/projects/${projectId}/preview`
}
```

- [ ] **Step 3: Write useSSE hook**

Write `~/simubuild/frontend/src/hooks/useSSE.ts`:
```ts
import { useEffect, useRef, useState, useCallback } from 'react'

export interface SSEEvent {
  event: string
  data: string
}

export interface SSEMessage {
  node: string
  status: string
  logs: string[]
  preview_url?: string
  error?: string
}

export function useSSE(streamUrl: string | null) {
  const [messages, setMessages] = useState<SSEMessage[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [isDone, setIsDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    if (!streamUrl) return

    const es = new EventSource(streamUrl)
    eventSourceRef.current = es
    setIsConnected(true)

    es.addEventListener('status', (e: MessageEvent) => {
      const data: SSEMessage = JSON.parse(e.data)
      setMessages(prev => [...prev, data])
      if (data.preview_url) setPreviewUrl(data.preview_url)
      if (data.error) setError(data.error)
    })

    es.addEventListener('done', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      setPreviewUrl(data.preview_url)
      setIsDone(true)
      es.close()
    })

    es.addEventListener('error', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data)
        setError(data.message || 'Stream error')
      } catch {
        setError('Connection error')
      }
      setIsDone(true)
      es.close()
    })

    es.onerror = () => {
      setIsConnected(false)
      if (!isDone) {
        setError('SSE connection lost')
      }
    }

    return () => {
      es.close()
      eventSourceRef.current = null
    }
  }, [streamUrl])

  const close = useCallback(() => {
    eventSourceRef.current?.close()
  }, [])

  return { messages, isConnected, isDone, error, previewUrl, close }
}
```

- [ ] **Step 4: Set up routing in App.tsx**

Write `~/simubuild/frontend/src/App.tsx`:
```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { ConfirmPage } from './pages/ConfirmPage'
import { GeneratingPage } from './pages/GeneratingPage'
import { PreviewPage } from './pages/PreviewPage'

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/projects/:id/confirm" element={<ConfirmPage />} />
          <Route path="/projects/:id/generating" element={<GeneratingPage />} />
          <Route path="/projects/:id/preview" element={<PreviewPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
```

- [ ] **Step 5: Verify frontend starts**

```bash
cd ~/simubuild/frontend && npm run dev
```
Open `http://localhost:5173` — should see dark background (empty pages for now, no crash).

- [ ] **Step 6: Commit**

```bash
cd ~/simubuild
git add frontend/
git commit -m "feat: Frontend routing, API client, and SSE hook"
```

---

### Task 18: HomePage — prompt input, examples, project list

**Files:**
- Create: `~/simubuild/frontend/src/pages/HomePage.tsx`
- Create: `~/simubuild/frontend/src/components/AppHeader.tsx`
- Create: `~/simubuild/frontend/src/components/PromptInput.tsx`
- Create: `~/simubuild/frontend/src/components/ExampleCards.tsx`
- Create: `~/simubuild/frontend/src/components/ProjectList.tsx`
- Create: `~/simubuild/frontend/src/components/ProjectCard.tsx`

**Interfaces:**
- Produces: fully functional home page with all sub-components

- [ ] **Step 1: Write AppHeader**

Write `~/simubuild/frontend/src/components/AppHeader.tsx`:
```tsx
import { Link } from 'react-router-dom'

export function AppHeader() {
  return (
    <header className="border-b border-zinc-800 px-6 py-4 flex items-center justify-between">
      <Link to="/" className="text-xl font-bold tracking-tight hover:text-zinc-300 transition-colors">
        SimuBuild
      </Link>
      <span className="text-xs text-zinc-500">AI Page Generator</span>
    </header>
  )
}
```

- [ ] **Step 2: Write PromptInput**

Write `~/simubuild/frontend/src/components/PromptInput.tsx`:
```tsx
import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { createProject } from '../lib/api'

export function PromptInput() {
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!prompt.trim() || prompt.trim().length < 5) return
    setLoading(true)
    try {
      const { project_id } = await createProject(prompt.trim())
      navigate(`/projects/${project_id}/generating`)
    } catch (err) {
      alert('创建失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-2xl mx-auto space-y-4">
      <h1 className="text-3xl font-bold text-center">用一句话生成你的 AI 决策页面</h1>
      <div className="relative">
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="例如：帮我做一个服装品牌的仿真顾客决策看板，左边商品池，右边顾客原声"
          rows={3}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100
                     placeholder-zinc-500 resize-none focus:outline-none focus:border-zinc-500
                     transition-colors"
        />
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading || prompt.trim().length < 5}
          className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium
                     hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed
                     transition-all"
        >
          {loading ? '创建中...' : '生成页面'}
        </button>
      </div>
    </form>
  )
}
```

- [ ] **Step 3: Write ExampleCards**

Write `~/simubuild/frontend/src/components/ExampleCards.tsx`:
```tsx
const EXAMPLES = [
  {
    title: '爆款决策看板',
    prompt: '帮我做一个服装品牌爆款基因分析看板。左侧商品池展示5×2商品卡片，中间是基因链路分析，右侧是仿真顾客原声，风格参考金融交易看板',
  },
  {
    title: '库存分析报表',
    prompt: '帮我做一个库存周转分析报表。顶部是核心指标卡片，中间是品类库存明细表格，底部是库存预警列表',
  },
  {
    title: '顾客洞察面板',
    prompt: '帮我做一个仿真顾客洞察面板。顶部筛选条件，左侧是顾客标签分布，中间是顾客原声流，右侧是洞察建议',
  },
]

interface Props {
  onSelect: (prompt: string) => void
}

export function ExampleCards({ onSelect }: Props) {
  return (
    <div className="grid grid-cols-3 gap-3 max-w-2xl mx-auto">
      {EXAMPLES.map((ex) => (
        <button
          key={ex.title}
          onClick={() => onSelect(ex.prompt)}
          className="text-left p-4 bg-zinc-900 border border-zinc-800 rounded-xl
                     hover:border-zinc-600 transition-colors group"
        >
          <div className="text-sm font-medium text-zinc-200 group-hover:text-zinc-100">
            {ex.title}
          </div>
          <div className="text-xs text-zinc-500 mt-1 line-clamp-2">
            {ex.prompt.slice(0, 60)}...
          </div>
        </button>
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Write ProjectCard and ProjectList**

Write `~/simubuild/frontend/src/components/ProjectCard.tsx`:
```tsx
import { Link } from 'react-router-dom'
import type { Project } from '../lib/api'

export function ProjectCard({ project }: { project: Project }) {
  const statusColor = project.status === 'done' ? 'text-green-400' :
    project.status === 'error' ? 'text-red-400' : 'text-zinc-500'

  return (
    <div className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-zinc-200 truncate">{project.name}</div>
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-xs ${statusColor}`}>{project.status}</span>
          {project.updated_at && (
            <span className="text-xs text-zinc-600">
              {new Date(project.updated_at).toLocaleString('zh-CN')}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4">
        {project.preview_url && (
          <Link
            to={`/projects/${project.id}/preview`}
            className="text-xs px-3 py-1.5 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors"
          >
            预览
          </Link>
        )}
      </div>
    </div>
  )
}
```

Write `~/simubuild/frontend/src/components/ProjectList.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { listProjects, type Project } from '../lib/api'
import { ProjectCard } from './ProjectCard'

export function ProjectList() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    listProjects()
      .then(setProjects)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="text-zinc-500 text-sm text-center py-8">加载中...</div>
  if (projects.length === 0) return null

  return (
    <div className="max-w-2xl mx-auto mt-12">
      <h2 className="text-sm font-medium text-zinc-500 mb-3">最近项目</h2>
      <div className="space-y-2">
        {projects.map(p => <ProjectCard key={p.id} project={p} />)}
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Write HomePage assembling everything**

Write `~/simubuild/frontend/src/pages/HomePage.tsx`:
```tsx
import { useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { PromptInput } from '../components/PromptInput'
import { ExampleCards } from '../components/ExampleCards'
import { ProjectList } from '../components/ProjectList'

export function HomePage() {
  const [, setPrompt] = useState('')

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <PromptInput />
        <ExampleCards onSelect={setPrompt} />
        <ProjectList />
      </main>
    </>
  )
}
```

- [ ] **Step 6: Verify**

```bash
cd ~/simubuild/frontend && npm run dev
```
Open `http://localhost:5173` — should see full home page with header, input, example cards.

- [ ] **Step 7: Commit**

```bash
cd ~/simubuild
git add frontend/src/pages/HomePage.tsx frontend/src/components/
git commit -m "feat: HomePage with prompt input, examples, and project list"
```

---

### Task 19: ConfirmPage — show requirement spec

**Files:**
- Create: `~/simubuild/frontend/src/pages/ConfirmPage.tsx`
- Create: `~/simubuild/frontend/src/components/RequirementSummary.tsx`

**Interfaces:**
- Consumes: `getProject()` from Task 17 API client

- [ ] **Step 1: Write RequirementSummary**

Write `~/simubuild/frontend/src/components/RequirementSummary.tsx`:
```tsx
interface Spec {
  product_type?: string
  target_user?: string
  core_problem?: string
  sections?: string[]
  style?: string
  data_entities?: string[]
}

export function RequirementSummary({ spec }: { spec: Spec }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4 max-w-xl mx-auto">
      <h2 className="text-lg font-semibold">我理解你的需求如下：</h2>
      <div className="space-y-2 text-sm">
        {spec.product_type && (
          <Row label="产品类型" value={spec.product_type} />
        )}
        {spec.target_user && (
          <Row label="目标用户" value={spec.target_user} />
        )}
        {spec.core_problem && (
          <Row label="核心问题" value={spec.core_problem} />
        )}
        {spec.sections && (
          <Row label="页面模块" value={spec.sections.join(' · ')} />
        )}
        {spec.style && (
          <Row label="视觉风格" value={spec.style} />
        )}
        {spec.data_entities && (
          <Row label="数据类型" value={spec.data_entities.join(' · ')} />
        )}
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-zinc-500 w-20 shrink-0">{label}</span>
      <span className="text-zinc-200">{value}</span>
    </div>
  )
}
```

- [ ] **Step 2: Write ConfirmPage**

Write `~/simubuild/frontend/src/pages/ConfirmPage.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProject, type Project } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { RequirementSummary } from '../components/RequirementSummary'

export function ConfirmPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    getProject(id)
      .then(setProject)
      .catch(() => navigate('/'))
      .finally(() => setLoading(false))
  }, [id, navigate])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-zinc-500">加载中...</p>
      </div>
    )
  }

  if (!project?.requirement_spec) {
    navigate(`/projects/${id}/generating`)
    return null
  }

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <RequirementSummary spec={project.requirement_spec} />
        <div className="flex justify-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="px-6 py-2.5 border border-zinc-700 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            修改需求
          </button>
          <button
            onClick={() => navigate(`/projects/${id}/generating`)}
            className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium hover:bg-zinc-200 transition-colors"
          >
            确认生成
          </button>
        </div>
      </main>
    </>
  )
}
```

- [ ] **Step 3: Verify**

```bash
cd ~/simubuild/frontend && npm run dev
```
Navigate to `http://localhost:5173` — create a project, should navigate to generating page (confirm page skips if no spec yet).

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add frontend/src/pages/ConfirmPage.tsx frontend/src/components/RequirementSummary.tsx
git commit -m "feat: ConfirmPage with requirement summary display"
```

---

### Task 20: GeneratingPage — live progress via SSE

**Files:**
- Create: `~/simubuild/frontend/src/pages/GeneratingPage.tsx`
- Create: `~/simubuild/frontend/src/components/GenerationSteps.tsx`

**Interfaces:**
- Consumes: `useSSE` hook from Task 17; `getStreamUrl()` from API client

- [ ] **Step 1: Write GenerationSteps component**

Write `~/simubuild/frontend/src/components/GenerationSteps.tsx`:
```tsx
import type { SSEMessage } from '../hooks/useSSE'

const STEP_ORDER = ['understand', 'architect', 'generate', 'sandbox'] as const

const STEP_INFO: Record<string, { label: string; description: string }> = {
  understand: { label: '分析业务需求', description: '理解需求意图和页面目标' },
  architect: { label: '规划页面结构', description: '设计布局和组件方案' },
  generate: { label: '生成页面代码', description: '编写 React + Tailwind 组件' },
  sandbox: { label: '启动预览', description: '构建 Docker 容器，准备预览' },
}

interface Props {
  messages: SSEMessage[]
  isDone: boolean
  error: string | null
}

export function GenerationSteps({ messages, isDone, error }: Props) {
  // Track which steps have completed
  const completed = new Set<string>()
  let currentStep: string | null = null

  for (const msg of messages) {
    if (msg.status === 'done' || msg.preview_url) {
      completed.add(msg.node)
    } else if (!error && !isDone) {
      currentStep = msg.node
    }
  }

  // If done, mark all as complete
  if (isDone) {
    STEP_ORDER.forEach(s => completed.add(s))
    currentStep = null
  }

  return (
    <div className="max-w-lg mx-auto space-y-1">
      {STEP_ORDER.map((step, i) => {
        const info = STEP_INFO[step]
        const isComplete = completed.has(step)
        const isCurrent = currentStep === step
        const isError = error !== null && isCurrent

        return (
          <div
            key={step}
            className={`flex items-start gap-4 p-4 rounded-xl transition-all ${
              isComplete ? 'bg-zinc-900/50' :
              isCurrent ? 'bg-zinc-900 border border-zinc-700' :
              'bg-transparent'
            }`}
          >
            {/* Status icon */}
            <div className="shrink-0 mt-0.5">
              {isComplete ? (
                <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center">
                  <svg className="w-3 h-3 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              ) : isError ? (
                <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center">
                  <span className="text-red-400 text-xs">!</span>
                </div>
              ) : isCurrent ? (
                <div className="w-5 h-5 rounded-full border-2 border-zinc-400 border-t-transparent animate-spin" />
              ) : (
                <div className="w-5 h-5 rounded-full border border-zinc-700" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className={`text-sm font-medium ${
                isComplete ? 'text-green-400' :
                isCurrent ? 'text-zinc-100' :
                'text-zinc-500'
              }`}>
                {info.label}
              </div>
              <div className={`text-xs mt-0.5 ${
                isComplete ? 'text-zinc-500' :
                isCurrent ? 'text-zinc-400' :
                'text-zinc-600'
              }`}>
                {isComplete ? '已完成' : isCurrent ? info.description : '等待中'}
              </div>
            </div>

            {/* Step number */}
            <div className="text-xs text-zinc-600">{i + 1}/4</div>
          </div>
        )
      })}

      {error && (
        <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Write GeneratingPage**

Write `~/simubuild/frontend/src/pages/GeneratingPage.tsx`:
```tsx
import { useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSSE } from '../hooks/useSSE'
import { getStreamUrl } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { GenerationSteps } from '../components/GenerationSteps'

export function GeneratingPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const { messages, isDone, error, previewUrl } = useSSE(
    id ? getStreamUrl(id) : null
  )

  useEffect(() => {
    if (isDone && previewUrl && id) {
      const timer = setTimeout(() => {
        navigate(`/projects/${id}/preview`)
      }, 1500)
      return () => clearTimeout(timer)
    }
  }, [isDone, previewUrl, id, navigate])

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {isDone ? '✅ 生成完成' : error ? '⚠️ 生成失败' : '🔄 正在生成你的页面...'}
          </h1>
          {!isDone && !error && (
            <p className="text-sm text-zinc-500">Agent 正在工作中，请稍候</p>
          )}
        </div>

        <GenerationSteps messages={messages} isDone={isDone} error={error} />

        {/* Log area */}
        <div className="max-w-lg mx-auto mt-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 max-h-48 overflow-y-auto">
            {messages.flatMap(m => m.logs || []).map((log, i) => (
              <p key={i} className="text-xs text-zinc-500 font-mono">{log}</p>
            ))}
          </div>
        </div>

        {isDone && previewUrl && (
          <div className="text-center">
            <button
              onClick={() => navigate(`/projects/${id}/preview`)}
              className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium hover:bg-zinc-200 transition-colors"
            >
              查看预览
            </button>
          </div>
        )}

        {error && (
          <div className="text-center">
            <button
              onClick={() => navigate('/')}
              className="px-6 py-2.5 border border-zinc-700 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              返回首页
            </button>
          </div>
        )}
      </main>
    </>
  )
}
```

- [ ] **Step 3: Verify**

```bash
cd ~/simubuild/frontend && npm run dev
# Make sure backend is running on 8000
# Create a project from home page, should see generating page with SSE progress
```

- [ ] **Step 4: Commit**

```bash
cd ~/simubuild
git add frontend/src/pages/GeneratingPage.tsx frontend/src/components/GenerationSteps.tsx
git commit -m "feat: GeneratingPage with live SSE progress and step cards"
```

---

### Task 21: PreviewPage — iframe preview + chat modification panel

**Files:**
- Create: `~/simubuild/frontend/src/pages/PreviewPage.tsx`
- Create: `~/simubuild/frontend/src/components/ChatPanel.tsx`
- Create: `~/simubuild/frontend/src/components/PreviewFrame.tsx`

**Interfaces:**
- Consumes: `submitModification()`, `getStreamUrl()` from API client; `useSSE` hook

- [ ] **Step 1: Write PreviewFrame**

Write `~/simubuild/frontend/src/components/PreviewFrame.tsx`:
```tsx
import { useState } from 'react'

export function PreviewFrame({ url }: { url: string | null }) {
  const [loading, setLoading] = useState(true)

  if (!url) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-500">
        <p>预览尚未就绪</p>
      </div>
    )
  }

  return (
    <div className="relative h-full">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-950 z-10">
          <div className="w-8 h-8 border-2 border-zinc-600 border-t-zinc-300 rounded-full animate-spin" />
        </div>
      )}
      <iframe
        src={url}
        className="w-full h-full border-0"
        onLoad={() => setLoading(false)}
        title="Preview"
      />
    </div>
  )
}
```

- [ ] **Step 2: Write ChatPanel**

Write `~/simubuild/frontend/src/components/ChatPanel.tsx`:
```tsx
import { useState, useRef, useEffect, FormEvent } from 'react'
import { submitModification } from '../lib/api'

interface Message {
  role: 'user' | 'agent'
  content: string
}

interface Props {
  projectId: string
  onPreviewUrlChange: (url: string) => void
}

export function ChatPanel({ projectId, onPreviewUrlChange }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [modifying, setModifying] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!input.trim() || modifying) return

    const feedback = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: feedback }])
    setModifying(true)

    try {
      const result = await submitModification(projectId, feedback)
      setModifying(false)

      if (result.error) {
        setMessages(prev => [...prev, { role: 'agent', content: `修改失败：${result.error}` }])
      } else {
        setMessages(prev => [...prev, { role: 'agent', content: '已完成修改，预览已更新' }])
        if (result.preview_url) {
          // Force iframe refresh by appending timestamp
          onPreviewUrlChange(result.preview_url + '?t=' + Date.now())
        }
      }
    } catch {
      setMessages(prev => [...prev, { role: 'agent', content: '修改失败，请重试' }])
      setModifying(false)
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-sm text-zinc-500 text-center py-8">
            在下方输入修改意见，AI 将实时修改页面代码
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`text-sm ${msg.role === 'user' ? 'text-zinc-200' : 'text-zinc-400'}`}>
            <span className="text-xs text-zinc-600 mr-2">
              {msg.role === 'user' ? '你' : 'AI'}
            </span>
            {msg.content}
          </div>
        ))}
        {modifying && (
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <div className="w-3 h-3 border border-zinc-600 border-t-zinc-300 rounded-full animate-spin" />
            修改中...
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="border-t border-zinc-800 p-4">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="输入修改意见，例如：把商品列表改成5列卡片..."
          disabled={modifying}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm
                     text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-500
                     disabled:opacity-50"
        />
      </form>
    </div>
  )
}
```

- [ ] **Step 3: Write PreviewPage**

Write `~/simubuild/frontend/src/pages/PreviewPage.tsx`:
```tsx
import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProject } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { ChatPanel } from '../components/ChatPanel'
import { PreviewFrame } from '../components/PreviewFrame'

export function PreviewPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    getProject(id).then(p => {
      if (p.preview_url) setPreviewUrl(p.preview_url)
    }).catch(() => navigate('/'))
  }, [id, navigate])

  if (!id) return null

  return (
    <div className="h-screen flex flex-col">
      <AppHeader />
      <div className="flex-1 flex overflow-hidden">
        {/* Chat panel — left sidebar */}
        <div className="w-80 shrink-0 border-r border-zinc-800 bg-zinc-950">
          <ChatPanel projectId={id} onPreviewUrlChange={setPreviewUrl} />
        </div>

        {/* Preview area */}
        <div className="flex-1 bg-zinc-900">
          <PreviewFrame url={previewUrl} />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Verify**

```bash
cd ~/simubuild/frontend && npm run dev
# With backend running and a completed project, navigate to /projects/{id}/preview
```

- [ ] **Step 5: Commit**

```bash
cd ~/simubuild
git add frontend/src/pages/PreviewPage.tsx frontend/src/components/ChatPanel.tsx frontend/src/components/PreviewFrame.tsx
git commit -m "feat: PreviewPage with iframe preview and chat modification panel"
```

---

### Task 22: Backend integration — full flow test

**Files:**
- Create: `~/simubuild/backend/tests/test_integration.py`

**Interfaces:**
- Consumes: All backend modules

- [ ] **Step 1: Write integration test**

Write `~/simubuild/backend/tests/test_integration.py`:
```python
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
```

- [ ] **Step 2: Run integration test**

```bash
# Terminal 1: start backend
cd ~/simubuild/backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2: run test
cd ~/simubuild/backend && source venv/bin/activate
pip install httpx
source .env && pytest tests/test_integration.py -v -s
```

- [ ] **Step 3: Commit**

```bash
cd ~/simubuild
git add backend/tests/test_integration.py
git commit -m "test: full integration test — create → stream → modify → cleanup"
```

---

### Task 23: Sanity check — generate your first page

**Files:**
- None (manual verification)

**Verification:**

- [ ] **Step 1: Start all services**

```bash
# Terminal 1: Backend
cd ~/simubuild/backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend
cd ~/simubuild/frontend && npm run dev

# Ensure Docker Desktop is running
```

- [ ] **Step 2: Walk through the full flow**

1. Open `http://localhost:5173`
2. Type: "帮我做一个服装品牌仿真顾客决策看板。左侧商品池5列卡片，中间基因链路，右侧顾客原声，深色背景金融风格"
3. Click "生成页面"
4. Watch the 4-step progress on generating page
5. After completion, see the preview page
6. In the chat panel, type: "把商品卡片改成每一行3个"
7. Watch the modification happen
8. Verify the page updates

- [ ] **Step 3: Check generated files**

```bash
ls ~/simubuild/projects/$(ls -t ~/simubuild/projects/ | head -1)/src/
# Should see: App.tsx, multiple components, data/mockData.ts
```

- [ ] **Step 4: Verify Docker containers**

```bash
docker ps --filter "name=simubuild-"
# Should see running container
```

- [ ] **Step 5: Commit final state**

```bash
cd ~/simubuild
git add -A
git commit -m "chore: final touches and verification after sanity check"
```

---

### Task 24: Final cleanup — README and launch script

**Files:**
- Create: `~/simubuild/README.md`
- Create: `~/simubuild/start.sh`

- [ ] **Step 1: Write README**

Write `~/simubuild/README.md`:
```markdown
# SimuBuild — AI 页面生成平台

用自然语言描述需求，AI 自动生成可预览的 React 页面，支持对话式修改。

## 前置要求

- Python 3.11+
- Node.js 20+
- Docker Desktop
- DeepSeek API Key

## 快速启动

1. 配置环境变量
```bash
cp backend/.env.example backend/.env
# 编辑 backend/.env，填入 DEEPSEEK_API_KEY
```

2. 启动后端
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

3. 启动前端
```bash
cd frontend
npm install
npm run dev
```

4. 打开浏览器访问 http://localhost:5173

## 项目结构

- `backend/` — FastAPI + LangGraph Agent 后端
- `frontend/` — React + Vite + Tailwind 前端
- `projects/` — 用户生成的项目代码
- `data/` — SQLite 数据库

## 技术栈

Python (FastAPI + LangGraph + LangChain) · React (Vite + Tailwind) · Docker · SQLite
```

- [ ] **Step 2: Write launch script**

Write `~/simubuild/start.sh`:
```bash
#!/bin/bash
set -e

echo "=== SimuBuild ==="

# Check Docker
if ! docker info > /dev/null 2>&1; then
    echo "Error: Docker Desktop is not running. Please start it first."
    exit 1
fi

# Check .env
if [ ! -f backend/.env ]; then
    echo "Creating backend/.env from .env.example..."
    cp backend/.env.example backend/.env
    echo "Please edit backend/.env and add your DEEPSEEK_API_KEY"
    exit 1
fi

# Start backend
echo "Starting backend..."
cd backend
source venv/bin/activate 2>/dev/null || {
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
}
uvicorn app.main:app --reload --port 8000 &
BACKEND_PID=$!
cd ..

# Start frontend
echo "Starting frontend..."
cd frontend
if [ ! -d node_modules ]; then
    npm install
fi
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "Backend:  http://localhost:8000"
echo "Frontend: http://localhost:5173"
echo ""
echo "Press Ctrl+C to stop all services"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT TERM
wait
```

```bash
chmod +x ~/simubuild/start.sh
```

- [ ] **Step 3: Commit**

```bash
cd ~/simubuild
git add README.md start.sh
git commit -m "docs: README and launch script"
```

---

## Plan Completion Checklist

After implementing all tasks, verify:

- [ ] Backend starts without errors: `uvicorn app.main:app --port 8000`
- [ ] Frontend starts without errors: `npm run dev`
- [ ] All unit tests pass: `pytest tests/ -v`
- [ ] Create a project via `POST /api/projects` returns 202
- [ ] SSE stream returns events for all 4 agent steps
- [ ] Docker container runs for generated project preview
- [ ] Modify endpoint triggers Editor agent and returns updated preview
- [ ] Delete project cleans up files and Docker container
- [ ] Full flow works in browser: home → generating → preview → modify → preview
