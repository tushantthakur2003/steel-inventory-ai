@echo off
echo ==============================================
echo  Starting Steel Inventory AI - Vite Frontend
echo ==============================================
cd /d "%~dp0frontend"
npm run dev -- --host 127.0.0.1 --port 5173
pause
