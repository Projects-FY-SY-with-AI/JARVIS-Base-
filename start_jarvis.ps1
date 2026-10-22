# J.A.R.V.I.S. 2.0 — Windows 11 PowerShell Development & Production Launcher
$ErrorActionPreference = "Stop"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  J.A.R.V.I.S. 2.0 — AI Desktop Assistant & Windows Runtime" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

if (Get-Command python -ErrorAction SilentlyContinue) {
    Write-Host "[1/2] Starting Local Python FastAPI Runtime (127.0.0.1:8765)..." -ForegroundColor DarkCyan
    Start-Process python -ArgumentList "windows_runtime/main.py" -WindowStyle Minimized
}

Write-Host "[2/2] Starting J.A.R.V.I.S. 2.0 HUD & AI Brain on http://localhost:3000..." -ForegroundColor Green
Start-Process "http://localhost:3000"
npm run dev
