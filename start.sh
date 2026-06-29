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
