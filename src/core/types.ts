/**
 * J.A.R.V.I.S. 2.0 — Shared Types & Strict Schemas
 */

export type AssistantState =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'generating'
  | 'executing'
  | 'speaking'
  | 'cancelling'
  | 'cancelled'
  | 'completed'
  | 'error';

export type IntentType =
  | 'write_code'
  | 'explain_code'
  | 'modify_code'
  | 'system_info'
  | 'open_app'
  | 'close_app'
  | 'window_control'
  | 'web_search'
  | 'youtube_search'
  | 'media_control'
  | 'browser_click'
  | 'browser_type'
  | 'browser_navigate'
  | 'file_operation'
  | 'whatsapp_assist'
  | 'cancel_task'
  | 'pause_listening'
  | 'resume_listening'
  | 'general_conversation';

export type SupportedLanguage =
  | 'C'
  | 'C++'
  | 'Python'
  | 'Java'
  | 'JavaScript'
  | 'TypeScript'
  | 'HTML/CSS'
  | 'SQL'
  | 'Rust'
  | 'Go'
  | 'Shell'
  | 'Unspecified';

export interface StructuredActionPlan {
  requestId: string;
  rawInput: string;
  normalizedCommand: string;
  intent: IntentType;
  language: SupportedLanguage;
  taskDescription: string;
  outputType: 'source_code' | 'explanation' | 'desktop_action' | 'browser_action' | 'telemetry' | 'conversation';
  executionPolicy: 'do_not_execute_automatically' | 'immediate_safe' | 'requires_confirmation';
  requiresConfirmation: boolean;
  confirmationReason?: string;
  parameters: {
    appName?: string;
    windowAction?: 'minimize' | 'maximize' | 'focus' | 'close';
    searchQuery?: string;
    targetUrl?: string;
    elementQuery?: string;
    ordinalIndex?: number; // 1-indexed (e.g. 1 for "first")
    mediaAction?: 'play' | 'pause' | 'resume' | 'next' | 'volume_up' | 'volume_down' | 'mute' | 'unmute';
    fileAction?: 'list' | 'search' | 'read' | 'write' | 'mkdir' | 'rename' | 'delete';
    filePath?: string;
    fileContent?: string;
    whatsappContact?: string;
    whatsappMessage?: string;
  };
}

export interface ActiveOperation {
  id: string;
  type: IntentType;
  title: string;
  state: AssistantState;
  startTime: number;
  endTime?: number;
  progress: number;
  statusMessage: string;
  cancelled: boolean;
  result?: string;
  error?: string;
}

export interface SystemTelemetry {
  timestamp: number;
  platform: string;
  arch: string;
  hostname: string;
  cpuUsagePercent: number;
  cpuCores: number;
  cpuModel: string;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryUsagePercent: number;
  diskUsedBytes: number;
  diskTotalBytes: number;
  diskUsagePercent: number;
  uptimeSeconds: number;
  networkOnline: boolean;
  batteryPercent: number | null;
  batteryCharging: boolean | null;
  pythonRuntimeConnected: boolean;
  gccAvailable: boolean;
  pythonAvailable: boolean;
}

export interface AccessiblePageElement {
  id: string;
  role: 'link' | 'button' | 'input' | 'video' | 'heading' | 'tab' | ' row';
  label: string;
  visibleText: string;
  href?: string;
  selector: string;
  visible: boolean;
}

export interface TargetResolutionResult {
  status: 'unique_match' | 'ambiguous' | 'not_found';
  queryExtracted: string;
  ordinalRequested?: number;
  selectedTarget?: AccessiblePageElement;
  candidates: Array<{
    element: AccessiblePageElement;
    score: number;
    reason: string;
  }>;
  clarificationMessage?: string;
}

export interface AIProviderSettings {
  activeBrain: 'openai_compatible' | 'gemini_argon_high' | 'hybrid_auto';
  openaiBaseUrl: string;
  openaiModel: string;
  hasOpenaiKey: boolean;
  detectedModels: string[];
  geminiModel: string;
  hasGeminiKey: boolean;
  thinkingLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  temperature: number;
  streaming: boolean;
  timeoutMs: number;
  fallbackProvider: 'gemini_argon_high' | 'local_deterministic' | 'none';
}

export interface VoiceSettings {
  listeningEnabled: boolean;
  listeningPaused: boolean;
  wakeWord: string;
  wakeWordRequired: boolean;
  sessionTimeoutSec: number;
  sttEngine: 'browser_web_speech' | 'whisper_local' | 'vosk_offline' | 'gemini_transcribe';
  language: string;
  silenceDurationMs: number;
  maxUtteranceSec: number;
  minConfidence: number;
  ttsEnabled: boolean;
  ttsMuted: boolean;
  ttsEngine: 'browser_sapi' | 'windows_sapi_local' | 'gemini_tts';
  speechRate: number;
  voiceName: string;
}

export interface AppearanceSettings {
  theme: 'obsidian_cyan' | 'cobalt_tactical' | 'emerald_matrix';
  animationIntensity: 'full' | 'balanced' | 'minimal';
  reducedMotion: boolean;
  hudTransparency: boolean;
  fontScale: 'normal' | 'large';
}

export interface AutomationSettings {
  browserEngine: 'playwright_chromium' | 'system_chrome';
  allowedApps: string[];
  approvedDirectories: string[];
  requireConfirmForDelete: boolean;
  requireConfirmForSend: boolean;
  requireConfirmForCodeRun: boolean;
}

export interface JarvisSettings {
  ai: AIProviderSettings;
  voice: VoiceSettings;
  appearance: AppearanceSettings;
  automation: AutomationSettings;
}

export interface ChatMessage {
  id: string;
  requestId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  intent?: IntentType;
  language?: SupportedLanguage;
  codeBlock?: {
    language: SupportedLanguage;
    code: string;
    filename: string;
    validated: boolean;
  };
  status: 'streaming' | 'completed' | 'cancelled' | 'error';
  providerUsed?: string;
  thinkingSummary?: string;
  actionTaken?: string;
}
