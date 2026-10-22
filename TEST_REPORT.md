# J.A.R.V.I.S. 2.0 — Automated Test & Verification Report

## 1. Unit & Integration Test Suite (`src/core/jarvisCore.test.ts`)

Executed via `tsx --test src/core/jarvisCore.test.ts`:

- **PASS**: `Part 8: C prime-checking request preserves C language and never substitutes Python`
- **PASS**: `Part 8: Python is generated only when Python is explicitly requested`
- **PASS**: `Part 8: C++ is distinguished accurately from C`
- **PASS**: `Part 4 & 8: Multi-fragment speech requests are assembled before execution`
- **PASS**: `Part 4: Background conversation without wake word and low-confidence noise are ignored`
- **PASS**: `Part 5: Global Stop/Cancel prevents cancelled operations from applying stale results`
- **PASS**: `Part 10: Semantic browser targeting resolves ordinal result and detects ambiguity`
- **PASS**: `Part 14 & 17: Security validators block path traversal and unapproved shell commands`
- **PASS**: `Part 12: WhatsApp message commands require explicit confirmation before sending`
- **PASS**: `Part 8: Code extraction separates markdown fences from explanation and validates language`

## 2. Known Environment Limitations

- In the Linux container preview environment, native Windows `.exe` binaries (`notepad.exe`, `calc.exe`, `explorer.exe`) cannot be spawned as GUI windows; requests are validated against the allowlist and logged, while `windows_runtime/main.py` executes them natively when launched on Windows 11 via `start_jarvis.bat`.
- Real C (`gcc`) and Python (`python3`) code compilation and sandboxed execution are fully tested and operational in this environment.
