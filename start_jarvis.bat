@echo off
TITLE J.A.R.V.I.S. 2.0 — Windows 11 Desktop Runtime & HUD Launcher
echo ============================================================================
echo   J.A.R.V.I.S. 2.0 — Futuristic AI Desktop Assistant (Windows 11)
echo ============================================================================

REM 1. Start Python Local Desktop Runtime on 127.0.0.1:8765 if Python 3.11+ is available
where python >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo [1/2] Starting Python Local Desktop Automation Runtime on 127.0.0.1:8765...
    start "JARVIS Python Runtime" /MIN python windows_runtime\main.py
) else (
    echo [WARN] Python 3.11+ not found on PATH. Running Node.js unified local runtime.
)

REM 2. Start J.A.R.V.I.S. 2.0 HUD & AI Brain Server on http://localhost:3000
echo [2/2] Launching J.A.R.V.I.S. 2.0 HUD & AI Brain Server on http://localhost:3000...
start "" http://localhost:3000
npm run dev
