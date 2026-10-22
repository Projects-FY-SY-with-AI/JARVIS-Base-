import React, { useState } from 'react';
import {
  Copy,
  Check,
  Save,
  Play,
  Square,
  Trash2,
  Minimize2,
  Maximize2,
  Terminal,
  Code2,
  MessageSquare,
  ShieldAlert,
} from 'lucide-react';
import { ChatMessage, SupportedLanguage } from '../core/types';

interface ResponseCodeWindowProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  messages: ChatMessage[];
  activeCode: {
    language: SupportedLanguage;
    code: string;
    filename: string;
    validated: boolean;
  };
  onUpdateCode: (newCode: string) => void;
  onSaveCodeToWorkspace: (filename: string, code: string) => Promise<void>;
  onClearHistory: () => void;
  onStopActiveTask: () => void;
  isGenerating: boolean;
}

export const ResponseCodeWindow: React.FC<ResponseCodeWindowProps> = ({
  isOpen,
  onToggleOpen,
  messages,
  activeCode,
  onUpdateCode,
  onSaveCodeToWorkspace,
  onClearHistory,
  onStopActiveTask,
  isGenerating,
}) => {
  const [activeTab, setActiveTab] = useState<'split' | 'code' | 'chat'>('split');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [saveFilename, setSaveFilename] = useState(activeCode.filename || 'prime_check.c');
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Safe Code Execution Confirmation & Console State
  const [showRunConfirm, setShowRunConfirm] = useState(false);
  const [isExecutingCode, setIsExecutingCode] = useState(false);
  const [execResult, setExecResult] = useState<{
    command: string;
    stdout: string;
    stderr: string;
    exitCode: number;
  } | null>(null);
  const [confirmClearChat, setConfirmClearChat] = useState(false);

  React.useEffect(() => {
    if (activeCode.filename) {
      setSaveFilename(activeCode.filename);
    }
  }, [activeCode.filename]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCode.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // Fallback
    }
  };

  const handleSave = async () => {
    const targetName = saveFilename.trim() || activeCode.filename || 'program.c';
    await onSaveCodeToWorkspace(targetName, activeCode.code);
    setSaveStatus(`Saved to workspace/${targetName}`);
    setTimeout(() => setSaveStatus(null), 2500);
  };

  const handleConfirmedRun = async () => {
    setShowRunConfirm(false);
    setIsExecutingCode(true);
    setExecResult(null);
    try {
      const resp = await fetch('/api/code/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: activeCode.code,
          language: activeCode.language,
          confirmed: true,
        }),
      });
      const data = await resp.json();
      setExecResult({
        command: data.command || `${activeCode.language} compiler`,
        stdout: data.stdout || '',
        stderr: data.stderr || data.error || '',
        exitCode: data.exitCode ?? (data.executed ? 0 : 1),
      });
    } catch (err: unknown) {
      setExecResult({
        command: 'sandbox runner',
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        exitCode: 1,
      });
    } finally {
      setIsExecutingCode(false);
    }
  };

  if (!isOpen) {
    return (
      <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-3 text-xs font-mono text-slate-300">
          <Code2 className="w-4 h-4 text-cyan-400" />
          <span>RESPONSE &amp; CODE WINDOW HIDDEN (ACTIVE STATE PRESERVED IN BACKGROUND)</span>
          <span className="text-slate-600">·</span>
          <span>{messages.length} MESSAGES</span>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          className="px-3.5 py-1.5 text-xs font-medium bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Open Response Window</span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Dedicated Response and Code Synthesis Window"
      className="bg-[#0B0F19] border border-slate-800/90 rounded-xl flex flex-col overflow-hidden"
    >
      {/* Window Header Bar */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#080B12]">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-display font-bold tracking-wide text-slate-100">
            RESPONSE &amp; CODE SYNTHESIS STUDIO
          </h3>
          <span className="text-xs font-mono text-slate-400">
            · LANGUAGE: <strong className="text-cyan-300" data-testid="code-language-label">{activeCode.language}</strong>
            {activeCode.validated && ' (VERIFIED)'}
          </span>
        </div>

        {/* View Mode Selector & Close Window Control */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('split')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'split' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Split View
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'code' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Code Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'chat' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Conversation ({messages.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleOpen}
            className="px-2.5 py-1 text-xs font-mono text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
            aria-label="Close Response Window"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Hide Window</span>
          </button>
        </div>
      </div>

      {/* Main Content Split Grid */}
      <div
        className={`grid gap-0 ${
          activeTab === 'split' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
        } divide-y lg:divide-y-0 lg:divide-x divide-slate-800`}
      >
        {/* Left/First Column: Conversation Stream */}
        {(activeTab === 'split' || activeTab === 'chat') && (
          <div className={`${activeTab === 'split' ? 'lg:col-span-5' : ''} flex flex-col h-[460px]`}>
            <div className="px-4 py-2 bg-slate-900/50 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5 font-mono">
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" />
                <span>CONVERSATION &amp; REASONING STREAM</span>
              </span>

              {!confirmClearChat ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearChat(true)}
                  className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClearChat(false);
                    }}
                    className="text-xs text-rose-400 font-semibold hover:underline"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearChat(false)}
                    className="text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3" data-testid="conversation-list">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-lg border text-sm ${
                    msg.role === 'user'
                      ? 'bg-slate-900/90 border-slate-800 text-slate-100 ml-4'
                      : msg.status === 'cancelled'
                        ? 'bg-slate-900/40 border-amber-800/60 text-slate-300 mr-2'
                        : msg.status === 'error'
                          ? 'bg-rose-950/30 border-rose-800/70 text-rose-200 mr-2'
                          : 'bg-[#070A12] border-slate-800/90 text-slate-200 mr-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400 mb-1.5">
                    <span>
                      {msg.role === 'user' ? 'USER COMMAND' : 'J.A.R.V.I.S.'}
                      {msg.providerUsed ? ` · ${msg.providerUsed}` : ''}
                      {msg.status === 'streaming' ? ' · STREAMING...' : ''}
                      {msg.status === 'cancelled' ? ' · [CANCELLED - INCOMPLETE]' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                      className="text-slate-400 hover:text-cyan-300 transition-colors"
                      aria-label={`Copy message ${msg.id}`}
                    >
                      {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div className="whitespace-pre-wrap leading-relaxed text-xs sm:text-sm">{msg.content}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Right/Second Column: Dedicated Code Editor & Safe Sandbox Runner */}
        {(activeTab === 'split' || activeTab === 'code') && (
          <div className={`${activeTab === 'split' ? 'lg:col-span-7' : ''} flex flex-col h-[460px] bg-[#07090E]`}>
            {/* Code Action Toolbar */}
            <div className="px-4 py-2 bg-slate-900/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label htmlFor="code-filename-input" className="sr-only">
                  Filename
                </label>
                <input
                  id="code-filename-input"
                  type="text"
                  value={saveFilename}
                  onChange={(e) => setSaveFilename(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs font-mono text-cyan-300 w-36 focus:outline-none focus:border-cyan-500"
                />
                {saveStatus && <span className="text-xs font-mono text-emerald-400">{saveStatus}</span>}
              </div>

              <div className="flex items-center gap-2">
                {isGenerating && (
                  <button
                    type="button"
                    onClick={onStopActiveTask}
                    className="px-2.5 py-1 text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Cancel Stream</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Save File</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowRunConfirm(true)}
                  disabled={isExecutingCode}
                  className="px-3 py-1 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isExecutingCode ? 'Running...' : 'Run Code'}</span>
                </button>
              </div>
            </div>

            {/* Confirmation Bar for Safe Code Execution */}
            {showRunConfirm && (
              <div className="px-4 py-2.5 bg-amber-950/60 border-b border-amber-700/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Confirm sandboxed execution ({activeCode.language}):{' '}
                    <code className="font-mono text-amber-300">
                      {activeCode.language === 'C'
                        ? 'gcc main.c -O2 -Wall -lm -o main_bin && ./main_bin'
                        : activeCode.language === 'Python'
                          ? 'python3 main.py'
                          : 'node index.mjs'}
                    </code>{' '}
                    (5s timeout, non-admin)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmedRun}
                    className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded whitespace-nowrap shrink-0"
                  >
                    Approve &amp; Execute
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRunConfirm(false)}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Source Code Editor Area */}
            <div className="flex-1 relative overflow-hidden flex flex-col">
              <label htmlFor="jarvis-code-editor" className="sr-only">
                Source Code Editor
              </label>
              <textarea
                id="jarvis-code-editor"
                data-testid="source-code-editor"
                value={activeCode.code}
                onChange={(e) => onUpdateCode(e.target.value)}
                spellCheck={false}
                className="w-full flex-1 bg-[#05070B] text-cyan-100 font-mono text-xs sm:text-[13px] leading-relaxed p-4 focus:outline-none resize-none overflow-y-auto selection:bg-cyan-500/30"
              />
            </div>

            {/* Sandbox Console Output Panel */}
            {execResult && (
              <div className="h-36 border-t border-slate-800 bg-[#040609] p-3 overflow-y-auto font-mono text-xs">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    <span>SANDBOX OUTPUT: {execResult.command}</span>
                  </span>
                  <span className={execResult.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    EXIT CODE: {execResult.exitCode}
                  </span>
                </div>
                {execResult.stdout && (
                  <pre className="text-emerald-300 whitespace-pre-wrap">{execResult.stdout}</pre>
                )}
                {execResult.stderr && (
                  <pre className="text-rose-400 whitespace-pre-wrap mt-1">{execResult.stderr}</pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
