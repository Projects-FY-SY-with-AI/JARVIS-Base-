import React, { useState, useEffect } from 'react';
import {
  Globe,
  Play,
  Pause,
  SkipForward,
  Volume2,
  VolumeX,
  FolderOpen,
  FileCode,
  Trash2,
  Send,
  AppWindow,
  MousePointerClick,
  Search,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AccessiblePageElement } from '../core/types';

interface BrowserSessionData {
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

interface WorkspaceFile {
  name: string;
  isDirectory: boolean;
  sizeBytes: number;
  updatedAt: number;
}

interface AutomationWorkspaceProps {
  onIssueCommand: (cmd: string) => void;
  onLoadFileToEditor: (filename: string, content: string) => void;
  refreshTrigger: number;
}

const APPROVED_WINDOWS_APPS = [
  { name: 'Notepad', command: 'Open Notepad' },
  { name: 'Calculator', command: 'Open Calculator' },
  { name: 'File Explorer', command: 'Open File Explorer' },
  { name: 'VS Code', command: 'Open VS Code' },
  { name: 'Chrome', command: 'Open Chrome' },
  { name: 'Task Manager', command: 'Open Task Manager' },
];

export const AutomationWorkspace: React.FC<AutomationWorkspaceProps> = ({
  onIssueCommand,
  onLoadFileToEditor,
  refreshTrigger,
}) => {
  const [subTab, setSubTab] = useState<'browser' | 'apps_files' | 'whatsapp'>('browser');
  const [browserState, setBrowserState] = useState<BrowserSessionData | null>(null);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [workspaceRoot, setWorkspaceRoot] = useState<string>('./jarvis_workspace');
  const [semanticQuery, setSemanticQuery] = useState('Click the first song result for Mere Rashke Kamar');
  const [youtubeQuery, setYoutubeQuery] = useState('Mere Rashke Kamar');
  const [deleteConfirmFile, setDeleteConfirmFile] = useState<string | null>(null);
  const [waContact, setWaContact] = useState('Rohan');
  const [waMessage, setWaMessage] = useState('Deployment verified and C compiler tests passing.');
  const [waStatus, setWaStatus] = useState<string | null>(null);

  const fetchAutomationState = async () => {
    try {
      const [bResp, fResp] = await Promise.all([fetch('/api/browser/state'), fetch('/api/files')]);
      if (bResp.ok) {
        const bData = await bResp.json();
        setBrowserState(bData);
        if (bData.whatsappDraft) {
          setWaContact(bData.whatsappDraft.contact);
          setWaMessage(bData.whatsappDraft.message);
        }
      }
      if (fResp.ok) {
        const fData = await fResp.json();
        setFiles(fData.files || []);
        if (fData.workspaceRoot) setWorkspaceRoot(fData.workspaceRoot);
      }
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    fetchAutomationState();
  }, [refreshTrigger]);

  const handleDirectElementClick = async (elementId: string) => {
    const resp = await fetch('/api/browser/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ elementId }),
    });
    if (resp.ok) {
      const data = await resp.json();
      if (data.browserState) setBrowserState(data.browserState);
    }
  };

  const handleOpenFile = async (filename: string) => {
    const resp = await fetch('/api/files/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
    });
    if (resp.ok) {
      const data = await resp.json();
      onLoadFileToEditor(data.filename, data.content);
    }
  };

  const handleConfirmDeleteFile = async (filename: string) => {
    const resp = await fetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, confirmed: true }),
    });
    if (resp.ok) {
      setDeleteConfirmFile(null);
      fetchAutomationState();
    }
  };

  const handleApproveWhatsAppSend = async () => {
    const resp = await fetch('/api/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contact: waContact,
        message: waMessage,
        confirmed: true,
      }),
    });
    if (resp.ok) {
      setWaStatus(`Authorized & dispatched to ${waContact} at ${new Date().toLocaleTimeString()}`);
      fetchAutomationState();
    }
  };

  return (
    <section
      aria-label="Windows Desktop, Browser, YouTube, and WhatsApp Automation Panel"
      className="bg-[#0B0F19] border border-slate-800/90 rounded-xl p-4 flex flex-col justify-between"
    >
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
        <div>
          <span className="text-xs font-mono text-slate-400">LOCAL DESKTOP &amp; BROWSER RUNTIME</span>
          <h3 className="text-sm font-display font-bold text-slate-100 mt-0.5">
            SEMANTIC AUTOMATION &amp; SYSTEM CONTROL
          </h3>
        </div>

        <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('browser')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'browser' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Browser &amp; YouTube
          </button>
          <button
            type="button"
            onClick={() => setSubTab('apps_files')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'apps_files' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Apps &amp; Files ({files.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whatsapp')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'whatsapp' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            WhatsApp Gate
          </button>
        </div>
      </div>

      {/* TAB 1: BROWSER DOM TARGETING & YOUTUBE MEDIA */}
      {subTab === 'browser' && (
        <div className="space-y-3">
          {/* Active Browser URL & YouTube Search Bar */}
          <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
              <span className="flex items-center gap-1.5 truncate">
                <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">{browserState?.currentUrl || 'https://www.youtube.com'}</span>
              </span>
              <button
                type="button"
                onClick={fetchAutomationState}
                className="text-slate-400 hover:text-cyan-300 ml-2 shrink-0"
                aria-label="Refresh Browser DOM State"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex gap-2">
              <label htmlFor="yt-search-field" className="sr-only">
                YouTube Search Query
              </label>
              <input
                id="yt-search-field"
                type="text"
                value={youtubeQuery}
                onChange={(e) => setYoutubeQuery(e.target.value)}
                placeholder="Search YouTube for song or topic..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => onIssueCommand(`Search YouTube for ${youtubeQuery}`)}
                className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search YouTube</span>
              </button>
            </div>
          </div>

          {/* Media Playback Controller */}
          <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono text-slate-400">
                MEDIA STREAM: {browserState?.mediaState.playing ? 'PLAYING' : 'PAUSED'} · VOL{' '}
                {browserState?.mediaState.volume ?? 80}%
              </div>
              <div className="text-xs font-medium text-slate-200 truncate" data-testid="media-now-playing">
                {browserState?.mediaState.title || 'No active media stream'}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onIssueCommand(browserState?.mediaState.playing ? 'Pause playback' : 'Resume playback')
                }
                className="p-2 bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-slate-700 rounded-lg"
                aria-label={browserState?.mediaState.playing ? 'Pause Media Playback' : 'Resume Media Playback'}
              >
                {browserState?.mediaState.playing ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onIssueCommand('Next track')}
                className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg"
                aria-label="Skip to Next Track"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onIssueCommand(browserState?.mediaState.muted ? 'Unmute audio' : 'Mute audio')
                }
                className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg"
                aria-label="Toggle Media Mute"
              >
                {browserState?.mediaState.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Semantic DOM Target Resolver */}
          <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3">
            <div className="text-xs font-mono text-slate-400 mb-2">
              VISIBLE ACCESSIBLE DOM TARGETS ({browserState?.visibleElements.length || 0})
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto mb-2.5">
              {browserState?.visibleElements.map((el, i) => (
                <div
                  key={el.id}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-slate-900/70 border border-slate-800/80 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-200 truncate">
                      #{i + 1} [{el.role.toUpperCase()}] {el.label}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">{el.selector}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDirectElementClick(el.id)}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 rounded text-xs font-mono transition-colors whitespace-nowrap shrink-0"
                  >
                    Click Target
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <label htmlFor="semantic-click-input" className="sr-only">
                Semantic Click Command
              </label>
              <input
                id="semantic-click-input"
                type="text"
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => onIssueCommand(semanticQuery)}
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>Semantic Click</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: APPROVED WINDOWS APPS & SAFE WORKSPACE FILES */}
      {subTab === 'apps_files' && (
        <div className="space-y-3">
          <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3">
            <div className="text-xs font-mono text-slate-400 mb-2 flex items-center gap-1.5">
              <AppWindow className="w-3.5 h-3.5 text-cyan-400" />
              <span>ALLOWLISTED WINDOWS DESKTOP APPLICATIONS</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {APPROVED_WINDOWS_APPS.map((app) => (
                <button
                  key={app.name}
                  type="button"
                  onClick={() => onIssueCommand(app.command)}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 rounded-lg text-xs font-medium text-slate-200 text-left transition-colors whitespace-nowrap shrink-0"
                >
                  Launch {app.name}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
              <span className="flex items-center gap-1.5 truncate">
                <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="truncate">SANDBOX WORKSPACE: {workspaceRoot}</span>
              </span>
              <button
                type="button"
                onClick={fetchAutomationState}
                className="text-cyan-400 hover:underline ml-2 shrink-0"
              >
                Refresh
              </button>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {files.map((file) => (
                <div
                  key={file.name}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-slate-900/70 border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCode className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="font-mono text-slate-200 truncate">{file.name}</span>
                    <span className="text-slate-500 font-mono tabular-nums">({file.sizeBytes} B)</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenFile(file.name)}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded font-mono text-[11px]"
                    >
                      Open
                    </button>
                    {deleteConfirmFile === file.name ? (
                      <button
                        type="button"
                        onClick={() => handleConfirmDeleteFile(file.name)}
                        className="px-2 py-0.5 bg-rose-600 text-white rounded font-mono text-[11px]"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmFile(file.name)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                        aria-label={`Delete ${file.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WHATSAPP WEB ASSISTANCE WITH MANDATORY CONFIRMATION */}
      {subTab === 'whatsapp' && (
        <div className="bg-[#07090E] border border-slate-800 rounded-lg p-3.5 space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>WHATSAPP WEB AUTHORIZATION GATE</span>
            </span>
            <span>CONFIRMATION REQUIRED</span>
          </div>

          <div>
            <label htmlFor="wa-contact-input" className="block text-xs text-slate-400 mb-1">
              Recipient Contact or Group
            </label>
            <input
              id="wa-contact-input"
              type="text"
              value={waContact}
              onChange={(e) => setWaContact(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="wa-message-input" className="block text-xs text-slate-400 mb-1">
              Drafted Message Content
            </label>
            <textarea
              id="wa-message-input"
              rows={3}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 resize-none"
            />
          </div>

          {waStatus && <div className="text-xs font-mono text-emerald-400">{waStatus}</div>}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">
              J.A.R.V.I.S. never transmits messages without explicit user approval.
            </span>
            <button
              type="button"
              onClick={handleApproveWhatsAppSend}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Approve &amp; Send Message</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
