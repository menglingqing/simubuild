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
