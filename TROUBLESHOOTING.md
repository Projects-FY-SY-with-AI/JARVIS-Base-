# J.A.R.V.I.S. 2.0 — Troubleshooting Guide

## 1. OpenAI-Compatible `/models` Auto-Detection Returns an Error
- **Cause**: The configured `API Base URL` is unreachable from the backend host or requires a valid Bearer credential.
- **Resolution**: Verify the Base URL includes `/v1` if required by your provider (e.g., `http://localhost:11434/v1` for Ollama or `https://api.openai.com/v1`), enter your credential in **Settings → AI Brain**, and click **Auto-Detect Models** again. You can also type any custom model identifier directly.

## 2. C Code Compilation Reports Missing `gcc` on Windows
- **Cause**: MinGW-w64 / GCC is not on the system `PATH`.
- **Resolution**: Install MinGW-w64 (`winget install BrechtSanders.WinLibs.POSIX.UCRT`) and verify `gcc --version` succeeds in a terminal.

## 3. Microphone Capture Unavailable in Headless / Iframe Preview
- **Cause**: Browser microphone permission was blocked or no physical audio input device is attached.
- **Resolution**: Grant microphone permission in browser site settings, or click **Test Multi-Part Voice** inside the HUD to test the multi-fragment utterance assembler and wake-word pipeline deterministically.
