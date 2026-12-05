@echo off
title Airport Operations Control Center (AOCC) Digital Twin
color 0B
echo ======================================================================
echo    AIRPORT OPERATIONS CONTROL CENTER (AOCC) DIGITAL TWIN LAUNCHER
echo ======================================================================
echo.
echo [1/3] Starting FastAPI Backend (Port 8000)...
start "AOCC - Backend" /min cmd /c "cd /d %~dp0backend && .\venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

echo [2/3] Starting Vite Frontend UI (Port 5173)...
start "AOCC - Frontend" /min cmd /c "cd /d %~dp0frontend && npm run dev"

echo [3/4] Opening Web Browser...
timeout /t 2 /nobreak >nul
start "" http://localhost:5173

echo.
echo ======================================================================
echo   Dashboard UI:   http://localhost:5173
echo   API Swagger:    http://localhost:8000/docs
echo   Live WebSocket: ws://localhost:8000/ws
echo ======================================================================
echo.
echo Both servers are running. You can close this window anytime.
pause
