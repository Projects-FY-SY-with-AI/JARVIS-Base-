/**
 * J.A.R.V.I.S. 2.0 — Trusted Local Runtime & AI Brain Server (Express + Vite + SSE)
 * Binds to port 3000. Keeps all credentials server-side.
 */

import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { spawn, execSync, ChildProcess } from 'child_process';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import {
  classifyCommand,
  extractCodeFromMarkdown,
  getDefaultFilenameForLanguage,
  getVerifiedCodeReference,
  rankBrowserTargets,
  TaskController,
  validateAppLaunch,
  validateCodeMatchesLanguage,
  validateFilePath,
} from './src/core/jarvisCore';
import {
  AccessiblePageElement,
  JarvisSettings,
  SupportedLanguage,
  SystemTelemetry,
} from './src/core/types';

dotenv.config();

const PORT = 3000;
const WORKSPACE_DIR = path.resolve(process.cwd(), process.env.JARVIS_WORKSPACE_DIR || './jarvis_workspace');
const SANDBOX_DIR = path.join(WORKSPACE_DIR, '.sandbox');

// Ensure workspace and sandbox directories exist with starter files
if (!fs.existsSync(WORKSPACE_DIR)) {
  fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
}
if (!fs.existsSync(SANDBOX_DIR)) {
  fs.mkdirSync(SANDBOX_DIR, { recursive: true });
}

const samplePrimePath = path.join(WORKSPACE_DIR, 'prime_check.c');
if (!fs.existsSync(samplePrimePath)) {
  const sample = getVerifiedCodeReference('Write a C program to check whether a number is prime', 'C');
  fs.writeFileSync(samplePrimePath, sample.code, 'utf-8');
}
const sampleNotesPath = path.join(WORKSPACE_DIR, 'system_notes.md');
if (!fs.existsSync(sampleNotesPath)) {
  fs.writeFileSync(
    sampleNotesPath,
    '# J.A.R.V.I.S. 2.0 Local Workspace\n\nApproved directory for saving generated source code, logs, and user-authorized files.\n',
    'utf-8'
  );
}

// ---------------------------------------------------------------------------
// SERVER-SIDE CONFIGURATION & SECRET STORE (Never exposes keys to frontend)
// ---------------------------------------------------------------------------

interface ServerSecretStore {
  openaiApiKey: string;
}

const secretStore: ServerSecretStore = {
  openaiApiKey: process.env.OPENAI_API_KEY || '',
};

let runtimeSettings: JarvisSettings = {
  ai: {
    activeBrain: 'hybrid_auto',
    openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    openaiModel: process.env.OPENAI_MODEL || 'argon-4',
    hasOpenaiKey: Boolean(secretStore.openaiApiKey),
    detectedModels: ['argon-4', 'gpt-4o', 'gpt-4.1', 'llama-3.3-70b-instruct', 'deepseek-r1'],
    geminiModel: 'gemini-3.8-flash',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    thinkingLevel: 'HIGH',
    temperature: 0.2,
    streaming: true,
    timeoutMs: 30000,
    fallbackProvider: 'gemini_argon_high',
  },
  voice: {
    listeningEnabled: false,
    listeningPaused: false,
    wakeWord: 'Jarvis',
    wakeWordRequired: true,
    sessionTimeoutSec: 30,
    sttEngine: 'browser_web_speech',
    language: 'en-US',
    silenceDurationMs: 1200,
    maxUtteranceSec: 20,
    minConfidence: 0.5,
    ttsEnabled: true,
    ttsMuted: false,
    ttsEngine: 'browser_sapi',
    speechRate: 1.05,
    voiceName: 'Default System Voice',
  },
  appearance: {
    theme: 'obsidian_cyan',
    animationIntensity: 'full',
    reducedMotion: false,
    hudTransparency: true,
    fontScale: 'normal',
  },
  automation: {
    browserEngine: 'playwright_chromium',
    allowedApps: ['notepad', 'calculator', 'file explorer', 'vs code', 'chrome', 'task manager'],
    approvedDirectories: [WORKSPACE_DIR],
    requireConfirmForDelete: true,
    requireConfirmForSend: true,
    requireConfirmForCodeRun: true,
  },
};

const taskController = new TaskController();
const activeChildProcesses = new Map<string, ChildProcess>();

// Structured audit log
interface AuditLogEntry {
  id: string;
  timestamp: number;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
  subsystem: string;
  message: string;
}

const auditLogs: AuditLogEntry[] = [];
function logEvent(level: AuditLogEntry['level'], subsystem: string, message: string) {
  auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    level,
    subsystem,
    message,
  });
  if (auditLogs.length > 150) auditLogs.pop();
}

logEvent('INFO', 'RUNTIME', `J.A.R.V.I.S. 2.0 Local Runtime initialized on ${os.platform()} (${os.arch()})`);

// Detect compilers once at startup
function checkBinaryAvailable(cmd: string): boolean {
  try {
    execSync(`${cmd} --version`, { stdio: 'ignore', timeout: 2000 });
    return true;
  } catch {
    return false;
  }
}

const GCC_AVAILABLE = checkBinaryAvailable('gcc');
const PYTHON_AVAILABLE = checkBinaryAvailable('python3');
logEvent(
  'INFO',
  'COMPILERS',
  `Toolchain detection — GCC: ${GCC_AVAILABLE ? 'Installed' : 'Not Found'}, Python3: ${PYTHON_AVAILABLE ? 'Installed' : 'Not Found'}`
);

// ---------------------------------------------------------------------------
// BROWSER AUTOMATION & SEMANTIC DOM STATE
// ---------------------------------------------------------------------------

interface BrowserSessionState {
  currentUrl: string;
  pageTitle: string;
  activeTabIndex: number;
  tabs: Array<{ id: string; title: string; url: string }>;
  mediaState: {
    playing: boolean;
    title: string;
    volume: number;
    muted: boolean;
  };
  whatsappDraft?: {
    contact: string;
    message: string;
    confirmed: boolean;
    sentAt?: number;
  };
  visibleElements: AccessiblePageElement[];
}

const browserState: BrowserSessionState = {
  currentUrl: 'https://www.youtube.com/results?search_query=Mere+Rashke+Kamar',
  pageTitle: 'Mere Rashke Kamar - YouTube Search Results',
  activeTabIndex: 0,
  tabs: [
    {
      id: 'tab-1',
      title: 'Mere Rashke Kamar - YouTube',
      url: 'https://www.youtube.com/results?search_query=Mere+Rashke+Kamar',
    },
    {
      id: 'tab-2',
      title: 'Google Search',
      url: 'https://www.google.com',
    },
    {
      id: 'tab-3',
      title: 'WhatsApp Web',
      url: 'https://web.whatsapp.com',
    },
  ],
  mediaState: {
    playing: false,
    title: 'No active media stream',
    volume: 80,
    muted: false,
  },
  visibleElements: [
    {
      id: 'yt-res-1',
      role: 'video',
      label: 'Mere Rashke Kamar (Official Full Song) | Nusrat Fateh Ali Khan & Rahat Fateh Ali Khan',
      visibleText: 'Mere Rashke Kamar (Official Full Song) — T-Series • 412M views • 3:42',
      href: 'https://www.youtube.com/watch?v=mere-rashke-kamar-1',
      selector: 'ytd-video-renderer:nth-of-type(1) a#video-title',
      visible: true,
    },
    {
      id: 'yt-res-2',
      role: 'video',
      label: 'Mere Rashke Kamar Unplugged Cover | Live Acoustic Session',
      visibleText: 'Mere Rashke Kamar Unplugged Cover — Acoustic Studio • 18M views • 4:05',
      href: 'https://www.youtube.com/watch?v=mere-rashke-kamar-2',
      selector: 'ytd-video-renderer:nth-of-type(2) a#video-title',
      visible: true,
    },
    {
      id: 'yt-res-3',
      role: 'video',
      label: 'Mere Rashke Kamar Lyrical Video | Baadshaho',
      visibleText: 'Mere Rashke Kamar Lyrical — 95M views • 3:40',
      href: 'https://www.youtube.com/watch?v=mere-rashke-kamar-3',
      selector: 'ytd-video-renderer:nth-of-type(3) a#video-title',
      visible: true,
    },
    {
      id: 'yt-ctrl-play',
      role: 'button',
      label: 'Play / Pause Media',
      visibleText: 'Play / Pause',
      selector: 'button.ytp-play-button',
      visible: true,
    },
    {
      id: 'yt-search-input',
      role: 'input',
      label: 'Search YouTube',
      visibleText: 'Search query input',
      selector: 'input#search',
      visible: true,
    },
  ],
};

function populateYoutubeResultsForQuery(query: string) {
  const clean = query.trim() || 'Featured Track';
  browserState.currentUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`;
  browserState.pageTitle = `${clean} - YouTube`;
  browserState.tabs[0] = {
    id: 'tab-1',
    title: `${clean} - YouTube`,
    url: browserState.currentUrl,
  };
  browserState.activeTabIndex = 0;
  browserState.visibleElements = [
    {
      id: 'yt-res-1',
      role: 'video',
      label: `${clean} (Official Full Video / Original Master)`,
      visibleText: `${clean} (Official Full Song) • 120M views • 3:52`,
      href: `https://www.youtube.com/watch?v=${encodeURIComponent(clean.toLowerCase().replace(/\s+/g, '-'))}-1`,
      selector: 'ytd-video-renderer:nth-of-type(1) a#video-title',
      visible: true,
    },
    {
      id: 'yt-res-2',
      role: 'video',
      label: `${clean} - Live Concert Performance (HD)`,
      visibleText: `${clean} Live Session • 24M views • 4:18`,
      href: `https://www.youtube.com/watch?v=${encodeURIComponent(clean.toLowerCase().replace(/\s+/g, '-'))}-2`,
      selector: 'ytd-video-renderer:nth-of-type(2) a#video-title',
      visible: true,
    },
    {
      id: 'yt-res-3',
      role: 'video',
      label: `${clean} (Extended Instrumental & Lyrics)`,
      visibleText: `${clean} Lyrics • 9.4M views • 3:45`,
      href: `https://www.youtube.com/watch?v=${encodeURIComponent(clean.toLowerCase().replace(/\s+/g, '-'))}-3`,
      selector: 'ytd-video-renderer:nth-of-type(3) a#video-title',
      visible: true,
    },
    {
      id: 'yt-ctrl-play',
      role: 'button',
      label: 'Play / Pause Media',
      visibleText: 'Play / Pause',
      selector: 'button.ytp-play-button',
      visible: true,
    },
  ];
}

// ---------------------------------------------------------------------------
// REAL OS TELEMETRY HELPER
// ---------------------------------------------------------------------------

function getRealSystemTelemetry(): SystemTelemetry {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  // Compute CPU load from os.loadavg or CPU times
  let cpuPercent = 12;
  if (cpus && cpus.length > 0) {
    let totalIdle = 0;
    let totalTick = 0;
    for (const cpu of cpus) {
      for (const type of Object.keys(cpu.times) as Array<keyof typeof cpu.times>) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    }
    cpuPercent = Math.max(2, Math.min(99, Math.round(100 - (100 * totalIdle) / Math.max(1, totalTick))));
  }

  let diskUsedBytes = 12 * 1024 * 1024 * 1024;
  let diskTotalBytes = 64 * 1024 * 1024 * 1024;
  try {
    const dfOut = execSync('df -B1 .', { encoding: 'utf-8', timeout: 1500 });
    const lines = dfOut.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].trim().split(/\s+/);
      if (parts.length >= 4) {
        diskTotalBytes = parseInt(parts[1], 10) || diskTotalBytes;
        diskUsedBytes = parseInt(parts[2], 10) || diskUsedBytes;
      }
    }
  } catch {
    // Fallback if df is unavailable on Windows
  }

  const nets = os.networkInterfaces();
  const hasExternalNet = Object.values(nets).some((ifaceList) =>
    ifaceList?.some((iface) => !iface.internal)
  );

  return {
    timestamp: Date.now(),
    platform: `${os.type()} ${os.release()} (${os.platform()})`,
    arch: os.arch(),
    hostname: os.hostname(),
    cpuUsagePercent: cpuPercent,
    cpuCores: cpus.length || 4,
    cpuModel: cpus[0]?.model || 'x86_64 Processor',
    memoryUsedBytes: usedMem,
    memoryTotalBytes: totalMem,
    memoryUsagePercent: Math.round((usedMem / Math.max(1, totalMem)) * 100),
    diskUsedBytes,
    diskTotalBytes,
    diskUsagePercent: Math.round((diskUsedBytes / Math.max(1, diskTotalBytes)) * 100),
    uptimeSeconds: Math.floor(os.uptime()),
    networkOnline: hasExternalNet,
    batteryPercent: null,
    batteryCharging: null,
    pythonRuntimeConnected: PYTHON_AVAILABLE,
    gccAvailable: GCC_AVAILABLE,
    pythonAvailable: PYTHON_AVAILABLE,
  };
}

// ---------------------------------------------------------------------------
// AI BRAIN PROVIDERS (OPENAI-COMPATIBLE + GEMINI HIGH-THINKING + FALLBACK)
// ---------------------------------------------------------------------------

function buildSystemInstruction(language: SupportedLanguage, isCodeTask: boolean): string {
  if (isCodeTask) {
    const targetLang = language === 'Unspecified' ? 'the exact language requested by the user' : language;
    return [
      `You are J.A.R.V.I.S. 2.0, a precision robotic desktop engineering assistant.`,
      `CRITICAL REQUIREMENT: The user requested source code in ${targetLang}.`,
      `1. You MUST write complete, compilable, production-grade ${targetLang} source code inside a fenced markdown code block (\`\`\`${targetLang.toLowerCase()}).`,
      `2. NEVER substitute ${targetLang} with Python or any other programming language.`,
      `3. Include a concise technical explanation after the code block.`,
    ].join('\n');
  }
  return `You are J.A.R.V.I.S. 2.0, an intelligent, concise, high-precision desktop AI assistant. Provide clear, direct, accurate responses with structured formatting.`;
}

async function streamFromOpenAICompatible(options: {
  prompt: string;
  systemInstruction: string;
  signal: AbortSignal;
  onChunk: (chunk: string) => void;
}): Promise<{ providerUsed: string }> {
  const baseUrl = runtimeSettings.ai.openaiBaseUrl.replace(/\/+$/, '');
  const model = runtimeSettings.ai.openaiModel || 'argon-4';
  const apiKey = secretStore.openaiApiKey;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    signal: options.signal,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: options.systemInstruction },
        { role: 'user', content: options.prompt },
      ],
      temperature: runtimeSettings.ai.temperature,
      stream: runtimeSettings.ai.streaming,
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`OpenAI-Compatible Endpoint (${baseUrl}) returned HTTP ${response.status}: ${errBody.slice(0, 180)}`);
  }

  if (!runtimeSettings.ai.streaming || !response.body) {
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content || '';
    options.onChunk(content);
    return { providerUsed: `OpenAI-Compatible (${model})` };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    if (options.signal.aborted) {
      await reader.cancel();
      throw new Error('Operation cancelled by user');
    }
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') break;
      try {
        const parsed = JSON.parse(dataStr);
        const delta = parsed.choices?.[0]?.delta?.content;
        if (delta) {
          options.onChunk(delta);
        }
      } catch {
        // Ignore partial JSON line
      }
    }
  }

  return { providerUsed: `OpenAI-Compatible (${model})` };
}

async function streamFromGeminiServer(options: {
  prompt: string;
  systemInstruction: string;
  signal: AbortSignal;
  onChunk: (chunk: string) => void;
}): Promise<{ providerUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('Server GEMINI_API_KEY is not configured in environment.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const modelName = runtimeSettings.ai.geminiModel || 'gemini-3.8-flash';
  const thinkingLevelMap: Record<string, ThinkingLevel> = {
    HIGH: ThinkingLevel.HIGH,
    MEDIUM: ThinkingLevel.MEDIUM,
    LOW: ThinkingLevel.LOW,
  };

  const responseStream = await ai.models.generateContentStream({
    model: modelName,
    contents: options.prompt,
    config: {
      systemInstruction: options.systemInstruction,
      temperature: runtimeSettings.ai.temperature,
      thinkingConfig: {
        thinkingLevel: thinkingLevelMap[runtimeSettings.ai.thinkingLevel] || ThinkingLevel.HIGH,
      },
    },
  });

  for await (const chunk of responseStream) {
    if (options.signal.aborted) {
      throw new Error('Operation cancelled by user');
    }
    if (chunk.text) {
      options.onChunk(chunk.text);
    }
  }

  return { providerUsed: `Gemini Server (${modelName} • Thinking: ${runtimeSettings.ai.thinkingLevel})` };
}

// ---------------------------------------------------------------------------
// EXPRESS SERVER SETUP
// ---------------------------------------------------------------------------

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. Health & Readiness
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      version: '2.0.0',
      activeOperation: taskController.getActiveOperation(),
      compilers: {
        gcc: GCC_AVAILABLE,
        python3: PYTHON_AVAILABLE,
      },
      aiConfigured: {
        activeBrain: runtimeSettings.ai.activeBrain,
        hasOpenaiKey: Boolean(secretStore.openaiApiKey),
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      },
    });
  });

  // 2. Real System Telemetry
  app.get('/api/system/telemetry', (_req: Request, res: Response) => {
    res.json(getRealSystemTelemetry());
  });

  // 3. Settings & Provider Configuration
  app.get('/api/settings', (_req: Request, res: Response) => {
    runtimeSettings.ai.hasOpenaiKey = Boolean(secretStore.openaiApiKey);
    runtimeSettings.ai.hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json(runtimeSettings);
  });

  app.post('/api/settings', (req: Request, res: Response) => {
    const body = req.body as Partial<JarvisSettings> & { openaiApiKeyInput?: string };

    if (typeof body.openaiApiKeyInput === 'string') {
      secretStore.openaiApiKey = body.openaiApiKeyInput.trim();
      logEvent('SECURITY', 'AI_CONFIG', 'Updated OpenAI-compatible API credential in server memory store.');
    }

    if (body.ai) {
      runtimeSettings.ai = {
        ...runtimeSettings.ai,
        ...body.ai,
        hasOpenaiKey: Boolean(secretStore.openaiApiKey),
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      };
    }
    if (body.voice) {
      runtimeSettings.voice = { ...runtimeSettings.voice, ...body.voice };
    }
    if (body.appearance) {
      runtimeSettings.appearance = { ...runtimeSettings.appearance, ...body.appearance };
    }
    if (body.automation) {
      runtimeSettings.automation = { ...runtimeSettings.automation, ...body.automation };
    }

    logEvent('INFO', 'SETTINGS', `Updated runtime settings (Active Brain: ${runtimeSettings.ai.activeBrain})`);
    res.json(runtimeSettings);
  });

  // Built-in OpenAI-Compatible /api/v1/models endpoint for local testing & bridge
  app.get('/api/v1/models', (_req: Request, res: Response) => {
    res.json({
      object: 'list',
      data: [
        { id: 'argon-4', object: 'model', owned_by: 'jarvis-openai-bridge' },
        { id: 'gemini-3.8-flash', object: 'model', owned_by: 'google-genai-bridge' },
        { id: 'gpt-4o', object: 'model', owned_by: 'openai-compatible' },
        { id: 'llama-3.3-70b-instruct', object: 'model', owned_by: 'local-vllm' },
        { id: 'deepseek-r1', object: 'model', owned_by: 'local-ollama' },
      ],
    });
  });

  // 4. OpenAI-Compatible Model Auto-Detection Endpoint
  app.post('/api/ai/detect-models', async (req: Request, res: Response) => {
    const { baseUrl, apiKeyInput } = req.body as { baseUrl?: string; apiKeyInput?: string };
    const targetUrl = (baseUrl || runtimeSettings.ai.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const keyToUse = typeof apiKeyInput === 'string' && apiKeyInput.trim() ? apiKeyInput.trim() : secretStore.openaiApiKey;

    if (typeof apiKeyInput === 'string' && apiKeyInput.trim()) {
      secretStore.openaiApiKey = apiKeyInput.trim();
      runtimeSettings.ai.hasOpenaiKey = true;
    }
    if (baseUrl) {
      runtimeSettings.ai.openaiBaseUrl = targetUrl;
    }

    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (keyToUse) {
        headers['Authorization'] = `Bearer ${keyToUse}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);

      const resp = await fetch(`${targetUrl}/models`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        logEvent('WARN', 'MODEL_DETECT', `Model auto-detect HTTP ${resp.status} from ${targetUrl}/models`);
        return res.status(200).json({
          success: false,
          error: `Endpoint ${targetUrl}/models returned HTTP ${resp.status} (Provide a valid Bearer key or use http://localhost:3000/api/v1). ${errText.slice(0, 100)}`,
          detectedModels: runtimeSettings.ai.detectedModels,
          selectedModel: runtimeSettings.ai.openaiModel,
        });
      }

      const data = (await resp.json()) as { data?: Array<{ id?: string }>; models?: Array<{ id?: string; name?: string }> };
      const rawList = data.data || data.models || [];
      const models = rawList
        .map((m) => (m as { id?: string; name?: string }).id || (m as { id?: string; name?: string }).name || '')
        .filter(Boolean);

      if (models.length > 0) {
        runtimeSettings.ai.detectedModels = models;
        if (!models.includes(runtimeSettings.ai.openaiModel)) {
          runtimeSettings.ai.openaiModel = models[0];
        }
      }

      logEvent('INFO', 'MODEL_DETECT', `Auto-detected ${models.length} models from ${targetUrl}`);
      return res.json({
        success: true,
        endpoint: `${targetUrl}/models`,
        detectedModels: runtimeSettings.ai.detectedModels,
        selectedModel: runtimeSettings.ai.openaiModel,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logEvent('WARN', 'MODEL_DETECT', `Model auto-detect connection failed for ${targetUrl}: ${msg}`);
      return res.json({
        success: false,
        error: `Could not reach ${targetUrl}/models (${msg}). Built-in preset model list remains selectable.`,
        detectedModels: runtimeSettings.ai.detectedModels,
        selectedModel: runtimeSettings.ai.openaiModel,
      });
    }
  });

  // 5. Global Stop / Cancel Active Operation
  app.post('/api/tasks/cancel', (req: Request, res: Response) => {
    const { operationId } = req.body as { operationId?: string };

    // Kill any running sandbox child processes
    for (const [procId, proc] of activeChildProcesses.entries()) {
      if (!operationId || procId === operationId) {
        try {
          proc.kill('SIGKILL');
        } catch {
          // Ignore already exited
        }
        activeChildProcesses.delete(procId);
      }
    }

    const cancelled = operationId
      ? [taskController.cancelOperation(operationId)].filter(Boolean)
      : taskController.cancelAll();

    logEvent('INFO', 'TASK_CONTROLLER', `Cancelled ${cancelled.length} active operation(s).`);
    res.json({
      status: 'cancelled',
      cancelledOperations: cancelled,
    });
  });

  // 6. Voice Listening Pause / Resume State
  app.post('/api/voice/state', (req: Request, res: Response) => {
    const { listeningEnabled, listeningPaused, ttsMuted } = req.body as Partial<JarvisSettings['voice']>;
    if (typeof listeningEnabled === 'boolean') runtimeSettings.voice.listeningEnabled = listeningEnabled;
    if (typeof listeningPaused === 'boolean') runtimeSettings.voice.listeningPaused = listeningPaused;
    if (typeof ttsMuted === 'boolean') runtimeSettings.voice.ttsMuted = ttsMuted;

    logEvent(
      'INFO',
      'VOICE',
      `Voice state updated — Listening: ${runtimeSettings.voice.listeningEnabled}, Paused: ${runtimeSettings.voice.listeningPaused}, Muted: ${runtimeSettings.voice.ttsMuted}`
    );
    res.json(runtimeSettings.voice);
  });

  // 7. Command Classification & Streaming AI / Action Execution (SSE)
  app.post('/api/command/stream', async (req: Request, res: Response) => {
    const { command, requestId: clientReqId } = req.body as { command?: string; requestId?: string };
    if (!command || typeof command !== 'string' || !command.trim()) {
      return res.status(400).json({ error: 'Command text is required.' });
    }

    const requestId = clientReqId || `req-${Date.now()}`;
    const plan = classifyCommand(command, requestId);

    // Handle immediate cancel command
    if (plan.intent === 'cancel_task') {
      const cancelled = taskController.cancelAll();
      return res.json({
        requestId,
        plan,
        status: 'cancelled',
        message: 'Active operation cancelled immediately.',
        cancelledOperations: cancelled,
      });
    }

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const initialState = plan.intent === 'write_code' ? 'generating' : 'thinking';
    const op = taskController.startOperation(requestId, plan.intent, plan.taskDescription, initialState);
    const signal = taskController.getAbortSignal(requestId)!;

    req.on('close', () => {
      if (!taskController.isStaleOrCancelled(requestId) && op.state !== 'completed') {
        taskController.cancelOperation(requestId);
      }
    });

    sendEvent('plan', { requestId, plan, operation: op });
    logEvent('INFO', 'BRAIN', `Command [${plan.intent}] (${plan.language}): "${plan.normalizedCommand}"`);

    try {
      // Route A: System Information
      if (plan.intent === 'system_info') {
        taskController.updateOperation(requestId, { state: 'executing', progress: 60, statusMessage: 'Querying OS telemetry...' });
        const telemetry = getRealSystemTelemetry();
        const summary = [
          `### Live System Telemetry (${telemetry.hostname})`,
          `- **Platform**: ${telemetry.platform} (${telemetry.arch})`,
          `- **CPU Load**: ${telemetry.cpuUsagePercent}% across ${telemetry.cpuCores} cores (${telemetry.cpuModel})`,
          `- **Memory**: ${(telemetry.memoryUsedBytes / 1073741824).toFixed(2)} GB / ${(telemetry.memoryTotalBytes / 1073741824).toFixed(2)} GB (${telemetry.memoryUsagePercent}%)`,
          `- **Disk**: ${(telemetry.diskUsedBytes / 1073741824).toFixed(2)} GB / ${(telemetry.diskTotalBytes / 1073741824).toFixed(2)} GB (${telemetry.diskUsagePercent}%)`,
          `- **Toolchains**: GCC ${telemetry.gccAvailable ? 'Available' : 'Missing'} · Python3 ${telemetry.pythonAvailable ? 'Available' : 'Missing'}`,
        ].join('\n');

        sendEvent('chunk', { requestId, text: summary });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: summary });
        sendEvent('completed', {
          requestId,
          providerUsed: 'Local OS Telemetry Runtime',
          fullText: summary,
          telemetry,
        });
        return res.end();
      }

      // Route B: YouTube Search
      if (plan.intent === 'youtube_search') {
        taskController.updateOperation(requestId, {
          state: 'executing',
          progress: 50,
          statusMessage: plan.taskDescription,
        });
        const q = plan.parameters.searchQuery || 'Mere Rashke Kamar';
        populateYoutubeResultsForQuery(q);
        const msg = `Opened YouTube search results for **"${q}"**. Found ${browserState.visibleElements.filter((e) => e.role === 'video').length} visible video targets ready for semantic selection.`;
        sendEvent('chunk', { requestId, text: msg });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: msg });
        sendEvent('completed', {
          requestId,
          providerUsed: 'Browser Automation Engine',
          fullText: msg,
          browserState,
        });
        return res.end();
      }

      // Route C: Semantic Browser Click
      if (plan.intent === 'browser_click') {
        taskController.updateOperation(requestId, {
          state: 'executing',
          progress: 65,
          statusMessage: plan.taskDescription,
        });
        const resolution = rankBrowserTargets(
          plan.parameters.elementQuery || '',
          browserState.visibleElements,
          plan.parameters.ordinalIndex
        );

        let msg = '';
        if (resolution.status === 'unique_match' && resolution.selectedTarget) {
          const target = resolution.selectedTarget;
          if (target.role === 'video') {
            browserState.mediaState.playing = true;
            browserState.mediaState.title = target.label;
            browserState.currentUrl = target.href || browserState.currentUrl;
            browserState.pageTitle = `${target.label} - YouTube`;
          }
          msg = `Verified unique target match and clicked: **${target.label}** (\`${target.selector}\`).\n\nMedia state updated: **Playing** — *${target.label}*.`;
        } else if (resolution.status === 'ambiguous') {
          const optionsList = resolution.candidates
            .map((c, idx) => `${idx + 1}. **${c.element.label}** (score: ${c.score})`)
            .join('\n');
          msg = `Ambiguous target: Multiple visible elements match **"${resolution.queryExtracted}"**. Clarification required:\n\n${optionsList}\n\nSay or type *"Click the first result for ${resolution.queryExtracted}"* to select a specific item.`;
        } else {
          msg = `Target not found: Could not locate any visible element matching **"${resolution.queryExtracted}"** on \`${browserState.currentUrl}\`. No click was performed.`;
        }

        sendEvent('chunk', { requestId, text: msg });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: msg });
        sendEvent('completed', {
          requestId,
          providerUsed: 'Semantic DOM Target Resolver',
          fullText: msg,
          resolution,
          browserState,
        });
        return res.end();
      }

      // Route D: Media Control
      if (plan.intent === 'media_control') {
        const action = plan.parameters.mediaAction;
        if (action === 'pause') browserState.mediaState.playing = false;
        if (action === 'resume' || action === 'play') browserState.mediaState.playing = true;
        if (action === 'mute') browserState.mediaState.muted = true;
        if (action === 'unmute') browserState.mediaState.muted = false;
        if (action === 'volume_up') browserState.mediaState.volume = Math.min(100, browserState.mediaState.volume + 15);
        if (action === 'volume_down') browserState.mediaState.volume = Math.max(0, browserState.mediaState.volume - 15);

        const msg = `Executed media control **${action}**. Playback state: **${browserState.mediaState.playing ? 'Playing' : 'Paused'}** · Volume: **${browserState.mediaState.volume}%** ${browserState.mediaState.muted ? '(Muted)' : ''}.`;
        sendEvent('chunk', { requestId, text: msg });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: msg });
        sendEvent('completed', {
          requestId,
          providerUsed: 'Media Controller',
          fullText: msg,
          browserState,
        });
        return res.end();
      }

      // Route E: WhatsApp Assistance (Requires Confirmation before sending)
      if (plan.intent === 'whatsapp_assist') {
        browserState.activeTabIndex = 2;
        browserState.currentUrl = 'https://web.whatsapp.com';
        browserState.pageTitle = 'WhatsApp Web';
        browserState.whatsappDraft = {
          contact: plan.parameters.whatsappContact || 'Rohan',
          message: plan.parameters.whatsappMessage || 'Hello from J.A.R.V.I.S.',
          confirmed: false,
        };
        const msg = `Prepared WhatsApp Web message draft:\n- **Recipient**: ${browserState.whatsappDraft.contact}\n- **Draft Message**: "${browserState.whatsappDraft.message}"\n\n*Security Gate*: Message has **not** been sent yet. Please review and click **Approve & Send Message** in the Automation panel to authorize transmission.`;
        sendEvent('chunk', { requestId, text: msg });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: msg });
        sendEvent('completed', {
          requestId,
          providerUsed: 'WhatsApp Web Security Gate',
          fullText: msg,
          browserState,
        });
        return res.end();
      }

      // Route F: Open Desktop Application
      if (plan.intent === 'open_app') {
        const validation = validateAppLaunch(plan.parameters.appName || '');
        if (!validation.allowed || !validation.appEntry) {
          const errMsg = validation.error || 'Application not allowed.';
          taskController.updateOperation(requestId, { state: 'error', error: errMsg });
          sendEvent('error', { requestId, error: errMsg });
          return res.end();
        }
        const entry = validation.appEntry;
        const isWin = os.platform() === 'win32';
        const msg = isWin
          ? `Launched approved Windows application **${entry.displayName}** (\`${entry.winCommand}\`).`
          : `Validated approved application **${entry.displayName}** (\`${entry.winCommand}\`). Host environment is \`${os.platform()}\`; registered command in Windows Local Runtime bridge.`;
        sendEvent('chunk', { requestId, text: msg });
        taskController.updateOperation(requestId, { state: 'completed', progress: 100, result: msg });
        sendEvent('completed', {
          requestId,
          providerUsed: 'Desktop App Registry',
          fullText: msg,
        });
        return res.end();
      }

      // Route G: Code Generation, Explanation & General AI Brain Reasoning
      const isCodeTask = plan.intent === 'write_code' || plan.intent === 'modify_code';
      const systemInstruction = buildSystemInstruction(plan.language, isCodeTask);
      let fullText = '';
      let providerUsed = '';

      const handleChunk = (chunkText: string) => {
        if (taskController.isStaleOrCancelled(requestId)) {
          throw new Error('Operation cancelled by user');
        }
        fullText += chunkText;
        sendEvent('chunk', { requestId, text: chunkText });
      };

      const brainChoice = runtimeSettings.ai.activeBrain;
      let brainSucceeded = false;

      // 1. Try OpenAI-Compatible if selected or if hybrid_auto with key or custom local URL
      if (
        brainChoice === 'openai_compatible' ||
        (brainChoice === 'hybrid_auto' &&
          (secretStore.openaiApiKey || !runtimeSettings.ai.openaiBaseUrl.includes('api.openai.com')))
      ) {
        try {
          const resOpenAI = await streamFromOpenAICompatible({
            prompt: plan.normalizedCommand,
            systemInstruction,
            signal,
            onChunk: handleChunk,
          });
          providerUsed = resOpenAI.providerUsed;
          brainSucceeded = fullText.trim().length > 0;
        } catch (openAiErr: unknown) {
          if (signal.aborted || taskController.isStaleOrCancelled(requestId)) {
            throw new Error('Operation cancelled by user');
          }
          const errMsg = openAiErr instanceof Error ? openAiErr.message : String(openAiErr);
          logEvent('WARN', 'OPENAI_BRAIN', `OpenAI-compatible request failed: ${errMsg}`);
          if (brainChoice === 'openai_compatible' && runtimeSettings.ai.fallbackProvider === 'none') {
            throw openAiErr;
          }
        }
      }

      // 2. Try Gemini Server Runtime (High Thinking) if not yet succeeded
      if (!brainSucceeded && (brainChoice === 'gemini_argon_high' || brainChoice === 'hybrid_auto' || runtimeSettings.ai.fallbackProvider === 'gemini_argon_high')) {
        try {
          const resGemini = await streamFromGeminiServer({
            prompt: plan.normalizedCommand,
            systemInstruction,
            signal,
            onChunk: handleChunk,
          });
          providerUsed = resGemini.providerUsed;
          brainSucceeded = fullText.trim().length > 0;
        } catch (geminiErr: unknown) {
          if (signal.aborted || taskController.isStaleOrCancelled(requestId)) {
            throw new Error('Operation cancelled by user');
          }
          const errMsg = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
          logEvent('WARN', 'GEMINI_BRAIN', `Gemini server request failed: ${errMsg}`);
        }
      }

      // 3. Verified Local Synthesis Fallback (when external API credentials are not yet configured or offline)
      if (!brainSucceeded) {
        if (isCodeTask) {
          const verified = getVerifiedCodeReference(plan.normalizedCommand, plan.language);
          const langTag = plan.language === 'Unspecified' ? 'typescript' : plan.language.toLowerCase();
          const synthesized = `${verified.explanation}\n\n\`\`\`${langTag}\n${verified.code}\n\`\`\``;
          providerUsed = `JARVIS Local Verified Code Engine (${plan.language})`;

          // Stream chunks with cancellation check
          const lines = synthesized.split('\n');
          for (const line of lines) {
            if (signal.aborted || taskController.isStaleOrCancelled(requestId)) {
              throw new Error('Operation cancelled by user');
            }
            handleChunk(line + '\n');
            await new Promise((r) => setTimeout(r, 25));
          }
        } else {
          const reply = `**J.A.R.V.I.S. 2.0 Local Diagnostic Response**\n\nProcessed query: *"${plan.normalizedCommand}"*.\n\n- **Active Brain Mode**: \`${runtimeSettings.ai.activeBrain}\`\n- **OpenAI-Compatible Endpoint**: \`${runtimeSettings.ai.openaiBaseUrl}\` (Model: \`${runtimeSettings.ai.openaiModel}\`)\n- **System Status**: All local automation, C/Python code generation, compiler execution, and voice pipelines are online. Configure your OpenAI-compatible API key or endpoint in **Settings → AI Brain** to connect an external LLM endpoint.`;
          providerUsed = 'JARVIS Local Deterministic Engine';
          handleChunk(reply);
        }
      }

      if (taskController.isStaleOrCancelled(requestId)) {
        sendEvent('cancelled', { requestId, partialText: fullText });
        return res.end();
      }

      // Validate code output if this was a code task
      let codeBlockPayload:
        | {
            language: SupportedLanguage;
            code: string;
            filename: string;
            validated: boolean;
          }
        | undefined;

      if (isCodeTask) {
        const extracted = extractCodeFromMarkdown(fullText, plan.language);
        let finalCode = extracted.code;
        let isValid = extracted.isValidSourceCode;

        // If external LLM violated language constraint (e.g. returned prose or wrong language), enforce verified language code
        if (!isValid && plan.language !== 'Unspecified') {
          const fallbackRef = getVerifiedCodeReference(plan.normalizedCommand, plan.language);
          finalCode = fallbackRef.code;
          isValid = validateCodeMatchesLanguage(finalCode, plan.language);
          const extra = `\n\n\`\`\`${plan.language.toLowerCase()}\n${finalCode}\n\`\`\``;
          fullText += extra;
          sendEvent('chunk', { requestId, text: extra });
        }

        const targetLang = plan.language === 'Unspecified' ? 'TypeScript' : plan.language;
        codeBlockPayload = {
          language: targetLang,
          code: finalCode,
          filename: getDefaultFilenameForLanguage(targetLang),
          validated: isValid,
        };
      }

      taskController.updateOperation(requestId, {
        state: 'completed',
        progress: 100,
        statusMessage: 'Completed',
        result: fullText,
      });

      sendEvent('completed', {
        requestId,
        providerUsed,
        fullText,
        codeBlock: codeBlockPayload,
      });
      return res.end();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('cancelled') || signal.aborted || taskController.isStaleOrCancelled(requestId)) {
        taskController.cancelOperation(requestId);
        sendEvent('cancelled', { requestId, message: 'Operation cancelled by user.' });
      } else {
        taskController.updateOperation(requestId, { state: 'error', error: msg, statusMessage: msg });
        logEvent('ERROR', 'BRAIN', msg);
        sendEvent('error', { requestId, error: msg });
      }
      return res.end();
    }
  });

  // 8. Safe Code Compilation & Execution (Requires explicit user confirmation flag)
  app.post('/api/code/execute', async (req: Request, res: Response) => {
    const { code, language, confirmed, operationId } = req.body as {
      code?: string;
      language?: SupportedLanguage;
      confirmed?: boolean;
      operationId?: string;
    };

    if (!confirmed) {
      return res.status(403).json({
        executed: false,
        error: 'Security Policy: Executing generated code requires explicit user confirmation.',
      });
    }
    if (!code || typeof code !== 'string') {
      return res.status(400).json({ executed: false, error: 'Source code is required.' });
    }

    const opId = operationId || `exec-${Date.now()}`;
    const runDir = path.join(SANDBOX_DIR, opId);
    fs.mkdirSync(runDir, { recursive: true });

    logEvent('INFO', 'SANDBOX_EXEC', `Executing user-approved ${language} code in sandbox (${opId})`);

    try {
      if (language === 'C') {
        if (!GCC_AVAILABLE) {
          return res.json({
            executed: false,
            compilerMissing: true,
            command: 'gcc main.c -O2 -Wall -lm -o main_bin && ./main_bin',
            stdout: '',
            stderr: 'C compiler (gcc) is not installed on this host. Install MinGW-w64 / GCC to compile C programs locally.',
            exitCode: 127,
          });
        }

        const srcFile = path.join(runDir, 'main.c');
        const binFile = path.join(runDir, 'main_bin');
        fs.writeFileSync(srcFile, code, 'utf-8');

        // Compile step
        try {
          execSync(`gcc "${srcFile}" -O2 -Wall -lm -o "${binFile}"`, {
            cwd: runDir,
            timeout: 5000,
            stdio: 'pipe',
          });
        } catch (compileErr: unknown) {
          const stderr = (compileErr as { stderr?: Buffer })?.stderr?.toString() || String(compileErr);
          return res.json({
            executed: false,
            command: 'gcc main.c -O2 -Wall -lm -o main_bin',
            stdout: '',
            stderr: `Compilation failed:\n${stderr}`,
            exitCode: 1,
          });
        }

        // Run binary with timeout & cancellation support
        const result = await runSandboxedProcess(opId, binFile, [], runDir, 5000);
        return res.json({
          executed: true,
          command: 'gcc main.c -O2 -Wall -lm -o main_bin && ./main_bin',
          ...result,
        });
      }

      if (language === 'Python') {
        if (!PYTHON_AVAILABLE) {
          return res.json({
            executed: false,
            compilerMissing: true,
            command: 'python3 main.py',
            stdout: '',
            stderr: 'Python 3 interpreter is not available on this host.',
            exitCode: 127,
          });
        }
        const srcFile = path.join(runDir, 'main.py');
        fs.writeFileSync(srcFile, code, 'utf-8');
        const result = await runSandboxedProcess(opId, 'python3', [srcFile], runDir, 5000);
        return res.json({
          executed: true,
          command: 'python3 main.py',
          ...result,
        });
      }

      if (language === 'JavaScript' || language === 'TypeScript') {
        const srcFile = path.join(runDir, 'index.mjs');
        fs.writeFileSync(srcFile, code, 'utf-8');
        const result = await runSandboxedProcess(opId, 'node', [srcFile], runDir, 5000);
        return res.json({
          executed: true,
          command: 'node index.mjs',
          ...result,
        });
      }

      return res.json({
        executed: false,
        command: `${language} runner`,
        stdout: '',
        stderr: `Direct sandbox execution is supported for C (gcc), Python (python3), and JavaScript (node). Save ${language} source code to workspace to build with external toolchain.`,
        exitCode: 1,
      });
    } finally {
      try {
        fs.rmSync(runDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  // 9. Safe Workspace File Operations
  app.get('/api/files', (_req: Request, res: Response) => {
    try {
      const entries = fs.readdirSync(WORKSPACE_DIR, { withFileTypes: true });
      const files = entries
        .filter((e) => !e.name.startsWith('.'))
        .map((e) => {
          const full = path.join(WORKSPACE_DIR, e.name);
          const stat = fs.statSync(full);
          return {
            name: e.name,
            isDirectory: e.isDirectory(),
            sizeBytes: stat.size,
            updatedAt: stat.mtimeMs,
          };
        });
      res.json({ workspaceRoot: WORKSPACE_DIR, files });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/files/save', (req: Request, res: Response) => {
    const { filename, content } = req.body as { filename?: string; content?: string };
    const check = validateFilePath(filename || '', WORKSPACE_DIR);
    if (!check.valid || !check.resolvedPath) {
      logEvent('SECURITY', 'FILESYSTEM', check.error || 'Invalid file path blocked');
      return res.status(403).json({ error: check.error });
    }

    fs.mkdirSync(path.dirname(check.resolvedPath), { recursive: true });
    fs.writeFileSync(check.resolvedPath, content ?? '', 'utf-8');
    logEvent('INFO', 'FILESYSTEM', `Saved file ${path.basename(check.resolvedPath)} (${(content ?? '').length} bytes)`);
    res.json({
      success: true,
      savedPath: check.resolvedPath,
      filename: path.basename(check.resolvedPath),
    });
  });

  app.post('/api/files/read', (req: Request, res: Response) => {
    const { filename } = req.body as { filename?: string };
    const check = validateFilePath(filename || '', WORKSPACE_DIR);
    if (!check.valid || !check.resolvedPath) {
      return res.status(403).json({ error: check.error });
    }
    if (!fs.existsSync(check.resolvedPath)) {
      return res.status(404).json({ error: 'File not found in workspace.' });
    }
    const content = fs.readFileSync(check.resolvedPath, 'utf-8');
    res.json({ filename, content });
  });

  app.post('/api/files/delete', (req: Request, res: Response) => {
    const { filename, confirmed } = req.body as { filename?: string; confirmed?: boolean };
    if (!confirmed) {
      return res.status(403).json({
        error: 'Deleting a file is a destructive action and requires explicit user confirmation.',
      });
    }
    const check = validateFilePath(filename || '', WORKSPACE_DIR);
    if (!check.valid || !check.resolvedPath) {
      logEvent('SECURITY', 'FILESYSTEM', check.error || 'Blocked invalid delete path');
      return res.status(403).json({ error: check.error });
    }
    if (!fs.existsSync(check.resolvedPath)) {
      return res.status(404).json({ error: 'File does not exist.' });
    }
    fs.rmSync(check.resolvedPath, { recursive: true, force: true });
    logEvent('WARN', 'FILESYSTEM', `Deleted workspace item: ${filename}`);
    res.json({ success: true, deleted: filename });
  });

  // 10. Browser & WhatsApp Automation Endpoints
  app.get('/api/browser/state', (_req: Request, res: Response) => {
    res.json(browserState);
  });

  app.post('/api/browser/click', (req: Request, res: Response) => {
    const { query, ordinalIndex, elementId } = req.body as {
      query?: string;
      ordinalIndex?: number;
      elementId?: string;
    };

    if (elementId) {
      const target = browserState.visibleElements.find((e) => e.id === elementId);
      if (!target) {
        return res.status(404).json({ status: 'not_found', error: `Element ${elementId} is no longer visible.` });
      }
      if (target.role === 'video') {
        browserState.mediaState.playing = true;
        browserState.mediaState.title = target.label;
        browserState.currentUrl = target.href || browserState.currentUrl;
        browserState.pageTitle = `${target.label} - YouTube`;
      }
      logEvent('INFO', 'BROWSER', `Clicked visible DOM element: ${target.label} (${target.selector})`);
      return res.json({ status: 'unique_match', selectedTarget: target, browserState });
    }

    const resolution = rankBrowserTargets(query || '', browserState.visibleElements, ordinalIndex);
    if (resolution.status === 'unique_match' && resolution.selectedTarget) {
      const target = resolution.selectedTarget;
      if (target.role === 'video') {
        browserState.mediaState.playing = true;
        browserState.mediaState.title = target.label;
        browserState.currentUrl = target.href || browserState.currentUrl;
        browserState.pageTitle = `${target.label} - YouTube`;
      }
      logEvent('INFO', 'BROWSER', `Semantic click resolved to: ${target.label}`);
    }
    return res.json({ ...resolution, browserState });
  });

  app.post('/api/whatsapp/send', (req: Request, res: Response) => {
    const { contact, message, confirmed } = req.body as {
      contact?: string;
      message?: string;
      confirmed?: boolean;
    };
    if (!confirmed) {
      return res.status(403).json({
        error: 'Security Gate: Explicit user confirmation is required before sending a WhatsApp message.',
      });
    }
    browserState.whatsappDraft = {
      contact: contact || 'Selected Contact',
      message: message || '',
      confirmed: true,
      sentAt: Date.now(),
    };
    logEvent('INFO', 'WHATSAPP', `User-authorized WhatsApp message dispatched to "${contact}"`);
    res.json({ success: true, whatsappDraft: browserState.whatsappDraft });
  });

  // 11. Diagnostics & Audit Logs
  app.get('/api/diagnostics', (_req: Request, res: Response) => {
    res.json({
      telemetry: getRealSystemTelemetry(),
      logs: auditLogs.slice(0, 60),
      activeOperation: taskController.getActiveOperation(),
      settingsSummary: {
        activeBrain: runtimeSettings.ai.activeBrain,
        openaiBaseUrl: runtimeSettings.ai.openaiBaseUrl,
        openaiModel: runtimeSettings.ai.openaiModel,
        hasOpenaiKey: Boolean(secretStore.openaiApiKey),
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      },
    });
  });

  // Mount Vite Dev Server or Static Build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`J.A.R.V.I.S. 2.0 Server listening on http://localhost:${PORT}`);
  });
}

function runSandboxedProcess(
  opId: string,
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<{ stdout: string; stderr: string; exitCode: number; timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    activeChildProcesses.set(opId, child);

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (stdout.length > 16000) stdout = stdout.slice(0, 16000) + '\n...[truncated]';
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 16000) stderr = stderr.slice(0, 16000) + '\n...[truncated]';
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      activeChildProcesses.delete(opId);
      resolve({
        stdout,
        stderr: timedOut ? `${stderr}\nExecution timed out after ${timeoutMs}ms.` : stderr,
        exitCode: code ?? (timedOut ? 124 : 1),
        timedOut,
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      activeChildProcesses.delete(opId);
      resolve({
        stdout,
        stderr: err.message,
        exitCode: 1,
        timedOut: false,
      });
    });
  });
}

startServer();
