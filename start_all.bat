@echo off
echo ==============================================
echo  Launching Steel Inventory AI Full Stack App
echo ==============================================
echo.
echo 1. Starting FastAPI Backend on http://127.0.0.1:8000
start "Steel Inventory AI - Backend" cmd /k "cd /d %~dp0backend && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

echo 2. Starting Vite Frontend on http://127.0.0.1:5173
start "Steel Inventory AI - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev -- --host 127.0.0.1 --port 5173"

echo.
echo Both servers started!
echo Frontend URL: http://127.0.0.1:5173
echo Backend API Docs: http://127.0.0.1:8000/docs
echo.
pause
