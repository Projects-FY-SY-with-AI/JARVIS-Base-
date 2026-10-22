import React from 'react';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
  Cpu,
  Code2,
  AlertTriangle,
  CheckCircle2,
  Radio,
} from 'lucide-react';
import { ActiveOperation, AssistantState } from '../core/types';

interface RoboticCoreProps {
  state: AssistantState;
  activeOperation: ActiveOperation | null;
  liveTranscript: string;
  utteranceStatus: string;
  listeningEnabled: boolean;
  listeningPaused: boolean;
  ttsMuted: boolean;
  isSpeaking: boolean;
  micAmplitude: number;
  reducedMotion: boolean;
  wakeWord: string;
  onStopTask: () => void;
  onToggleListening: () => void;
  onTogglePauseListening: () => void;
  onToggleMute: () => void;
  onSimulateVoiceUtterance: (fragments: string[]) => void;
}

const STATE_CONFIG: Record<
  AssistantState,
  {
    label: string;
    subtext: string;
    ringColor: string;
    coreGlow: string;
    textColor: string;
  }
> = {
  idle: {
    label: 'Nominal Standby',
    subtext: 'Awaiting voice wake word or manual command input',
    ringColor: 'border-cyan-500/40',
    coreGlow: 'shadow-[0_0_45px_rgba(6,182,212,0.22)]',
    textColor: 'text-cyan-400',
  },
  listening: {
    label: 'Listening Active',
    subtext: 'Capturing live microphone stream & voice activity',
    ringColor: 'border-cyan-400',
    coreGlow: 'shadow-[0_0_65px_rgba(34,211,238,0.45)]',
    textColor: 'text-cyan-300',
  },
  transcribing: {
    label: 'Assembling Utterance',
    subtext: 'Buffering speech fragments until end-of-speech silence',
    ringColor: 'border-sky-400',
    coreGlow: 'shadow-[0_0_60px_rgba(56,189,248,0.4)]',
    textColor: 'text-sky-300',
  },
  thinking: {
    label: 'Reasoning & Routing',
    subtext: 'Evaluating structured intent and execution plan',
    ringColor: 'border-blue-400',
    coreGlow: 'shadow-[0_0_70px_rgba(59,130,246,0.45)]',
    textColor: 'text-blue-300',
  },
  generating: {
    label: 'Streaming Code Synthesis',
    subtext: 'Generating validated source code in target language',
    ringColor: 'border-teal-400',
    coreGlow: 'shadow-[0_0_75px_rgba(45,212,191,0.45)]',
    textColor: 'text-teal-300',
  },
  executing: {
    label: 'Executing Action',
    subtext: 'Running authorized desktop or browser operation',
    ringColor: 'border-amber-400',
    coreGlow: 'shadow-[0_0_65px_rgba(251,191,36,0.38)]',
    textColor: 'text-amber-300',
  },
  speaking: {
    label: 'Voice Synthesis Active',
    subtext: 'Synchronized audio response playback in progress',
    ringColor: 'border-cyan-300',
    coreGlow: 'shadow-[0_0_80px_rgba(103,232,249,0.5)]',
    textColor: 'text-cyan-200',
  },
  cancelling: {
    label: 'Aborting Operation',
    subtext: 'Signaling cancellation token and halting subprocesses',
    ringColor: 'border-amber-500',
    coreGlow: 'shadow-[0_0_45px_rgba(245,158,11,0.3)]',
    textColor: 'text-amber-400',
  },
  cancelled: {
    label: 'Task Cancelled',
    subtext: 'Operation halted cleanly. Stale outputs suppressed.',
    ringColor: 'border-slate-500',
    coreGlow: 'shadow-[0_0_30px_rgba(100,116,139,0.2)]',
    textColor: 'text-slate-300',
  },
  completed: {
    label: 'Operation Complete',
    subtext: 'Task verified and output ready',
    ringColor: 'border-emerald-400/70',
    coreGlow: 'shadow-[0_0_50px_rgba(16,185,129,0.3)]',
    textColor: 'text-emerald-300',
  },
  error: {
    label: 'Recoverable Fault',
    subtext: 'See diagnostic status below for resolution details',
    ringColor: 'border-rose-500/80',
    coreGlow: 'shadow-[0_0_55px_rgba(244,63,94,0.38)]',
    textColor: 'text-rose-400',
  },
};

export const RoboticCore: React.FC<RoboticCoreProps> = ({
  state,
  activeOperation,
  liveTranscript,
  utteranceStatus,
  listeningEnabled,
  listeningPaused,
  ttsMuted,
  isSpeaking,
  micAmplitude,
  reducedMotion,
  wakeWord,
  onStopTask,
  onToggleListening,
  onTogglePauseListening,
  onToggleMute,
  onSimulateVoiceUtterance,
}) => {
  const effectiveState: AssistantState = isSpeaking && state === 'idle' ? 'speaking' : state;
  const cfg = STATE_CONFIG[effectiveState] || STATE_CONFIG.idle;
  const isBusy =
    effectiveState === 'thinking' ||
    effectiveState === 'generating' ||
    effectiveState === 'executing' ||
    effectiveState === 'transcribing' ||
    isSpeaking;

  // Compute dynamic scale strictly using compositor transform
  const dynamicScale = reducedMotion
    ? 1
    : effectiveState === 'listening' || effectiveState === 'speaking'
      ? 1 + Math.min(0.18, micAmplitude * 0.25)
      : isBusy
        ? 1.04
        : 1;

  return (
    <section
      aria-label="J.A.R.V.I.S. Central AI Core and Global Controls"
      className="bg-[#0B0F19] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between relative overflow-hidden"
    >
      {/* Top Status Header */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 pb-3.5">
        <div>
          <div className="text-xs font-mono text-slate-400">
            <span>CORE REACTOR TELEMETRY</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>WAKE PHRASE: &ldquo;{wakeWord.toUpperCase()}&rdquo;</span>
          </div>
          <h2 className={`text-xl font-bold tracking-tight mt-0.5 ${cfg.textColor}`} data-testid="assistant-state-label">
            {cfg.label}
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
          <span>STATE: {effectiveState.toUpperCase()}</span>
          <span className="text-slate-600">·</span>
          <span>{listeningEnabled ? (listeningPaused ? 'MIC PAUSED' : 'MIC LIVE') : 'MIC STANDBY'}</span>
        </div>
      </div>

      {/* Central Animated Robotic AI Core */}
      <div className="my-6 flex flex-col items-center justify-center relative select-none">
        <div
          className="relative w-52 h-52 flex items-center justify-center"
          style={{
            transform: `scale(${dynamicScale})`,
            transition: 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* Outer Calibration Ring */}
          <div
            className={`absolute inset-0 rounded-full border ${cfg.ringColor} ${
              !reducedMotion && isBusy ? 'animate-spin' : ''
            }`}
            style={{ animationDuration: '14s' }}
          />

          {/* Secondary Segmented Orbital Ring */}
          <div
            className={`absolute inset-4 rounded-full border border-dashed ${cfg.ringColor} opacity-75 ${
              !reducedMotion && (isBusy || effectiveState === 'listening') ? 'animate-spin' : ''
            }`}
            style={{ animationDuration: '9s', animationDirection: 'reverse' }}
          />

          {/* Inner Precision Reticle */}
          <div
            className={`w-36 h-36 rounded-full bg-[#070A12] border-2 ${cfg.ringColor} ${cfg.coreGlow} flex flex-col items-center justify-center p-4 text-center relative`}
          >
            {effectiveState === 'error' ? (
              <AlertTriangle className="w-8 h-8 text-rose-400 mb-1.5" />
            ) : effectiveState === 'generating' ? (
              <Code2 className="w-8 h-8 text-teal-300 mb-1.5" />
            ) : effectiveState === 'completed' ? (
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mb-1.5" />
            ) : effectiveState === 'listening' || effectiveState === 'transcribing' ? (
              <Radio className="w-8 h-8 text-cyan-300 mb-1.5" />
            ) : (
              <Cpu className={`w-8 h-8 ${cfg.textColor} mb-1.5`} />
            )}

            <span className="text-xs font-display font-bold tracking-wider text-slate-100">
              J.A.R.V.I.S. 2.0
            </span>
            <span className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
              {activeOperation ? `${activeOperation.progress}%` : 'READY'}
            </span>
          </div>
        </div>

        {/* Subtitle & Active Operation Status */}
        <p className="text-xs text-slate-400 text-center max-w-md mt-3">{cfg.subtext}</p>

        {activeOperation && (
          <div className="w-full max-w-md mt-3 bg-slate-900/90 border border-slate-800 rounded-lg p-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-300 mb-1.5">
              <span className="truncate">{activeOperation.title}</span>
              <span className="tabular-nums text-cyan-400 shrink-0 ml-2">{activeOperation.state.toUpperCase()}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.max(0.05, activeOperation.progress / 100)})` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Live Voice Transcript & Multi-Fragment Utterance Assembler Box */}
      <div className="bg-[#07090E] border border-slate-800/90 rounded-lg p-3.5 mb-4">
        <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-400 mb-1.5">
          <span>VOICE PIPELINE &amp; UTTERANCE ASSEMBLER</span>
          <span className="text-cyan-400">{utteranceStatus}</span>
        </div>
        <div
          className="text-sm font-mono text-slate-200 min-h-[2.25rem] flex items-center justify-between gap-3"
          data-testid="live-transcript-box"
        >
          <span className="truncate">
            {liveTranscript ||
              'Say "Jarvis, write a C program to check whether a number is prime" or use Voice Test below...'}
          </span>
          <button
            type="button"
            onClick={() =>
              onSimulateVoiceUtterance([
                'Jarvis, write a C program to check whether the',
                'number is prime or not',
              ])
            }
            className="px-2.5 py-1 text-xs font-mono text-cyan-300 bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-800/70 rounded transition-colors whitespace-nowrap shrink-0"
            title="Test multi-fragment speech utterance assembly without physical mic"
          >
            Test Multi-Part Voice
          </button>
        </div>
      </div>

      {/* Global Mandatory Controls Bar: STOP, PAUSE/RESUME, MIC, MUTE */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* 1. STOP CURRENT TASK (Prominent at all times) */}
        <button
          type="button"
          onClick={onStopTask}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            isBusy
              ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 shadow-sm'
              : 'bg-rose-950/60 hover:bg-rose-900/70 text-rose-200 border-rose-800/80'
          }`}
          aria-label="Stop Current Task"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Stop Task</span>
        </button>

        {/* 2. MICROPHONE ON / OFF */}
        <button
          type="button"
          onClick={onToggleListening}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            listeningEnabled
              ? 'bg-cyan-600 hover:bg-cyan-500 text-slate-950 border-cyan-400'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
          }`}
          aria-label={listeningEnabled ? 'Disable Microphone' : 'Enable Microphone'}
        >
          {listeningEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          <span>{listeningEnabled ? 'Mic Active' : 'Enable Mic'}</span>
        </button>

        {/* 3. PAUSE / RESUME LISTENING */}
        <button
          type="button"
          onClick={onTogglePauseListening}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            listeningPaused
              ? 'bg-amber-600/90 hover:bg-amber-500 text-slate-950 border-amber-400'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
          }`}
          aria-label={listeningPaused ? 'Resume Listening' : 'Pause Listening'}
        >
          {listeningPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          <span>{listeningPaused ? 'Resume Listen' : 'Pause Listen'}</span>
        </button>

        {/* 4. MUTE / UNMUTE SPEECH OUTPUT */}
        <button
          type="button"
          onClick={onToggleMute}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            ttsMuted
              ? 'bg-slate-800 text-amber-300 border-amber-700/70'
              : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
          }`}
          aria-label={ttsMuted ? 'Unmute Voice Output' : 'Mute Voice Output'}
        >
          {ttsMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{ttsMuted ? 'Unmute TTS' : 'Mute TTS'}</span>
        </button>
      </div>
    </section>
  );
};
