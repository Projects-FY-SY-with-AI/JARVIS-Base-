# J.A.R.V.I.S. 2.0 — Futuristic AI Desktop Assistant

A voice-controlled and text-controlled personal desktop assistant for Windows 11 and Google AI Studio, featuring an OpenAI-compatible & Gemini High-Thinking AI Brain, language-preserving code synthesis with safe GCC/Python sandbox execution, semantic browser DOM targeting, and global task cancellation.

## Quick Start (Google AI Studio / Linux / macOS)

```bash
npm install
npm run test
npm run dev
```

Open `http://localhost:3000`.

## Quick Start on Windows 11

1. Install **Node.js 20+**, **Python 3.11+**, and **MinGW-w64 (GCC)** (optional, for local C compilation).
2. Install Python runtime dependencies:
   ```powershell
   pip install -r windows_runtime/requirements.txt
   playwright install chromium
   ```
3. Launch both the Windows Local Runtime and the J.A.R.V.I.S. HUD:
   - Double-click `start_jarvis.bat`, or run in PowerShell:
     ```powershell
     .\start_jarvis.ps1
     ```

## Configuring the AI Brain (OpenAI-Compatible & Auto-Detect Models)

1. Click **Configure Brain** in the top navigation bar.
2. Choose between:
   - **OpenAI-Compatible Endpoint** (Argon 4, OpenAI, Ollama, vLLM, LM Studio, OpenRouter)
   - **Gemini High-Thinking Runtime**
   - **Hybrid Multi-Brain (Recommended)**
3. Enter your **API Base URL** and optional **Bearer Credential** (stored strictly in backend memory, never in browser `localStorage`).
4. Click **Auto-Detect Models** to query `{baseUrl}/models` and select your target model from the dropdown or enter a custom model ID.
