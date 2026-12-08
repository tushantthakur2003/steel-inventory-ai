#!/bin/zsh
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
export PATH="$HOME/.local/bin:$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

echo "=============================================="
echo " Launching Steel Inventory AI Full Stack App"
echo "=============================================="
echo ""

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  echo ""
  echo "Stopping Steel Inventory AI servers..."
  [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
  exit 0
}

trap cleanup INT TERM EXIT

echo "1. Starting FastAPI Backend on http://127.0.0.1:8000"
(
  cd "$SCRIPT_DIR/backend"
  exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
) &
BACKEND_PID=$!

echo "2. Starting Vite Frontend on http://127.0.0.1:5173"
(
  cd "$SCRIPT_DIR/frontend"
  exec npm run dev -- --host 127.0.0.1 --port 5173
) &
FRONTEND_PID=$!

sleep 3
echo ""
echo "Both servers started!"
echo "Frontend URL:     http://127.0.0.1:5173"
echo "Backend API Docs: http://127.0.0.1:8000/docs"
echo ""
echo "Opening browser... Press Ctrl+C in this window to stop both servers."
open "http://127.0.0.1:5173"

wait
