# Launch both AeroCore AOCC Digital Twin servers in separate PowerShell windows
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting AOCC Backend (FastAPI + SQLite + WebSocket) on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; .\venv\Scripts\uvicorn main:app --host 0.0.0.0 --port 8000"

Write-Host "Starting AOCC Frontend (React + Vite) on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; npm run dev -- --host --port 5173"

Start-Sleep -Seconds 3
Start-Process "http://localhost:5173"
