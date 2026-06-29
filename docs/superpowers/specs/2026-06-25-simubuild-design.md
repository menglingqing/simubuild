# SimuBuild — AI 页面生成平台 设计规格说明

> 日期：2026-06-25  
> 状态：设计确认，待编写实施计划

## 1. 产品概述

SimuBuild 是一个垂直场景的 AI 应用生成平台。MVP 阶段仅服务一个场景：**用户用自然语言描述需求，系统自动生成一个可预览的 AI 决策看板页面，并支持对话式修改**。

目标用户：你自己（Mac 本地单用户）。不做多租户、不做权限、不做支付。

## 2. 完整链路

```
用户输入需求
  → 需求理解 Agent (Analyst)
  → 页面架构 Agent (Architect)
  → 代码生成 Agent (Coder)
  → Docker 沙箱预览
  → 用户看预览 + 提修改意见
  → 代码修改 Agent (Editor)
  → Docker 重新构建
  → 循环直到满意
```

用户可以生成任意类型的页面（非固定模板），由 AI 根据需求动态决定页面结构。

## 3. 技术栈

| 层 | 技术 | 理由 |
|----|------|------|
| 前端框架 | React 18 + Vite | 轻量 SPA，无 Node 中间层 |
| 样式 | Tailwind CSS + shadcn/ui | 快速出专业 UI |
| 后端框架 | FastAPI | 原生异步，SSE 支持好 |
| Agent 编排 | LangGraph (StateGraph) | 多 Agent 流水线天然匹配 |
| LLM 接入 | LangChain ChatDeepSeek | 兼容 OpenAI Chat API |
| 模型 | DeepSeek V4 | 性价比高 |
| 代码执行 | Docker SDK for Python | 创建容器、挂载代码、暴露端口 |
| 数据库 | SQLite + SQLAlchemy | 本地单用户，零运维 |
| 文件存储 | 本地文件系统 | 项目代码直接存磁盘 |
| 部署 | Mac 本地 | 单机单用户 |

## 4. 架构总览

```
┌─────────────────────────────────────────────────┐
│                   浏览器                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │
│  │ 对话页    │  │ 预览页    │  │ 项目管理页    │  │
│  │ (输入需求) │  │ (iframe)  │  │ (历史记录)    │  │
│  └──────────┘  └──────────┘  └──────────────┘  │
│         React + Vite + Tailwind + shadcn/ui      │
└──────────────────────┬──────────────────────────┘
                       │ REST API + SSE streaming
┌──────────────────────▼──────────────────────────┐
│              FastAPI 后端 (Python)                │
│                                                   │
│  ┌─────────────────────────────────────────────┐ │
│  │         LangGraph Agent Graph                │ │
│  │                                              │ │
│  │  需求理解 ──→ 页面架构 ──→ 代码生成 ──→ 修改 │ │
│  │  (Analyst)   (Architect)  (Coder)   (Editor) │ │
│  └─────────────────────────────────────────────┘ │
│                                                   │
│  ┌──────────────┐  ┌────────────────────────────┐ │
│  │ 项目存储       │  │ Docker 沙箱管理              │ │
│  │ (SQLite + FS) │  │ (docker-py 创建/销毁容器)    │ │
│  └──────────────┘  └────────────────────────────┘ │
└───────────────────────────────────────────────────┘
```

## 5. Agent Graph 设计

### 5.1 共享 State

```python
class BuilderState(TypedDict):
    user_input: str
    messages: List[dict]
    requirement_spec: Optional[dict]
    page_blueprint: Optional[dict]
    generated_files: Optional[dict]      # {filename: content}
    project_dir: Optional[str]
    modification_request: Optional[str]
    modified_files: Optional[dict]
    status: str                          # analyzing | architecting | coding | running | done | error
    preview_url: Optional[str]
    error: Optional[str]
    iteration_count: int
```

### 5.2 图结构

```
understand → architect → generate → sandbox → human_feedback → modify → sandbox (循环)
                                           └→ END (用户满意)
任意节点异常 → error_handler → retry 或 fail
```

### 5.3 四个 Agent

| Agent | 输入 | 输出 | 核心能力 |
|-------|------|------|---------|
| **Analyst** | 用户原始需求 | `RequirementSpec` JSON | 理解业务意图，提取目标用户、核心问题、数据类型、风格 |
| **Architect** | `RequirementSpec` | `PageBlueprint` JSON | 设计页面布局、组件列表、数据关系 |
| **Coder** | `PageBlueprint` | `{filename: code}` dict | 生成 React + Tailwind + mock 数据完整代码 |
| **Editor** | 已有代码 + 修改意见 | `{filename: modified_code}` dict | 精准定位并修改指定文件和位置 |

## 6. API 设计

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/projects` | 创建项目 + 启动 Agent 流程 → 返回 202 + project_id |
| GET | `/api/projects` | 项目列表 |
| GET | `/api/projects/{id}` | 项目详情 |
| DELETE | `/api/projects/{id}` | 删除项目（含代码目录 + 容器清理） |
| GET | `/api/projects/{id}/stream` | SSE 订阅 Agent 进度 |
| POST | `/api/projects/{id}/modify` | 提交修改意见，触发 Editor |
| GET | `/api/projects/{id}/preview` | 获取沙箱预览 URL |
| GET | `/api/projects/{id}/files` | 查看生成的文件列表 |
| GET | `/api/projects/{id}/files/{path}` | 读取单个文件内容 |

### SSE 流式推送事件类型

- `status` — Agent 步骤进展（node + status + output）
- `log` — Agent 内部日志（可选展示）
- `error` — 异常通知
- `done` — 流程完成（含 preview_url）

## 7. 前端页面

### 7.1 页面路由

| 路由 | 页面 | 核心功能 |
|------|------|---------|
| `/` | 首页 | 输入框 + 示例提示词 + 项目列表 |
| `/projects/{id}/confirm` | 需求确认页 | Analyst 输出展示 + 确认/修改 |
| `/projects/{id}/generating` | 生成中页 | 4 步进度 SSE 实时更新 |
| `/projects/{id}/preview` | 预览页 | 左栏对话修改 + 右栏 iframe 预览 |

### 7.2 组件树

```
App
├── AppHeader
├── HomePage
│   ├── PromptInput
│   ├── ExamplePromptCards
│   └── ProjectList
├── ConfirmPage
│   ├── RequirementSummary
│   └── PromptInput
├── GeneratingPage
│   ├── GenerationSteps
│   │   └── StepCard ×4
│   └── GenerationLog
├── PreviewPage
│   ├── ChatPanel
│   │   ├── MessageList
│   │   └── ModifyInput
│   └── PreviewFrame (iframe)
└── ProjectCard (复用)
```

## 8. Docker 沙箱

### 8.1 容器生命周期

```
创建项目目录 → 写入生成代码 → docker build → docker run → 健康检查 → 返回预览 URL
修改代码 → 直接写入文件 → Vite HMR 热更新 → iframe 自动刷新
关闭项目 → docker stop + docker rm
```

### 8.2 固定模板

Agent 不生成 `package.json`、`vite.config.ts`、`Dockerfile`——这些是固定模板，保证能跑起来。Agent 只生成 `App.tsx`、组件文件和 mock 数据。

### 8.3 安全限制

- 内存限制 512MB
- CPU 限制 50%
- 网络仅 bridge 模式
- 30 分钟闲置自动销毁
- 不挂载宿主机敏感目录

### 8.4 关键模块

```python
class SandboxManager:
    def build_and_run(project_id, project_dir) -> preview_url
    def stop(project_id)
    def rebuild(project_id, project_dir) -> preview_url  # 依赖变化时
    def hot_update(project_id, file_path, new_content)    # 代码变化，Vite HMR 自动生效
    def cleanup_all()                                     # 程序退出清理
```

## 9. 数据存储

### 9.1 数据库表

- **projects** — 项目主表（id, name, prompt, status, preview_url, preview_port, requirement_spec, page_blueprint, created_at, updated_at）
- **conversations** — 对话记录（id, project_id, role, content, created_at）
- **file_snapshots** — 文件版本快照（id, project_id, version, files, created_at）

### 9.2 文件系统

```
~/simubuild/
├── backend/          ← Python 后端代码
├── frontend/         ← React 前端代码
├── projects/         ← 用户生成的项目代码
│   └── {project_id}/
│       ├── src/      ← Agent 生成的代码
│       └── Dockerfile
└── data/
    └── simubuild.db  ← SQLite 数据库
```

## 10. 错误处理

### 10.1 错误码

| Code | HTTP | 含义 |
|------|------|------|
| `INVALID_INPUT` | 400 | 用户输入不合法 |
| `PROJECT_NOT_FOUND` | 404 | 项目不存在 |
| `LLM_TIMEOUT` | 502 | 模型超时 |
| `LLM_FORMAT_ERROR` | 502 | 模型返回格式无法解析 |
| `SANDBOX_BUILD_FAIL` | 500 | Docker 构建失败 |
| `SANDBOX_TIMEOUT` | 500 | 容器启动超时 |
| `PORT_EXHAUSTED` | 500 | 端口用完 |
| `INTERNAL_ERROR` | 500 | 未分类内部错误 |

### 10.2 容错策略

- LLM 调用：tenacity 重试 3 次，指数退避
- LangGraph 内置 error_handler 节点，区分可重试/不可重试错误
- Docker 端口冲突：自动换端口重试
- 容器启动：轮询健康检查，30s 超时
- 前端每个页面三种状态：Loading / Success / Error（含错误详情 + 重试按钮）

## 11. 不做什么（MVP 红线）

- 不做完整在线 IDE
- 不做多语言框架支持
- 不做多人协作 / 权限 / 多租户
- 不做支付 / 计费
- 不做插件市场
- 不做后端代码生成
- 不上云——纯本地

## 12. 开发阶段

| 阶段 | 内容 | 验证标准 |
|------|------|---------|
| 1. 骨架 | FastAPI health check + Vite 空页面 | 两个进程都跑起来 |
| 2. Agent 链 | 4 个 Agent + Graph + SSE | curl 发 prompt，看 SSE 返回 |
| 3. 沙箱 | Docker 管理 + 固定模板 | 容器启动，浏览器看到页面 |
| 4. 前端对接 | 4 个页面 + SSE hook + API | 浏览器走通完整流程 |
| 5. 验收 | 用工具生成第一个"爆款基因决策看板" | 完整闭环跑通 |
