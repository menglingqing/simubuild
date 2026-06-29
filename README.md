# SimuBuild — AI 页面生成平台（Claude 构建版本）

## 版本信息
- 分支：ecosystem（69 commits）
- 最后提交：`594f1bb fix: Pydantic ConfigDict(extra="allow")`
- 构建时间：2026-06-27

## 核心能力

1. **多 Agent 流水线**：需求分析专家 → 架构设计专家 → 工程化编程专家 → 代码优化专家
2. **仿真顾客调研**：需求分析阶段并行派发 5 个仿真顾客 subagent，用第一人称原声注入需求
3. **Human-in-the-loop**：每一步产出完整文档，用户确认后继续，可返回上一步带反馈
4. **实时预览**：Docker 沙箱运行生成的 React 页面
5. **对话修改**：生成完成后左侧对话区持续修改
6. **数据源上传**：上传 CSV → 自动解析列名 → 注入生成流水线 → 页面用真实数据
7. **广场/生态**：Agent Registry + Marketplace API + 社区 Agent 目录
8. **项目列表**：状态筛选、搜索、删除确认
9. **工作台首页**：左侧导航 + Hero 区 + 快速开始卡片 + 项目网格 + 数据回流走马灯

## 技术栈
- 后端：Python 3.11, FastAPI, LangGraph, LangChain (ChatDeepSeek), SQLAlchemy + SQLite, docker-py
- 前端：React 18, Vite, Tailwind CSS
- 沙箱：Docker (React + Vite + Tailwind)

## 快速启动

```bash
# 1. 后端
cd backend
python3.11 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # 填入 DEEPSEEK_API_KEY
uvicorn app.main:app --reload --port 8000

# 2. 前端
cd frontend
npm install
npm run dev

# 3. 确保 Docker Desktop 已启动
# 4. 浏览器打开 http://localhost:5173
```

## 项目结构
```
backend/
├── app/
│   ├── agents/       # Agent 定义 + Registry + Schema + Subagent
│   ├── api/          # API 路由（projects, steps, stream, marketplace, data_sources）
│   ├── core/         # 配置 + BuilderState
│   ├── db/           # 数据库模型和连接
│   ├── sandbox/      # Docker 沙箱管理和模板
│   └── services/     # 业务逻辑层
frontend/
├── src/
│   ├── components/   # AppShell, ProjectCard, MarketplaceCard 等
│   ├── hooks/        # useSSE
│   ├── lib/          # API 客户端
│   └── pages/        # HomePage, WorkspacePage, ProjectsPage, Marketplace
docs/superpowers/
├── specs/            # 设计规格
└── plans/            # 实施计划
```
