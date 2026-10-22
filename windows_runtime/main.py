"""
J.A.R.V.I.S. 2.0 — Native Windows 11 Desktop Runtime (FastAPI + psutil + pywin32 + Playwright)
Binds strictly to 127.0.0.1:8765 for secure local desktop control.
"""

import os
import sys
import time
import asyncio
import platform
import subprocess
from pathlib import Path
from typing import Optional, Dict, Any, List
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    import psutil
except ImportError:
    psutil = None

app = FastAPI(title="J.A.R.V.I.S. 2.0 Windows Local Runtime", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

WORKSPACE_DIR = Path(os.environ.get("JARVIS_WORKSPACE_DIR", "./jarvis_workspace")).resolve()
WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_WINDOWS_APPS: Dict[str, str] = {
    "notepad": "notepad.exe",
    "calculator": "calc.exe",
    "calc": "calc.exe",
    "file explorer": "explorer.exe",
    "explorer": "explorer.exe",
    "vs code": "code",
    "chrome": "chrome.exe",
    "task manager": "taskmgr.exe",
}


class AppLaunchRequest(BaseModel):
    app_name: str


class FileOperationRequest(BaseModel):
    action: str  # list | read | write | delete
    relative_path: str
    content: Optional[str] = None
    confirmed: bool = False


@app.get("/health")
async def health_check() -> Dict[str, Any]:
    return {
        "status": "online",
        "platform": platform.platform(),
        "python_version": sys.version,
        "psutil_available": psutil is not None,
        "workspace_dir": str(WORKSPACE_DIR),
    }


@app.get("/telemetry")
async def system_telemetry() -> Dict[str, Any]:
    if psutil is None:
        return {
            "platform": platform.platform(),
            "error": "psutil not installed; run pip install -r windows_runtime/requirements.txt",
        }
    vm = psutil.virtual_memory()
    disk = psutil.disk_usage(str(WORKSPACE_DIR))
    batt = psutil.sensors_battery() if hasattr(psutil, "sensors_battery") else None
    return {
        "timestamp": int(time.time() * 1000),
        "platform": platform.platform(),
        "cpu_percent": psutil.cpu_percent(interval=0.1),
        "cpu_cores": psutil.cpu_count(logical=True),
        "memory_used_bytes": vm.used,
        "memory_total_bytes": vm.total,
        "memory_percent": vm.percent,
        "disk_used_bytes": disk.used,
        "disk_total_bytes": disk.total,
        "disk_percent": disk.percent,
        "uptime_seconds": int(time.time() - psutil.boot_time()),
        "battery_percent": batt.percent if batt else None,
        "battery_charging": batt.power_plugged if batt else None,
    }


@app.post("/desktop/launch")
async def launch_application(req: AppLaunchRequest) -> Dict[str, Any]:
    key = req.app_name.strip().lower()
    if key not in ALLOWED_WINDOWS_APPS:
        raise HTTPException(status_code=403, detail=f"Application '{req.app_name}' is not in the approved allowlist.")

    executable = ALLOWED_WINDOWS_APPS[key]
    if sys.platform == "win32":
        subprocess.Popen([executable], shell=False)
        return {"launched": True, "executable": executable, "platform": "win32"}
    else:
        return {
            "launched": False,
            "executable": executable,
            "platform": sys.platform,
            "note": "Host is not Windows 11; command validated against allowlist.",
        }


@app.post("/files/operation")
async def file_operation(req: FileOperationRequest) -> Dict[str, Any]:
    target = (WORKSPACE_DIR / req.relative_path).resolve()
    if not str(target).startswith(str(WORKSPACE_DIR)):
        raise HTTPException(status_code=403, detail="Path traversal outside workspace is prohibited.")

    if req.action == "list":
        items = [p.name for p in WORKSPACE_DIR.iterdir() if not p.name.startswith(".")]
        return {"files": items}
    elif req.action == "write":
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(req.content or "", encoding="utf-8")
        return {"saved": str(target)}
    elif req.action == "read":
        if not target.exists():
            raise HTTPException(status_code=404, detail="File not found")
        return {"content": target.read_text(encoding="utf-8")}
    elif req.action == "delete":
        if not req.confirmed:
            raise HTTPException(status_code=403, detail="Explicit user confirmation required for file deletion.")
        if target.exists():
            target.unlink()
        return {"deleted": str(target)}

    raise HTTPException(status_code=400, detail=f"Unsupported file action: {req.action}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8765)
