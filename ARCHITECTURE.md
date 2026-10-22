# J.A.R.V.I.S. 2.0 — System Architecture Document

## 1. Two-Tier Cooperating Architecture

J.A.R.V.I.S. 2.0 separates interface rendering and AI reasoning from local operating-system execution:

1. **JARVIS HUD & AI Brain (`src/` + `server.ts`)**:
   - **Frontend (`src/App.tsx`, `src/components/*`)**: React 19 + TypeScript + Tailwind CSS futuristic robotic HUD with state-driven AI Core reactor, multi-fragment voice utterance assembly, independent Code & Response Studio window, and semantic browser/desktop automation controls.
   - **Trusted Backend (`server.ts`)**: Express + Server-Sent Events (SSE) runtime bound to port `3000`. Keeps all API keys server-side, manages active task cancellation via `TaskController` and `AbortController`, compiles and executes approved C/Python/JS code in an isolated sandbox directory, and collects live OS telemetry.

2. **JARVIS Windows 11 Native Runtime (`windows_runtime/main.py`)**:
   - FastAPI + `psutil` + `pywin32` + `Playwright` local daemon bound strictly to `127.0.0.1:8765`.
   - Enforces application allowlisting (`notepad.exe`, `calc.exe`, `explorer.exe`, `code`, `chrome.exe`, `taskmgr.exe`) and workspace path confinement (`./jarvis_workspace`).

## 2. Multi-Provider AI Brain & Model Auto-Detection

- **OpenAI-Compatible Endpoint (`openai_compatible`)**:
  - Supports configurable `openaiBaseUrl` (e.g., `https://api.openai.com/v1`, `http://localhost:11434/v1` for Ollama, `http://localhost:1234/v1` for LM Studio, vLLM, or custom Argon 4 endpoints).
  - Queries `GET {baseUrl}/models` via `/api/ai/detect-models` to auto-detect available models and populate the HUD model selector.
- **Gemini Server Runtime (`gemini_argon_high`)**:
  - Uses `@google/genai` server-side with `ThinkingLevel.HIGH` for complex STEM and code synthesis.
- **Hybrid Auto-Failover (`hybrid_auto`)**:
  - Routes requests to the configured OpenAI-compatible provider first, falls back to Gemini High-Thinking, and guarantees deterministic verified code generation if offline.

## 3. Global Task Cancellation & Stale-Output Prevention

- Every operation is assigned a unique `requestId` in `TaskController` (`src/core/jarvisCore.ts`).
- Pressing **Stop Task** aborts the active `AbortController`, sends `SIGKILL` to any active sandbox compiler/runner subprocess, transitions the HUD to `cancelled` → `idle`, and rejects any late chunks or completions matching the cancelled `requestId`.
