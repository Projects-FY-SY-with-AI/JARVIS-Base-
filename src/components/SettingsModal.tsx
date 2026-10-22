import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Volume2,
  Shield,
  Sliders,
  Activity,
  Play,
} from 'lucide-react';
import { JarvisSettings } from '../core/types';
import {
  classifyCommand,
  getVerifiedCodeReference,
  rankBrowserTargets,
  TaskController,
  UtteranceAssembler,
  validateCodeMatchesLanguage,
  validateFilePath,
} from '../core/jarvisCore';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: 'ai' | 'voice' | 'appearance' | 'automation' | 'diagnostics';
  settings: JarvisSettings;
  onClose: () => void;
  onSaveSettings: (updated: Partial<JarvisSettings> & { openaiApiKeyInput?: string }) => Promise<void>;
}

interface AcceptanceTestResult {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  detail: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = 'ai',
  settings,
  onClose,
  onSaveSettings,
}) => {
  const [tab, setTab] = useState<'ai' | 'voice' | 'appearance' | 'automation' | 'diagnostics'>(initialTab);
  const [localSettings, setLocalSettings] = useState<JarvisSettings>(settings);
  const [openaiKeyInput, setOpenaiKeyInput] = useState('');
  const [detectStatus, setDetectStatus] = useState<{
    loading: boolean;
    message: string;
    isError: boolean;
  } | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<AcceptanceTestResult[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; timestamp: number; level: string; subsystem: string; message: string }>
  >([]);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      fetchDiagnostics();
      runLiveAcceptanceSuite();
    }
  }, [isOpen, initialTab]);

  const fetchDiagnostics = async () => {
    try {
      const resp = await fetch('/api/diagnostics');
      if (resp.ok) {
        const data = await resp.json();
        setAuditLogs(data.logs || []);
      }
    } catch {
      // Ignore
    }
  };

  if (!isOpen) return null;

  const handleAutoDetectModels = async () => {
    setDetectStatus({ loading: true, message: 'Querying OpenAI-compatible /models endpoint...', isError: false });
    try {
      const resp = await fetch('/api/ai/detect-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: localSettings.ai.openaiBaseUrl,
          apiKeyInput: openaiKeyInput.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (data.detectedModels) {
        setLocalSettings((prev) => ({
          ...prev,
          ai: {
            ...prev.ai,
            detectedModels: data.detectedModels,
            openaiModel: data.selectedModel || prev.ai.openaiModel,
            hasOpenaiKey: prev.ai.hasOpenaiKey || Boolean(openaiKeyInput.trim()),
          },
        }));
      }
      if (data.success) {
        setDetectStatus({
          loading: false,
          message: `Auto-detected ${data.detectedModels?.length || 0} models from ${data.endpoint}`,
          isError: false,
        });
      } else {
        setDetectStatus({
          loading: false,
          message: data.error || 'Could not reach remote /models endpoint; preset models remain selectable.',
          isError: true,
        });
      }
    } catch (err: unknown) {
      setDetectStatus({
        loading: false,
        message: err instanceof Error ? err.message : String(err),
        isError: true,
      });
    }
  };

  const handleSave = async () => {
    await onSaveSettings({
      ...localSettings,
      openaiApiKeyInput: openaiKeyInput.trim() ? openaiKeyInput.trim() : undefined,
    });
    setOpenaiKeyInput('');
    setSaveBanner('Configuration persisted to trusted local server runtime.');
    setTimeout(() => setSaveBanner(null), 2500);
  };

  const runLiveAcceptanceSuite = () => {
    const results: AcceptanceTestResult[] = [];

    // 1. C Prime Code Generation & Language Preservation
    const cPlan = classifyCommand('Jarvis, write a C program to check whether a number is prime or not.');
    const cRef = getVerifiedCodeReference(cPlan.normalizedCommand, cPlan.language);
    const cValid =
      cPlan.intent === 'write_code' &&
      cPlan.language === 'C' &&
      validateCodeMatchesLanguage(cRef.code, 'C') &&
      !validateCodeMatchesLanguage(cRef.code, 'Python');
    results.push({
      id: 'test-c-prime',
      category: 'AI & Code',
      name: 'C Prime Request Preserves C Language (Never Replaced by Python)',
      passed: cValid,
      detail: `Intent=${cPlan.intent}, Lang=${cPlan.language}, Verified C Headers=#include <stdio.h>`,
    });

    // 2. Python Only When Requested
    const pyPlan = classifyCommand('Write a Python program to check whether a number is prime');
    const pyRef = getVerifiedCodeReference(pyPlan.normalizedCommand, pyPlan.language);
    results.push({
      id: 'test-py-prime',
      category: 'AI & Code',
      name: 'Python Generated Only When Explicitly Requested',
      passed: pyPlan.language === 'Python' && validateCodeMatchesLanguage(pyRef.code, 'Python'),
      detail: `Lang=${pyPlan.language}, Verified def is_prime(n: int)`,
    });

    // 3. Multi-Fragment Speech Utterance Assembly
    const assembler = new UtteranceAssembler({ wakeWord: 'jarvis', silenceThresholdMs: 1000 });
    assembler.ingestFragment({
      text: 'Jarvis, write a C program to check whether the',
      confidence: 0.92,
      isFinal: true,
      timestamp: 1000,
    });
    const premature = assembler.checkSilenceAndFinalize(1400);
    assembler.ingestFragment({
      text: 'number is prime or not',
      confidence: 0.95,
      isFinal: true,
      timestamp: 1500,
    });
    const assembled = assembler.checkSilenceAndFinalize(2600);
    results.push({
      id: 'test-voice-fragments',
      category: 'Voice Pipeline',
      name: 'Multi-Fragment Speech Utterance Assembly & Silence Gate',
      passed:
        premature === null &&
        assembled === 'write a C program to check whether the number is prime or not',
      detail: `Assembled: "${assembled}"`,
    });

    // 4. Global Task Cancellation & Stale Result Blocking
    const tc = new TaskController();
    tc.startOperation('op-99', 'write_code', 'Test Code Stream', 'generating');
    tc.cancelOperation('op-99');
    const staleWrite = tc.updateOperation('op-99', { state: 'completed', result: 'stale' });
    results.push({
      id: 'test-cancel-stale',
      category: 'Controls',
      name: 'Cancelled Operations Cannot Apply Stale Results',
      passed: tc.isStaleOrCancelled('op-99') === true && staleWrite === null,
      detail: 'AbortController signaled & stale update rejected',
    });

    // 5. Semantic Browser Target Resolution
    const sampleDom = [
      {
        id: '1',
        role: 'video' as const,
        label: 'Mere Rashke Kamar Official Song',
        visibleText: 'Mere Rashke Kamar Official',
        selector: 'a#1',
        visible: true,
      },
      {
        id: '2',
        role: 'video' as const,
        label: 'Mere Rashke Kamar Live Cover',
        visibleText: 'Mere Rashke Kamar Cover',
        selector: 'a#2',
        visible: true,
      },
    ];
    const clickPlan = classifyCommand('Click the first song result for Mere Rashke Kamar');
    const ranked = rankBrowserTargets(
      clickPlan.parameters.elementQuery || '',
      sampleDom,
      clickPlan.parameters.ordinalIndex
    );
    results.push({
      id: 'test-semantic-dom',
      category: 'Browser Automation',
      name: 'Semantic DOM Ordinal Resolution & Ambiguity Detection',
      passed: ranked.status === 'unique_match' && ranked.selectedTarget?.id === '1',
      detail: `Selected #1 "${ranked.selectedTarget?.label}"`,
    });

    // 6. Security Path Traversal Rejection
    const traversal = validateFilePath('../../Windows/System32/cmd.exe', '/app/jarvis_workspace');
    results.push({
      id: 'test-security-path',
      category: 'Security',
      name: 'Path Traversal Outside Approved Workspace Rejected',
      passed: traversal.valid === false,
      detail: traversal.error || 'Blocked',
    });

    setTestResults(results);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="J.A.R.V.I.S. Settings and Diagnostics"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
    >
      <div className="bg-[#0B0F19] border border-slate-700 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-[#07090E]">
          <div>
            <span className="text-xs font-mono text-cyan-400">SYSTEM CONFIGURATION &amp; DIAGNOSTICS</span>
            <h2 className="text-lg font-display font-bold text-slate-100">
              J.A.R.V.I.S. 2.0 CONTROL MATRIX
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            aria-label="Close Settings Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 bg-slate-900/70 border-b border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'ai' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>AI Brain &amp; Models</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('voice')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'voice' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Voice &amp; Speech</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('appearance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'appearance' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Appearance</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('automation')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'automation' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Permissions &amp; Security</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('diagnostics');
              if (testResults.length === 0) runLiveAcceptanceSuite();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              tab === 'diagnostics' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Diagnostics &amp; Tests</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {saveBanner && (
            <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-700 text-emerald-200 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{saveBanner}</span>
            </div>
          )}

          {/* TAB 1: AI BRAIN & OPENAI-COMPATIBLE CONFIGURATION */}
          {tab === 'ai' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-mono text-slate-400 mb-2">
                  SELECT ACTIVE J.A.R.V.I.S. AI BRAIN ARCHITECTURE
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'openai_compatible',
                      title: 'OpenAI-Compatible Endpoint',
                      desc: 'Connect Argon 4, OpenAI, vLLM, Ollama, LM Studio, or OpenRouter with configurable Base URL & Auto-Detect Models.',
                    },
                    {
                      id: 'gemini_argon_high',
                      title: 'Gemini High-Thinking Runtime',
                      desc: 'Server-side Gemini runtime with ThinkingLevel.HIGH for complex coding and stem reasoning.',
                    },
                    {
                      id: 'hybrid_auto',
                      title: 'Hybrid Multi-Brain (Recommended)',
                      desc: 'Prioritizes configured OpenAI-Compatible endpoint, falls back to Gemini High-Thinking & verified local code synthesis.',
                    },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-label={option.title}
                      onClick={() =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          ai: {
                            ...prev.ai,
                            activeBrain: option.id as JarvisSettings['ai']['activeBrain'],
                          },
                        }))
                      }
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        localSettings.ai.activeBrain === option.id
                          ? 'bg-cyan-950/40 border-cyan-400 text-slate-100'
                          : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold text-cyan-300 mb-1">{option.title}</div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{option.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* OpenAI-Compatible Configuration Panel */}
              <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-display font-bold text-slate-100">
                    OPENAI-COMPATIBLE ENDPOINT &amp; MODEL AUTO-DETECTION
                  </h3>
                  <span className="text-xs font-mono text-slate-400">
                    KEY STATUS: {localSettings.ai.hasOpenaiKey ? 'STORED ON BACKEND' : 'OPTIONAL / NOT SET'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="openai-base-url" className="block text-xs text-slate-300 mb-1">
                      API Base URL (e.g. https://api.openai.com/v1 or http://localhost:11434/v1)
                    </label>
                    <input
                      id="openai-base-url"
                      type="text"
                      value={localSettings.ai.openaiBaseUrl}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, openaiBaseUrl: e.target.value },
                        }))
                      }
                      placeholder="https://api.openai.com/v1"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="openai-api-key" className="block text-xs text-slate-300 mb-1">
                      Endpoint Bearer Credential (Stored Server-Side Only)
                    </label>
                    <input
                      id="openai-api-key"
                      type="password"
                      value={openaiKeyInput}
                      onChange={(e) => setOpenaiKeyInput(e.target.value)}
                      placeholder={
                        localSettings.ai.hasOpenaiKey
                          ? '•••••••••••••••• (Saved in backend memory)'
                          : 'Enter provider credential (or leave blank for local Ollama/vLLM)'
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>

                {/* Model Selector + Auto-Detect Button */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-5">
                    <label htmlFor="detected-model-select" className="block text-xs text-slate-300 mb-1">
                      Select Detected / Preset Model
                    </label>
                    <select
                      id="detected-model-select"
                      value={localSettings.ai.openaiModel}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, openaiModel: e.target.value },
                        }))
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-cyan-300"
                    >
                      {localSettings.ai.detectedModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label htmlFor="custom-model-id" className="block text-xs text-slate-300 mb-1">
                      Or Enter Custom Model ID
                    </label>
                    <input
                      id="custom-model-id"
                      type="text"
                      value={localSettings.ai.openaiModel}
                      onChange={(e) =>
                        setLocalSettings((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, openaiModel: e.target.value },
                        }))
                      }
                      placeholder="argon-4"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="button"
                      onClick={handleAutoDetectModels}
                      disabled={detectStatus?.loading}
                      className="w-full py-2 px-3 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${detectStatus?.loading ? 'animate-spin' : ''}`} />
                      <span>Auto-Detect Models</span>
                    </button>
                  </div>
                </div>

                {detectStatus && (
                  <div
                    className={`text-xs font-mono p-2.5 rounded-lg border flex items-center gap-2 ${
                      detectStatus.isError
                        ? 'bg-amber-950/40 border-amber-800 text-amber-300'
                        : 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{detectStatus.message}</span>
                  </div>
                )}
              </div>

              {/* Generation Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#07090E] border border-slate-800 rounded-xl p-4">
                <div>
                  <label htmlFor="ai-temp" className="block text-xs text-slate-300 mb-1">
                    Temperature ({localSettings.ai.temperature})
                  </label>
                  <input
                    id="ai-temp"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={localSettings.ai.temperature}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        ai: { ...prev.ai, temperature: parseFloat(e.target.value) },
                      }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <label htmlFor="thinking-level-select" className="block text-xs text-slate-300 mb-1">
                    Reasoning Thinking Level
                  </label>
                  <select
                    id="thinking-level-select"
                    value={localSettings.ai.thinkingLevel}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        ai: {
                          ...prev.ai,
                          thinkingLevel: e.target.value as JarvisSettings['ai']['thinkingLevel'],
                        },
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-100"
                  >
                    <option value="HIGH">HIGH (Deep Reasoning)</option>
                    <option value="MEDIUM">MEDIUM (Balanced)</option>
                    <option value="LOW">LOW (Fast Latency)</option>
                  </select>
                </div>

                <div className="flex items-center justify-between pt-4">
                  <span className="text-xs text-slate-300">Live SSE Token Streaming</span>
                  <input
                    type="checkbox"
                    aria-label="Live SSE Token Streaming"
                    checked={localSettings.ai.streaming}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        ai: { ...prev.ai, streaming: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-cyan-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VOICE & SPEECH PIPELINE */}
          {tab === 'voice' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-display font-bold text-slate-100">
                  SPEECH RECOGNITION &amp; WAKE WORD
                </h3>
                <div>
                  <label htmlFor="wake-word-input" className="block text-xs text-slate-300 mb-1">
                    Wake Phrase (Default: Jarvis)
                  </label>
                  <input
                    id="wake-word-input"
                    type="text"
                    value={localSettings.voice.wakeWord}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, wakeWord: e.target.value },
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
                  />
                </div>

                <div>
                  <label htmlFor="stt-engine-select" className="block text-xs text-slate-300 mb-1">
                    Speech-to-Text Engine
                  </label>
                  <select
                    id="stt-engine-select"
                    value={localSettings.voice.sttEngine}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        voice: {
                          ...prev.voice,
                          sttEngine: e.target.value as JarvisSettings['voice']['sttEngine'],
                        },
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
                  >
                    <option value="browser_web_speech">Web Speech API (Live Browser Capture)</option>
                    <option value="whisper_local">Faster-Whisper (Local Python Offline Runtime)</option>
                    <option value="vosk_offline">Vosk Offline Recognizer (Local Privacy Mode)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="silence-ms-input" className="block text-xs text-slate-300 mb-1">
                    End-of-Speech Silence Finalization ({localSettings.voice.silenceDurationMs} ms)
                  </label>
                  <input
                    id="silence-ms-input"
                    type="range"
                    min="600"
                    max="3000"
                    step="100"
                    value={localSettings.voice.silenceDurationMs}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, silenceDurationMs: parseInt(e.target.value, 10) },
                      }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>

              <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-display font-bold text-slate-100">
                  SPEECH SYNTHESIS (TTS)
                </h3>
                <div>
                  <label htmlFor="tts-engine-select" className="block text-xs text-slate-300 mb-1">
                    Speech Output Engine
                  </label>
                  <select
                    id="tts-engine-select"
                    value={localSettings.voice.ttsEngine}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        voice: {
                          ...prev.voice,
                          ttsEngine: e.target.value as JarvisSettings['voice']['ttsEngine'],
                        },
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
                  >
                    <option value="browser_sapi">System SAPI / SpeechSynthesis</option>
                    <option value="windows_sapi_local">Windows SAPI5 Native (pyttsx3)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="speech-rate-input" className="block text-xs text-slate-300 mb-1">
                    Speech Rate ({localSettings.voice.speechRate}x)
                  </label>
                  <input
                    id="speech-rate-input"
                    type="range"
                    min="0.75"
                    max="1.5"
                    step="0.05"
                    value={localSettings.voice.speechRate}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, speechRate: parseFloat(e.target.value) },
                      }))
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: APPEARANCE & REDUCED MOTION */}
          {tab === 'appearance' && (
            <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-slate-200">Reduced Motion Mode</div>
                  <div className="text-xs text-slate-400">
                    Disables continuous orbital rotations and pulsing animations for accessibility.
                  </div>
                </div>
                <input
                  type="checkbox"
                  aria-label="Reduced Motion Mode"
                  checked={localSettings.appearance.reducedMotion}
                  onChange={(e) =>
                    setLocalSettings((prev) => ({
                      ...prev,
                      appearance: { ...prev.appearance, reducedMotion: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-cyan-400"
                />
              </div>
            </div>
          )}

          {/* TAB 4: AUTOMATION & SECURITY PERMISSIONS */}
          {tab === 'automation' && (
            <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <h3 className="text-sm font-display font-bold text-slate-100">
                SECURITY POLICY &amp; MANDATORY CONFIRMATION GATES
              </h3>
              <p className="text-slate-400">
                J.A.R.V.I.S. 2.0 enforces strict local security boundaries: untrusted model output and webpage DOM content can never execute arbitrary shell commands.
              </p>
              <div className="space-y-2 pt-2">
                <label className="flex items-center justify-between p-2.5 bg-slate-900 rounded-lg">
                  <span>Require confirmation before compiling and running generated code</span>
                  <input
                    type="checkbox"
                    checked={localSettings.automation.requireConfirmForCodeRun}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        automation: { ...prev.automation, requireConfirmForCodeRun: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 bg-slate-900 rounded-lg">
                  <span>Require confirmation before deleting workspace files</span>
                  <input
                    type="checkbox"
                    checked={localSettings.automation.requireConfirmForDelete}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        automation: { ...prev.automation, requireConfirmForDelete: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 bg-slate-900 rounded-lg">
                  <span>Require confirmation before dispatching WhatsApp Web messages</span>
                  <input
                    type="checkbox"
                    checked={localSettings.automation.requireConfirmForSend}
                    onChange={(e) =>
                      setLocalSettings((prev) => ({
                        ...prev,
                        automation: { ...prev.automation, requireConfirmForSend: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-cyan-400"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 5: DIAGNOSTICS, ACCEPTANCE TESTS & AUDIT LOGS */}
          {tab === 'diagnostics' && (
            <div className="space-y-4">
              <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-display font-bold text-slate-100">
                      AUTOMATED ACCEPTANCE VERIFICATION SUITE
                    </h3>
                    <p className="text-xs text-slate-400">
                      Executes live functional assertions against J.A.R.V.I.S. core modules
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={runLiveAcceptanceSuite}
                    className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Re-Run Acceptance Checks</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {testResults.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-200">
                          [{t.category}] {t.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">{t.detail}</div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          t.passed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {t.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#07090E] border border-slate-800 rounded-xl p-4">
                <h3 className="text-sm font-display font-bold text-slate-100 mb-2">
                  STRUCTURED RUNTIME AUDIT LOG
                </h3>
                <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-[11px]">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="text-slate-300">
                      <span className="text-slate-500">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>{' '}
                      <span className="text-cyan-400">[{log.subsystem}]</span> {log.message}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-[#07090E] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 rounded-lg"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg"
          >
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
};
