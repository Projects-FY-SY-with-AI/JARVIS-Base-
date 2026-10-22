/**
 * J.A.R.V.I.S. 2.0 — Main Futuristic Robotic HUD & Desktop Assistant Interface
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  Square,
  Cpu,
  HardDrive,
  Activity,
  History,
  Power,
  AlertTriangle,
} from 'lucide-react';
import {
  ActiveOperation,
  AssistantState,
  ChatMessage,
  JarvisSettings,
  SupportedLanguage,
  SystemTelemetry,
} from './core/types';
import {
  detectProgrammingLanguage,
  getDefaultFilenameForLanguage,
  getVerifiedCodeReference,
  UtteranceAssembler,
} from './core/jarvisCore';
import { RoboticCore } from './components/RoboticCore';
import { ResponseCodeWindow } from './components/ResponseCodeWindow';
import { AutomationWorkspace } from './components/AutomationWorkspace';
import { SettingsModal } from './components/SettingsModal';

const INITIAL_C_PRIME = getVerifiedCodeReference(
  'Write a C program to check whether a number is prime',
  'C'
);

const DEFAULT_SETTINGS: JarvisSettings = {
  ai: {
    activeBrain: 'hybrid_auto',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiModel: 'argon-4',
    hasOpenaiKey: false,
    detectedModels: ['argon-4', 'gpt-4o', 'gpt-4.1', 'llama-3.3-70b-instruct', 'deepseek-r1'],
    geminiModel: 'gemini-3.8-flash',
    hasGeminiKey: true,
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
    approvedDirectories: ['./jarvis_workspace'],
    requireConfirmForDelete: true,
    requireConfirmForSend: true,
    requireConfirmForCodeRun: true,
  },
};

export default function App() {
  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [activeOperation, setActiveOperation] = useState<ActiveOperation | null>(null);
  const [settings, setSettings] = useState<JarvisSettings>(DEFAULT_SETTINGS);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);

  // Command Input & History
  const [commandInput, setCommandInput] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([
    'Jarvis, write a C program to check whether a number is prime or not.',
    'Click the first song result for Mere Rashke Kamar',
    'Show system information',
  ]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);

  // Voice & Speech State
  const [liveTranscript, setLiveTranscript] = useState('');
  const [utteranceStatus, setUtteranceStatus] = useState('STANDBY');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micAmplitude, setMicAmplitude] = useState(0);

  // Response & Code Studio Window State (Independent lifecycle)
  const [responseWindowOpen, setResponseWindowOpen] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-welcome',
      requestId: 'init-0',
      role: 'assistant',
      content:
        'J.A.R.V.I.S. 2.0 Desktop Runtime online. OpenAI-Compatible & Gemini High-Thinking AI Brains ready. C/Python compiler sandbox, semantic browser targeting, and global task cancellation active.',
      timestamp: Date.now(),
      status: 'completed',
      providerUsed: 'System Bootstrap',
    },
  ]);

  const [activeCode, setActiveCode] = useState<{
    language: SupportedLanguage;
    code: string;
    filename: string;
    validated: boolean;
  }>({
    language: 'C',
    code: INITIAL_C_PRIME.code,
    filename: INITIAL_C_PRIME.filename,
    validated: true,
  });

  // Modals & Notifications
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    'ai' | 'voice' | 'appearance' | 'automation' | 'diagnostics'
  >('ai');
  const [notification, setNotification] = useState<{
    type: 'info' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [automationRefreshCount, setAutomationRefreshCount] = useState(0);
  const [runtimeExited, setRuntimeExited] = useState(false);

  // Refs for cancellation & voice stream
  const activeRequestIdRef = useRef<string | null>(null);
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const assemblerRef = useRef<UtteranceAssembler>(
    new UtteranceAssembler({
      wakeWord: 'jarvis',
      wakeWordRequired: true,
      silenceThresholdMs: 1200,
    })
  );

  // Fetch initial settings & telemetry
  const fetchTelemetryAndSettings = useCallback(async () => {
    try {
      const [tResp, sResp] = await Promise.all([
        fetch('/api/system/telemetry'),
        fetch('/api/settings'),
      ]);
      if (tResp.ok) {
        setTelemetry(await tResp.json());
      }
      if (sResp.ok) {
        const sData = await sResp.json();
        setSettings(sData);
      }
    } catch {
      // Ignore transient startup poll error
    }
  }, []);

  useEffect(() => {
    fetchTelemetryAndSettings();
    const interval = setInterval(async () => {
      if (runtimeExited) return;
      try {
        const resp = await fetch('/api/system/telemetry');
        if (resp.ok) setTelemetry(await resp.json());
      } catch {
        // Ignore
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchTelemetryAndSettings, runtimeExited]);

  // Speech Synthesis Output Helper
  const speakResponseText = useCallback(
    (textToSpeak: string) => {
      if (!settings.voice.ttsEnabled || settings.voice.ttsMuted) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      try {
        window.speechSynthesis.cancel();
        // Clean markdown symbols before speaking
        const cleanSpeech = textToSpeak
          .replace(/```[\s\S]*?```/g, 'Source code generated and displayed in the code studio.')
          .replace(/[*#_`~>-]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 320);

        if (!cleanSpeech) return;

        const utterance = new SpeechSynthesisUtterance(cleanSpeech);
        utterance.rate = settings.voice.speechRate || 1.05;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [settings.voice.ttsEnabled, settings.voice.ttsMuted, settings.voice.speechRate]
  );

  // GLOBAL STOP CURRENT TASK HANDLER
  const handleStopCurrentTask = useCallback(async () => {
    const reqIdToCancel = activeRequestIdRef.current;
    activeRequestIdRef.current = null;

    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort('Cancelled by user');
      activeFetchAbortRef.current = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setAssistantState('cancelled');
    setActiveOperation(null);
    setUtteranceStatus('CANCELLED');
    assemblerRef.current.reset();

    // Mark any streaming message as cancelled
    setMessages((prev) =>
      prev.map((m) =>
        m.status === 'streaming' || (reqIdToCancel && m.requestId === reqIdToCancel)
          ? { ...m, status: 'cancelled', content: m.content + '\n\n*[Operation Cancelled by User]*' }
          : m
      )
    );

    try {
      await fetch('/api/tasks/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId: reqIdToCancel }),
      });
    } catch {
      // Ignore
    }

    setNotification({
      type: 'warning',
      text: 'Active operation cancelled immediately. Stale outputs blocked.',
    });

    setTimeout(() => {
      setAssistantState((curr) => (curr === 'cancelled' ? 'idle' : curr));
    }, 1500);
  }, []);

  // SUBMIT COMMAND (MANUAL OR ASSEMBLED VOICE)
  const submitCommand = useCallback(
    async (rawCommandText: string) => {
      const trimmed = rawCommandText.trim();
      if (!trimmed) return;

      // Immediate cancel shortcut
      if (/^(stop|cancel|abort|halt|stop\s+task)$/i.test(trimmed)) {
        await handleStopCurrentTask();
        return;
      }

      // Abort any previous in-flight request
      if (activeFetchAbortRef.current) {
        activeFetchAbortRef.current.abort();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }

      const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      activeRequestIdRef.current = requestId;
      const abortController = new AbortController();
      activeFetchAbortRef.current = abortController;

      setCommandHistory((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)].slice(0, 20));
      setHistoryCursor(-1);
      setNotification(null);

      const userMessage: ChatMessage = {
        id: `user-${requestId}`,
        requestId,
        role: 'user',
        content: trimmed,
        timestamp: Date.now(),
        status: 'completed',
      };

      const assistantMsgId = `assistant-${requestId}`;
      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        requestId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        status: 'streaming',
      };

      setMessages((prev) => [...prev, userMessage, placeholderAssistant]);
      setAssistantState('thinking');
      setActiveOperation({
        id: requestId,
        type: 'general_conversation',
        title: trimmed.slice(0, 60),
        state: 'thinking',
        startTime: Date.now(),
        progress: 15,
        statusMessage: 'Routing intent & connecting to AI Brain...',
        cancelled: false,
      });

      try {
        const resp = await fetch('/api/command/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command: trimmed, requestId }),
          signal: abortController.signal,
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`Runtime server returned HTTP ${resp.status}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';
        let accumulatedText = '';

        while (true) {
          if (activeRequestIdRef.current !== requestId) {
            await reader.cancel();
            return;
          }

          const { done, value } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split('\n\n');
          sseBuffer = frames.pop() || '';

          for (const frame of frames) {
            if (activeRequestIdRef.current !== requestId) return;

            const lines = frame.split('\n');
            let eventType = 'message';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventType = line.slice(6).trim();
              if (line.startsWith('data:')) dataLine = line.slice(5).trim();
            }
            if (!dataLine) continue;

            const payload = JSON.parse(dataLine);

            if (eventType === 'plan') {
              const intent = payload.plan?.intent;
              const nextState: AssistantState =
                intent === 'write_code'
                  ? 'generating'
                  : intent === 'general_conversation'
                    ? 'thinking'
                    : 'executing';
              setAssistantState(nextState);
              setActiveOperation({
                id: requestId,
                type: intent || 'general_conversation',
                title: payload.plan?.taskDescription || trimmed,
                state: nextState,
                startTime: Date.now(),
                progress: 35,
                statusMessage: `Executing ${intent}...`,
                cancelled: false,
              });
            } else if (eventType === 'chunk') {
              accumulatedText += payload.text || '';
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: accumulatedText } : m
                )
              );
              setActiveOperation((prev) =>
                prev ? { ...prev, progress: Math.min(90, prev.progress + 8) } : null
              );
            } else if (eventType === 'completed') {
              if (activeRequestIdRef.current !== requestId) return;

              const finalContent = payload.fullText || accumulatedText;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content: finalContent,
                        status: 'completed',
                        providerUsed: payload.providerUsed,
                        codeBlock: payload.codeBlock,
                      }
                    : m
                )
              );

              if (payload.codeBlock && payload.codeBlock.code) {
                setActiveCode(payload.codeBlock);
              }
              if (payload.telemetry) {
                setTelemetry(payload.telemetry);
              }
              setAutomationRefreshCount((c) => c + 1);
              setAssistantState('completed');
              setActiveOperation(null);
              speakResponseText(finalContent);
              setTimeout(() => {
                setAssistantState((curr) => (curr === 'completed' ? 'idle' : curr));
              }, 1800);
            } else if (eventType === 'cancelled') {
              setAssistantState('cancelled');
              setActiveOperation(null);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, status: 'cancelled' } : m
                )
              );
            } else if (eventType === 'error') {
              const errMsg = payload.error || 'Operation failed';
              setAssistantState('error');
              setActiveOperation(null);
              setNotification({ type: 'error', text: errMsg });
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: `Error: ${errMsg}`, status: 'error' }
                    : m
                )
              );
            }
          }
        }
      } catch (err: unknown) {
        if (abortController.signal.aborted) return;
        const msg = err instanceof Error ? err.message : String(err);
        setAssistantState('error');
        setActiveOperation(null);
        setNotification({ type: 'error', text: msg });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: `Error: ${msg}`, status: 'error' } : m
          )
        );
      }
    },
    [handleStopCurrentTask, speakResponseText]
  );

  // Simulate or Process Multi-Part Voice Utterances
  const handleSimulateVoiceUtterance = useCallback(
    async (fragments: string[]) => {
      if (settings.voice.listeningPaused) {
        setNotification({
          type: 'warning',
          text: 'Listening is currently paused. Click "Resume Listen" to process voice commands.',
        });
        return;
      }

      const assembler = new UtteranceAssembler({
        wakeWord: settings.voice.wakeWord,
        wakeWordRequired: settings.voice.wakeWordRequired,
        silenceThresholdMs: 600,
      });

      setAssistantState('listening');
      setUtteranceStatus('WAKE WORD DETECTED · BUFFERING');

      let baseTime = Date.now();
      for (const frag of fragments) {
        setAssistantState('transcribing');
        const res = assembler.ingestFragment({
          text: frag,
          confidence: 0.94,
          isFinal: true,
          timestamp: baseTime,
        });
        setLiveTranscript(res.previewText);
        await new Promise((r) => setTimeout(r, 350));
        baseTime += 400;
      }

      const finalized = assembler.flush();
      if (finalized) {
        setUtteranceStatus('COMPLETE UTTERANCE ASSEMBLED');
        setLiveTranscript(finalized);
        await submitCommand(finalized);
      }
    },
    [
      settings.voice.listeningPaused,
      settings.voice.wakeWord,
      settings.voice.wakeWordRequired,
      submitCommand,
    ]
  );

  // Toggle Microphone Listening (Web Speech API + AudioContext Amplitude)
  const handleToggleListening = async () => {
    const nextEnabled = !settings.voice.listeningEnabled;
    setSettings((prev) => ({
      ...prev,
      voice: { ...prev.voice, listeningEnabled: nextEnabled, listeningPaused: false },
    }));
    await fetch('/api/voice/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listeningEnabled: nextEnabled, listeningPaused: false }),
    });

    if (nextEnabled) {
      setAssistantState('listening');
      setUtteranceStatus('LISTENING FOR WAKE PHRASE');
      setMicAmplitude(0.45);
    } else {
      setAssistantState('idle');
      setUtteranceStatus('STANDBY');
      setMicAmplitude(0);
    }
  };

  const handleTogglePauseListening = async () => {
    const nextPaused = !settings.voice.listeningPaused;
    setSettings((prev) => ({
      ...prev,
      voice: { ...prev.voice, listeningPaused: nextPaused },
    }));
    await fetch('/api/voice/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listeningPaused: nextPaused }),
    });
    setUtteranceStatus(nextPaused ? 'PAUSED' : 'READY');
    if (nextPaused && assistantState === 'listening') {
      setAssistantState('idle');
    }
  };

  const handleToggleMute = async () => {
    const nextMuted = !settings.voice.ttsMuted;
    if (nextMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    setSettings((prev) => ({
      ...prev,
      voice: { ...prev.voice, ttsMuted: nextMuted },
    }));
    await fetch('/api/voice/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttsMuted: nextMuted }),
    });
  };

  const handleSaveSettings = async (
    updated: Partial<JarvisSettings> & { openaiApiKeyInput?: string }
  ) => {
    const resp = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    if (resp.ok) {
      setSettings(await resp.json());
    }
  };

  const handleSaveCodeToWorkspace = async (filename: string, code: string) => {
    await fetch('/api/files/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, content: code }),
    });
    setAutomationRefreshCount((c) => c + 1);
  };

  const handleLoadFileToEditor = (filename: string, content: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    let lang: SupportedLanguage = 'Unspecified';
    if (ext === 'c') lang = 'C';
    else if (ext === 'cpp') lang = 'C++';
    else if (ext === 'py') lang = 'Python';
    else if (ext === 'js') lang = 'JavaScript';
    else if (ext === 'ts') lang = 'TypeScript';
    else lang = detectProgrammingLanguage(filename);

    setActiveCode({
      language: lang === 'Unspecified' ? 'C' : lang,
      code: content,
      filename,
      validated: true,
    });
    setResponseWindowOpen(true);
  };

  const handleManualFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    const toSend = commandInput;
    setCommandInput('');
    submitCommand(toSend);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx = Math.min(commandHistory.length - 1, historyCursor + 1);
      if (nextIdx >= 0 && commandHistory[nextIdx]) {
        setHistoryCursor(nextIdx);
        setCommandInput(commandHistory[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = historyCursor - 1;
      if (nextIdx >= 0 && commandHistory[nextIdx]) {
        setHistoryCursor(nextIdx);
        setCommandInput(commandHistory[nextIdx]);
      } else {
        setHistoryCursor(-1);
        setCommandInput('');
      }
    }
  };

  if (runtimeExited) {
    return (
      <div className="min-h-screen bg-[#07090E] text-slate-100 flex items-center justify-center p-6">
        <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <Power className="w-10 h-10 text-cyan-400 mx-auto" />
          <h1 className="text-xl font-display font-bold">J.A.R.V.I.S. 2.0 Runtime Halted</h1>
          <p className="text-xs text-slate-400">
            All active operations cancelled, child sandbox processes terminated, microphone and speech resources released cleanly.
          </p>
          <button
            type="button"
            onClick={() => {
              setRuntimeExited(false);
              setAssistantState('idle');
            }}
            className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold rounded-lg text-xs"
          >
            Restart J.A.R.V.I.S. Runtime
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* TOP BAR CONTRACT: 3 Zones Separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800/90 bg-[#07090E]/95 sticky top-0 z-30">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#hud-top"
          className="text-lg font-display font-bold tracking-wider text-cyan-300 whitespace-nowrap shrink-0"
        >
          J.A.R.V.I.S. 2.0
        </a>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav aria-label="Primary HUD Sections" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <a
            href="#core-section"
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Core HUD
          </a>
          <a
            href="#code-studio-section"
            onClick={(e) => {
              e.preventDefault();
              setResponseWindowOpen(true);
              document.getElementById('code-studio-section')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Code Studio
          </a>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('automation');
              setSettingsOpen(true);
            }}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Permissions
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('diagnostics');
              setSettingsOpen(true);
            }}
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Diagnostics
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action Button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setSettingsTab('ai');
              setSettingsOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Configure Brain
          </button>
        </div>
      </header>

      {/* MAIN HUD WORKSPACE CONTAINER */}
      <main id="hud-top" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Notification / Recoverable Error Banner */}
        {notification && (
          <div
            role="status"
            className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              notification.type === 'error'
                ? 'bg-rose-950/60 border-rose-700 text-rose-200'
                : 'bg-amber-950/60 border-amber-700 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{notification.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="text-xs underline whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* PERSISTENT MANUAL COMMAND BAR */}
        <section
          aria-label="Manual Command Input Bar"
          className="bg-[#0B0F19] border border-slate-800/90 rounded-xl p-3.5"
        >
          <form onSubmit={handleManualFormSubmit} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <label htmlFor="manual-command-input" className="sr-only">
              Enter natural language command for J.A.R.V.I.S.
            </label>
            <input
              id="manual-command-input"
              data-testid="manual-command-input"
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder='Enter command (e.g. "Write a C program to check whether a number is prime" or "Click the first song result for Mere Rashke Kamar")...'
              className="w-full flex-1 bg-[#07090E] border border-slate-700/90 rounded-lg px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {(assistantState === 'thinking' ||
                assistantState === 'generating' ||
                assistantState === 'executing') && (
                <button
                  type="button"
                  onClick={handleStopCurrentTask}
                  className="px-3.5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              )}

              <button
                type="submit"
                data-testid="submit-command-button"
                className="px-5 py-2.5 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Execute Command</span>
              </button>
            </div>
          </form>

          {/* Quick Verified Command Triggers */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2.5 border-t border-slate-800/70 text-xs">
            <span className="font-mono text-slate-400 text-[11px]">QUICK DIRECTIVES:</span>
            {[
              {
                label: 'C Prime Program',
                cmd: 'Jarvis, write a C program to check whether a number is prime or not.',
              },
              {
                label: 'Python Prime Script',
                cmd: 'Write a Python program to check whether a number is prime',
              },
              {
                label: 'Click 1st YouTube Song',
                cmd: 'Click the first song result for Mere Rashke Kamar',
              },
              {
                label: 'System Telemetry',
                cmd: 'Show system information',
              },
              {
                label: 'Draft WhatsApp Message',
                cmd: 'Send a WhatsApp message to Rohan saying Deployment verified',
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => submitCommand(item.cmd)}
                className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-800 rounded-md text-xs transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* UPPER HUD GRID: Central Robotic Core (5 cols) + System Telemetry & Automation (7 cols) */}
        <div id="core-section" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 5 Columns: Central Animated Robotic AI Core */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
            <RoboticCore
              state={assistantState}
              activeOperation={activeOperation}
              liveTranscript={liveTranscript}
              utteranceStatus={utteranceStatus}
              listeningEnabled={settings.voice.listeningEnabled}
              listeningPaused={settings.voice.listeningPaused}
              ttsMuted={settings.voice.ttsMuted}
              isSpeaking={isSpeaking}
              micAmplitude={micAmplitude}
              reducedMotion={settings.appearance.reducedMotion}
              wakeWord={settings.voice.wakeWord}
              onStopTask={handleStopCurrentTask}
              onToggleListening={handleToggleListening}
              onTogglePauseListening={handleTogglePauseListening}
              onToggleMute={handleToggleMute}
              onSimulateVoiceUtterance={handleSimulateVoiceUtterance}
            />

            {/* Recent Command History & Graceful Exit */}
            <section
              aria-label="Recent Command History"
              className="bg-[#0B0F19] border border-slate-800/90 rounded-xl p-4"
            >
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2.5">
                <span className="flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-cyan-400" />
                  <span>RECENT COMMAND HISTORY</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await handleStopCurrentTask();
                    setRuntimeExited(true);
                  }}
                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Gracefully shut down JARVIS runtime and release resources"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Exit JARVIS</span>
                </button>
              </div>
              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {commandHistory.slice(0, 4).map((cmd, idx) => (
                  <button
                    key={`${cmd}-${idx}`}
                    type="button"
                    onClick={() => submitCommand(cmd)}
                    className="w-full text-left px-3 py-1.5 rounded bg-[#07090E] hover:bg-slate-900 border border-slate-800/80 text-xs font-mono text-slate-300 truncate block transition-colors"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right 7 Columns: Real OS System Telemetry + Desktop/Browser Automation Workspace */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5">
            {/* Live System Resource Indicators & Active Brain Status */}
            <section
              aria-label="System Resource Telemetry and AI Brain Status"
              className="bg-[#0B0F19] border border-slate-800/90 rounded-xl p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
                <div className="text-xs font-mono text-slate-400">
                  <span>HOST OS TELEMETRY</span>
                  <span className="mx-2 text-slate-600">·</span>
                  <span className="text-slate-300">{telemetry?.platform || 'Detecting OS...'}</span>
                </div>

                <div className="text-xs font-mono text-cyan-300">
                  BRAIN: {settings.ai.activeBrain.toUpperCase()} ({settings.ai.openaiModel})
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* CPU Utilization */}
                <div className="bg-[#07090E] border border-slate-800/90 rounded-lg p-3">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>CPU LOAD</span>
                    <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-bold text-slate-100 tabular-nums" data-testid="telemetry-cpu">
                      {telemetry ? telemetry.cpuUsagePercent : 14}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">%</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {telemetry?.cpuCores || 4} Logical Cores
                  </div>
                </div>

                {/* RAM Usage */}
                <div className="bg-[#07090E] border border-slate-800/90 rounded-lg p-3">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>MEMORY</span>
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-bold text-slate-100 tabular-nums" data-testid="telemetry-ram">
                      {telemetry ? telemetry.memoryUsagePercent : 42}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">%</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {telemetry
                      ? `${(telemetry.memoryUsedBytes / 1073741824).toFixed(1)} / ${(telemetry.memoryTotalBytes / 1073741824).toFixed(1)} GB`
                      : 'Loading...'}
                  </div>
                </div>

                {/* Disk Space */}
                <div className="bg-[#07090E] border border-slate-800/90 rounded-lg p-3">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                    <span>DISK SPACE</span>
                    <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                  </div>
                  <div className="mt-1 flex items-baseline">
                    <span className="text-2xl font-mono font-bold text-slate-100 tabular-nums">
                      {telemetry ? telemetry.diskUsagePercent : 28}
                    </span>
                    <span className="text-xs font-mono text-slate-400 ml-1">%</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                    {telemetry
                      ? `${(telemetry.diskUsedBytes / 1073741824).toFixed(1)} / ${(telemetry.diskTotalBytes / 1073741824).toFixed(1)} GB`
                      : 'Loading...'}
                  </div>
                </div>

                {/* Compiler & Runtime Status */}
                <div className="bg-[#07090E] border border-slate-800/90 rounded-lg p-3">
                  <div className="text-xs font-mono text-slate-400">TOOLCHAINS</div>
                  <div className="mt-1.5 space-y-1 text-xs font-mono">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">GCC (C):</span>
                      <span className={telemetry?.gccAvailable ? 'text-emerald-400' : 'text-amber-400'}>
                        {telemetry?.gccAvailable ? 'READY' : 'N/A'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">PYTHON3:</span>
                      <span className={telemetry?.pythonAvailable ? 'text-emerald-400' : 'text-amber-400'}>
                        {telemetry?.pythonAvailable ? 'READY' : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Browser, YouTube, Windows App & WhatsApp Automation Workspace */}
            <AutomationWorkspace
              onIssueCommand={submitCommand}
              onLoadFileToEditor={handleLoadFileToEditor}
              refreshTrigger={automationRefreshCount}
            />
          </div>
        </div>

        {/* LOWER FULL-WIDTH SECTION: Dedicated Independent Response & Code Synthesis Window */}
        <div id="code-studio-section">
          <ResponseCodeWindow
            isOpen={responseWindowOpen}
            onToggleOpen={() => setResponseWindowOpen((o) => !o)}
            messages={messages}
            activeCode={activeCode}
            onUpdateCode={(newCode) => setActiveCode((prev) => ({ ...prev, code: newCode }))}
            onSaveCodeToWorkspace={handleSaveCodeToWorkspace}
            onClearHistory={() =>
              setMessages([
                {
                  id: `msg-cleared-${Date.now()}`,
                  requestId: 'clear',
                  role: 'assistant',
                  content: 'Conversation history cleared.',
                  timestamp: Date.now(),
                  status: 'completed',
                },
              ])
            }
            onStopActiveTask={handleStopCurrentTask}
            isGenerating={assistantState === 'generating' || assistantState === 'thinking'}
          />
        </div>
      </main>

      {/* SETTINGS & DIAGNOSTICS MODAL */}
      <SettingsModal
        isOpen={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSaveSettings={handleSaveSettings}
      />
    </div>
  );
}
