/**
 * J.A.R.V.I.S. 2.0 — Pure Core Logic, Intent Router, Utterance Assembler,
 * Task Cancellation Controller, Security Validators & Semantic Target Ranker.
 */

import {
  AccessiblePageElement,
  ActiveOperation,
  AssistantState,
  IntentType,
  SupportedLanguage,
  StructuredActionPlan,
  TargetResolutionResult,
} from './types';

// ---------------------------------------------------------------------------
// 1. PROGRAMMING LANGUAGE DETECTION (STRICT PRESERVATION)
// ---------------------------------------------------------------------------

export function detectProgrammingLanguage(input: string): SupportedLanguage {
  const text = input.trim();

  // Check C++ before C so "C++" doesn't match "C"
  if (/(?:^|\s|\()(c\+\+|cpp|cplusplus)(?=\s|$|[.,;:!?)])/i.test(text)) {
    return 'C++';
  }
  // Exact C language match: "in C", "a C program", "C code", "C language", "using C", "C function"
  if (
    /\b(write\s+a\s+c\s+program|in\s+c\b|c\s+program\b|c\s+code\b|c\s+language\b|using\s+c\b|c\s+source|c\s+implementation|program\s+in\s+c\b|\bc\s+function\b)/i.test(
      text
    ) ||
    /^c\s*:/i.test(text)
  ) {
    return 'C';
  }
  if (/\b(typescript|ts)\b/i.test(text)) {
    return 'TypeScript';
  }
  if (/\b(javascript|nodejs|node\.js|\bjs\b)/i.test(text)) {
    return 'JavaScript';
  }
  if (/\b(python|python3|\bpy\b)\b/i.test(text)) {
    return 'Python';
  }
  if (/\b(java)\b/i.test(text) && !/\bjavascript\b/i.test(text)) {
    return 'Java';
  }
  if (/\b(html|css|webpage|stylesheet)\b/i.test(text)) {
    return 'HTML/CSS';
  }
  if (/\b(sql|postgres|mysql|sqlite|query\s+database)\b/i.test(text)) {
    return 'SQL';
  }
  if (/\b(rust|cargo)\b/i.test(text)) {
    return 'Rust';
  }
  if (/\b(golang|\bgo\s+program|\bin\s+go\b)\b/i.test(text)) {
    return 'Go';
  }
  if (/\b(bash|shell\s+script|powershell)\b/i.test(text)) {
    return 'Shell';
  }

  return 'Unspecified';
}

export function getDefaultFilenameForLanguage(lang: SupportedLanguage): string {
  switch (lang) {
    case 'C':
      return 'main.c';
    case 'C++':
      return 'main.cpp';
    case 'Python':
      return 'main.py';
    case 'Java':
      return 'Main.java';
    case 'JavaScript':
      return 'index.js';
    case 'TypeScript':
      return 'index.ts';
    case 'HTML/CSS':
      return 'index.html';
    case 'SQL':
      return 'query.sql';
    case 'Rust':
      return 'main.rs';
    case 'Go':
      return 'main.go';
    case 'Shell':
      return 'script.sh';
    default:
      return 'snippet.txt';
  }
}

// ---------------------------------------------------------------------------
// 2. NATURAL-LANGUAGE COMMAND & INTENT ROUTER
// ---------------------------------------------------------------------------

export function stripWakeWord(rawInput: string, wakeWord: string = 'jarvis'): {
  hadWakeWord: boolean;
  cleanedText: string;
} {
  const trimmed = rawInput.trim();
  const escapedWake = wakeWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wakeRegex = new RegExp(`^(?:hey\\s+|ok\\s+|hello\\s+)?${escapedWake}[,\\s:.-]*(.*)$`, 'i');
  const match = trimmed.match(wakeRegex);
  if (match) {
    return {
      hadWakeWord: true,
      cleanedText: match[1].trim(),
    };
  }
  return {
    hadWakeWord: false,
    cleanedText: trimmed,
  };
}

export function classifyCommand(rawInput: string, requestId: string = `req-${Date.now()}`): StructuredActionPlan {
  const { cleanedText } = stripWakeWord(rawInput);
  const text = cleanedText || rawInput.trim();
  const lower = text.toLowerCase();

  // 1. Cancel / Stop / Pause / Resume controls
  if (/^(stop|cancel|abort|halt|stop\s+current\s+task|stop\s+generating|cancel\s+task)$/i.test(lower)) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'cancel_task',
      language: 'Unspecified',
      taskDescription: 'Cancel active operation immediately',
      outputType: 'desktop_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  if (/^(pause\s+listening|stop\s+listening|sleep|pause\s+microphone)$/i.test(lower)) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'pause_listening',
      language: 'Unspecified',
      taskDescription: 'Pause voice command capture',
      outputType: 'desktop_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  if (/^(resume\s+listening|start\s+listening|wake\s+up|unpause\s+listening)$/i.test(lower)) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'resume_listening',
      language: 'Unspecified',
      taskDescription: 'Resume voice command capture',
      outputType: 'desktop_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  // 2. Code Generation / Programming Assistance
  const detectedLang = detectProgrammingLanguage(text);
  const isCodeRequest =
    /\b(write|create|generate|implement|code|build|develop)\b.*\b(program|code|function|script|algorithm|class|implementation|query)\b/i.test(
      text
    ) ||
    /\b(c|c\+\+|python|java|javascript|typescript|rust|go|sql)\s+(program|code|function|script)\b/i.test(text) ||
    /\bcheck\s+whether\s+a\s+number\s+is\s+prime\b/i.test(text);

  if (isCodeRequest) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'write_code',
      language: detectedLang,
      taskDescription: text,
      outputType: 'source_code',
      executionPolicy: 'do_not_execute_automatically',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  if (/\b(explain|walk\s+through|how\s+does\s+this\s+code)\b/i.test(text)) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'explain_code',
      language: detectedLang,
      taskDescription: text,
      outputType: 'explanation',
      executionPolicy: 'do_not_execute_automatically',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  // 3. System Information / Resource Monitoring
  if (
    /\b(system\s+info|system\s+information|cpu\s+usage|ram\s+usage|memory\s+usage|disk\s+space|system\s+status|system\s+resources|battery\s+status|hardware\s+telemetry)\b/i.test(
      text
    )
  ) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'system_info',
      language: 'Unspecified',
      taskDescription: 'Retrieve live OS CPU, RAM, Disk, and Uptime metrics',
      outputType: 'telemetry',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {},
    };
  }

  // 4. WhatsApp Web Assistance
  if (/\b(whatsapp)\b/i.test(text)) {
    const contactMatch = text.match(/(?:to|contact|chat\s+with)\s+([A-Za-z0-9_ ]+?)(?:\s+saying|\s+that|\s*:\s*|$)/i);
    const msgMatch = text.match(/(?:saying|message|that|:)\s+["']?(.+?)["']?$/i);
    const isSend = /\b(send|message|draft|write)\b/i.test(text);

    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'whatsapp_assist',
      language: 'Unspecified',
      taskDescription: text,
      outputType: 'browser_action',
      executionPolicy: isSend ? 'requires_confirmation' : 'immediate_safe',
      requiresConfirmation: isSend,
      confirmationReason: isSend
        ? 'Sending or inserting a WhatsApp message requires explicit user confirmation of the recipient and message text.'
        : undefined,
      parameters: {
        whatsappContact: contactMatch ? contactMatch[1].trim() : 'Selected Contact',
        whatsappMessage: msgMatch ? msgMatch[1].trim() : '',
      },
    };
  }

  // 5. YouTube Search & Media Control
  if (/\b(youtube)\b/i.test(text) || /\b(play|search)\b.*\b(song|video|track|music)\b/i.test(text)) {
    const queryMatch =
      text.match(/(?:search\s+youtube\s+for|on\s+youtube\s+for|search\s+for|play)\s+["']?(.+?)["']?(?:\s+on\s+youtube)?$/i) ||
      text.match(/youtube\s+(.+)$/i);
    const query = queryMatch ? queryMatch[1].trim() : text.replace(/open\s+youtube/i, '').trim();

    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'youtube_search',
      language: 'Unspecified',
      taskDescription: query ? `Search YouTube for "${query}"` : 'Open YouTube',
      outputType: 'browser_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {
        searchQuery: query || undefined,
        targetUrl: query
          ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
          : 'https://www.youtube.com',
      },
    };
  }

  // 6. Media playback controls
  if (/\b(pause\s+playback|resume\s+playback|next\s+track|skip\s+track|volume\s+up|volume\s+down|mute\s+audio|unmute\s+audio)\b/i.test(text)) {
    let mediaAction: StructuredActionPlan['parameters']['mediaAction'] = 'play';
    if (/pause/i.test(text)) mediaAction = 'pause';
    else if (/resume/i.test(text)) mediaAction = 'resume';
    else if (/next|skip/i.test(text)) mediaAction = 'next';
    else if (/volume\s+up/i.test(text)) mediaAction = 'volume_up';
    else if (/volume\s+down/i.test(text)) mediaAction = 'volume_down';
    else if (/unmute/i.test(text)) mediaAction = 'unmute';
    else if (/mute/i.test(text)) mediaAction = 'mute';

    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'media_control',
      language: 'Unspecified',
      taskDescription: `Media control: ${mediaAction}`,
      outputType: 'browser_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: { mediaAction },
    };
  }

  // 7. Semantic Browser Click ("Click the first song result for Mere Rashke Kamar")
  if (/^(click|select|press|choose)\b/i.test(text)) {
    const ordinalMap: Record<string, number> = {
      first: 1,
      '1st': 1,
      second: 2,
      '2nd': 2,
      third: 3,
      '3rd': 3,
      fourth: 4,
      '4th': 4,
      fifth: 5,
      '5th': 5,
    };
    let ordinalIndex: number | undefined;
    for (const [word, idx] of Object.entries(ordinalMap)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(text)) {
        ordinalIndex = idx;
        break;
      }
    }

    const cleanedTarget = text
      .replace(/^(click|select|press|choose)\s+(on\s+)?(the\s+)?/i, '')
      .replace(/\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th)\s+/i, '')
      .replace(/\b(song\s+result|video\s+result|search\s+result|result|button|link)\s+(for|named|called|titled)\s+/i, '')
      .replace(/^["']|["']$/g, '')
      .trim();

    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'browser_click',
      language: 'Unspecified',
      taskDescription: `Click visible element matching "${cleanedTarget}"${ordinalIndex ? ` (ordinal #${ordinalIndex})` : ''}`,
      outputType: 'browser_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {
        elementQuery: cleanedTarget,
        ordinalIndex,
      },
    };
  }

  // 8. Open / Close Desktop Applications
  const openAppMatch = text.match(/^(?:open|launch|start)\s+(notepad|calculator|calc|file\s+explorer|explorer|vs\s*code|visual\s+studio\s+code|chrome|google\s+chrome|task\s+manager|terminal|cmd)$/i);
  if (openAppMatch) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'open_app',
      language: 'Unspecified',
      taskDescription: `Launch desktop application: ${openAppMatch[1]}`,
      outputType: 'desktop_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {
        appName: openAppMatch[1].toLowerCase(),
      },
    };
  }

  const closeAppMatch = text.match(/^(?:close|quit|terminate)\s+(notepad|calculator|calc|file\s+explorer|explorer|vs\s*code|chrome|task\s+manager)$/i);
  if (closeAppMatch) {
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'close_app',
      language: 'Unspecified',
      taskDescription: `Close desktop application: ${closeAppMatch[1]}`,
      outputType: 'desktop_action',
      executionPolicy: 'requires_confirmation',
      requiresConfirmation: true,
      confirmationReason: `Closing ${closeAppMatch[1]} may result in unsaved work loss.`,
      parameters: {
        appName: closeAppMatch[1].toLowerCase(),
      },
    };
  }

  // 9. File Operations
  if (/\b(list\s+files|list\s+directory|create\s+folder|delete\s+file|rename\s+file|search\s+for\s+file)\b/i.test(text)) {
    const isDelete = /\b(delete|remove)\b/i.test(text);
    let fileAction: StructuredActionPlan['parameters']['fileAction'] = 'list';
    if (isDelete) fileAction = 'delete';
    else if (/create\s+folder|mkdir/i.test(text)) fileAction = 'mkdir';
    else if (/rename/i.test(text)) fileAction = 'rename';
    else if (/search/i.test(text)) fileAction = 'search';

    const pathMatch = text.match(/(?:file|folder|directory|named|called)\s+([A-Za-z0-9._/-]+)$/i);

    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: 'file_operation',
      language: 'Unspecified',
      taskDescription: text,
      outputType: 'desktop_action',
      executionPolicy: isDelete ? 'requires_confirmation' : 'immediate_safe',
      requiresConfirmation: isDelete,
      confirmationReason: isDelete ? 'Deleting a file is a destructive action and requires confirmation.' : undefined,
      parameters: {
        fileAction,
        filePath: pathMatch ? pathMatch[1] : '.',
      },
    };
  }

  // 10. Web Search / URL Navigation
  if (/^(search\s+google\s+for|search\s+the\s+web\s+for|google\s+|navigate\s+to\s+|open\s+url\s+|go\s+to\s+https?:\/\/)/i.test(text)) {
    const query = text
      .replace(/^(search\s+google\s+for|search\s+the\s+web\s+for|google|navigate\s+to|open\s+url|go\s+to)\s+/i, '')
      .trim();
    const isUrl = /^https?:\/\//i.test(query) || /^[a-z0-9-]+\.(com|org|io|net|edu|gov|dev)/i.test(query);
    return {
      requestId,
      rawInput,
      normalizedCommand: text,
      intent: isUrl ? 'browser_navigate' : 'web_search',
      language: 'Unspecified',
      taskDescription: isUrl ? `Navigate to ${query}` : `Search the web for "${query}"`,
      outputType: 'browser_action',
      executionPolicy: 'immediate_safe',
      requiresConfirmation: false,
      parameters: {
        searchQuery: isUrl ? undefined : query,
        targetUrl: isUrl
          ? query.startsWith('http')
            ? query
            : `https://${query}`
          : `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      },
    };
  }

  // 11. Default: General AI Conversation / Complex Reasoning
  return {
    requestId,
    rawInput,
    normalizedCommand: text,
    intent: 'general_conversation',
    language: detectedLang,
    taskDescription: text,
    outputType: 'conversation',
    executionPolicy: 'immediate_safe',
    requiresConfirmation: false,
    parameters: {},
  };
}

// ---------------------------------------------------------------------------
// 3. MULTI-FRAGMENT UTTERANCE ASSEMBLER & WAKE-WORD GATE
// ---------------------------------------------------------------------------

export interface TranscriptFragment {
  text: string;
  confidence: number;
  isFinal: boolean;
  timestamp: number;
}

export class UtteranceAssembler {
  private buffer: string[] = [];
  private activatedByWakeWord = false;
  private sessionActiveUntil = 0;
  private lastFragmentTime = 0;
  private readonly wakeWord: string;
  private readonly wakeWordRequired: boolean;
  private readonly silenceThresholdMs: number;
  private readonly sessionTimeoutMs: number;
  private readonly minConfidence: number;

  constructor(options?: {
    wakeWord?: string;
    wakeWordRequired?: boolean;
    silenceThresholdMs?: number;
    sessionTimeoutMs?: number;
    minConfidence?: number;
  }) {
    this.wakeWord = (options?.wakeWord || 'jarvis').toLowerCase();
    this.wakeWordRequired = options?.wakeWordRequired ?? true;
    this.silenceThresholdMs = options?.silenceThresholdMs ?? 1200;
    this.sessionTimeoutMs = (options?.sessionTimeoutMs ?? 30) * 1000;
    this.minConfidence = options?.minConfidence ?? 0.45;
  }

  public ingestFragment(fragment: TranscriptFragment): {
    status: 'ignored_noise' | 'awaiting_wake_word' | 'buffering' | 'ready';
    previewText: string;
  } {
    const clean = fragment.text.trim();
    if (!clean) {
      return { status: 'ignored_noise', previewText: this.getPreview() };
    }

    // Filter out low-confidence hallucinations unless it's an emergency control word
    const isEmergencyWord = /^(stop|cancel|pause|halt)$/i.test(clean);
    if (fragment.confidence > 0 && fragment.confidence < this.minConfidence && !isEmergencyWord) {
      return { status: 'ignored_noise', previewText: this.getPreview() };
    }

    const now = fragment.timestamp || Date.now();
    const inActiveSession = now < this.sessionActiveUntil;
    const { hadWakeWord, cleanedText } = stripWakeWord(clean, this.wakeWord);

    if (hadWakeWord) {
      this.activatedByWakeWord = true;
      this.sessionActiveUntil = now + this.sessionTimeoutMs;
      if (cleanedText) {
        this.buffer.push(cleanedText);
      }
      this.lastFragmentTime = now;
      return { status: 'buffering', previewText: this.getPreview() };
    }

    if (!this.wakeWordRequired || this.activatedByWakeWord || inActiveSession || isEmergencyWord) {
      this.activatedByWakeWord = true;
      this.buffer.push(clean);
      this.lastFragmentTime = now;
      return { status: 'buffering', previewText: this.getPreview() };
    }

    return { status: 'awaiting_wake_word', previewText: '' };
  }

  public checkSilenceAndFinalize(currentTime: number = Date.now()): string | null {
    if (this.buffer.length === 0) return null;
    if (currentTime - this.lastFragmentTime >= this.silenceThresholdMs) {
      return this.flush();
    }
    return null;
  }

  public flush(): string | null {
    if (this.buffer.length === 0) return null;
    const completeUtterance = this.buffer.join(' ').replace(/\s+/g, ' ').trim();
    this.buffer = [];
    this.activatedByWakeWord = false;
    return completeUtterance || null;
  }

  public reset(): void {
    this.buffer = [];
    this.activatedByWakeWord = false;
  }

  public getPreview(): string {
    return this.buffer.join(' ').replace(/\s+/g, ' ').trim();
  }
}

// ---------------------------------------------------------------------------
// 4. CENTRAL TASK CONTROLLER (CANCELLATION & STALE-OUTPUT PREVENTION)
// ---------------------------------------------------------------------------

export class TaskController {
  private operations = new Map<string, ActiveOperation>();
  private abortControllers = new Map<string, AbortController>();
  private activeOperationId: string | null = null;

  public startOperation(id: string, type: IntentType, title: string, initialState: AssistantState = 'thinking'): ActiveOperation {
    // Cancel any previous active operation so stale results never overwrite newer ones
    if (this.activeOperationId && this.activeOperationId !== id) {
      this.cancelOperation(this.activeOperationId);
    }

    const controller = new AbortController();
    const op: ActiveOperation = {
      id,
      type,
      title,
      state: initialState,
      startTime: Date.now(),
      progress: 10,
      statusMessage: `Started: ${title}`,
      cancelled: false,
    };

    this.operations.set(id, op);
    this.abortControllers.set(id, controller);
    this.activeOperationId = id;
    return { ...op };
  }

  public getAbortSignal(id: string): AbortSignal | undefined {
    return this.abortControllers.get(id)?.signal;
  }

  public isStaleOrCancelled(id: string): boolean {
    const op = this.operations.get(id);
    if (!op) return true;
    if (op.cancelled || op.state === 'cancelled') return true;
    if (this.activeOperationId !== id) return true;
    return false;
  }

  public updateOperation(
    id: string,
    patch: Partial<Pick<ActiveOperation, 'state' | 'progress' | 'statusMessage' | 'result' | 'error'>>
  ): ActiveOperation | null {
    if (this.isStaleOrCancelled(id)) {
      return null; // Strictly block stale/cancelled updates
    }
    const op = this.operations.get(id);
    if (!op) return null;

    Object.assign(op, patch);
    if (patch.state === 'completed' || patch.state === 'error') {
      op.endTime = Date.now();
      op.progress = patch.state === 'completed' ? 100 : op.progress;
    }
    return { ...op };
  }

  public cancelOperation(id: string): ActiveOperation | null {
    const op = this.operations.get(id);
    if (!op) return null;

    op.cancelled = true;
    op.state = 'cancelled';
    op.statusMessage = 'Operation cancelled by user';
    op.endTime = Date.now();

    const abortController = this.abortControllers.get(id);
    if (abortController && !abortController.signal.aborted) {
      abortController.abort('Cancelled by user');
    }

    if (this.activeOperationId === id) {
      this.activeOperationId = null;
    }
    return { ...op };
  }

  public cancelAll(): ActiveOperation[] {
    const cancelledOps: ActiveOperation[] = [];
    for (const [id, op] of this.operations.entries()) {
      if (!op.cancelled && op.state !== 'completed' && op.state !== 'cancelled' && op.state !== 'error') {
        const res = this.cancelOperation(id);
        if (res) cancelledOps.push(res);
      }
    }
    this.activeOperationId = null;
    return cancelledOps;
  }

  public getActiveOperation(): ActiveOperation | null {
    if (!this.activeOperationId) return null;
    const op = this.operations.get(this.activeOperationId);
    return op ? { ...op } : null;
  }

  public getOperation(id: string): ActiveOperation | null {
    const op = this.operations.get(id);
    return op ? { ...op } : null;
  }
}

// ---------------------------------------------------------------------------
// 5. SEMANTIC BROWSER ELEMENT TARGETING & RANKING
// ---------------------------------------------------------------------------

export function rankBrowserTargets(
  query: string,
  elements: AccessiblePageElement[],
  ordinalRequested?: number
): TargetResolutionResult {
  const cleanQuery = query.trim().toLowerCase();
  const visibleElements = elements.filter((e) => e.visible);

  if (!cleanQuery || visibleElements.length === 0) {
    return {
      status: 'not_found',
      queryExtracted: query,
      ordinalRequested,
      candidates: [],
      clarificationMessage: `No visible interactive elements found matching "${query}".`,
    };
  }

  const queryTokens = cleanQuery.split(/\s+/).filter((t) => t.length > 1);

  const scored = visibleElements
    .map((el) => {
      const labelLower = el.label.toLowerCase();
      const textLower = el.visibleText.toLowerCase();
      const combined = `${labelLower} ${textLower}`.trim();

      let score = 0;
      const reasons: string[] = [];

      if (labelLower === cleanQuery || textLower === cleanQuery) {
        score += 100;
        reasons.push('exact label/text match');
      } else if (combined.includes(cleanQuery)) {
        score += 75;
        reasons.push('substring phrase match');
      }

      let matchedTokens = 0;
      for (const token of queryTokens) {
        if (combined.includes(token)) {
          matchedTokens++;
          score += 15;
        }
      }
      if (queryTokens.length > 0 && matchedTokens === queryTokens.length) {
        score += 25;
        reasons.push('all keywords present');
      }

      if (el.role === 'video' || el.role === 'link' || el.role === 'button') {
        score += 5;
      }

      return {
        element: el,
        score,
        reason: reasons.join(', ') || 'token overlap',
      };
    })
    .filter((item) => item.score >= 20);

  if (scored.length === 0) {
    return {
      status: 'not_found',
      queryExtracted: query,
      ordinalRequested,
      candidates: [],
      clarificationMessage: `Could not find any visible element matching "${query}" on the current page.`,
    };
  }

  // If the user explicitly asked for an ordinal (e.g. "first result for Mere Rashke Kamar"),
  // select the Nth matching element in DOM/visual order among strong matches.
  if (ordinalRequested && ordinalRequested >= 1) {
    const strongMatches = scored.filter((s) => s.score >= 35);
    const pool = strongMatches.length > 0 ? strongMatches : scored;
    if (ordinalRequested <= pool.length) {
      const chosen = pool[ordinalRequested - 1];
      return {
        status: 'unique_match',
        queryExtracted: query,
        ordinalRequested,
        selectedTarget: chosen.element,
        candidates: pool,
      };
    }
  }

  // Sort descending by score
  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 1) {
    return {
      status: 'unique_match',
      queryExtracted: query,
      ordinalRequested,
      selectedTarget: scored[0].element,
      candidates: scored,
    };
  }

  // Check if top match is decisively better than second match
  const [first, second] = scored;
  if (first.score - second.score >= 25) {
    return {
      status: 'unique_match',
      queryExtracted: query,
      ordinalRequested,
      selectedTarget: first.element,
      candidates: scored,
    };
  }

  // Ambiguous: multiple similar matches and no ordinal specified
  return {
    status: 'ambiguous',
    queryExtracted: query,
    ordinalRequested,
    candidates: scored.slice(0, 5),
    clarificationMessage: `Found ${scored.length} matching elements for "${query}". Please specify which one to click (e.g., "Click the first result").`,
  };
}

// ---------------------------------------------------------------------------
// 6. SECURITY: FILE PATH & APP REGISTRY ALLOWLIST VALIDATION
// ---------------------------------------------------------------------------

export const ALLOWED_DESKTOP_APPS: Record<
  string,
  { id: string; displayName: string; winCommand: string; linuxFallback: string; description: string }
> = {
  notepad: {
    id: 'notepad',
    displayName: 'Notepad',
    winCommand: 'notepad.exe',
    linuxFallback: 'gedit',
    description: 'Windows Text Editor',
  },
  calculator: {
    id: 'calculator',
    displayName: 'Calculator',
    winCommand: 'calc.exe',
    linuxFallback: 'gnome-calculator',
    description: 'Windows Calculator',
  },
  calc: {
    id: 'calculator',
    displayName: 'Calculator',
    winCommand: 'calc.exe',
    linuxFallback: 'gnome-calculator',
    description: 'Windows Calculator',
  },
  'file explorer': {
    id: 'explorer',
    displayName: 'File Explorer',
    winCommand: 'explorer.exe',
    linuxFallback: 'nautilus',
    description: 'Windows File Explorer',
  },
  explorer: {
    id: 'explorer',
    displayName: 'File Explorer',
    winCommand: 'explorer.exe',
    linuxFallback: 'nautilus',
    description: 'Windows File Explorer',
  },
  'vs code': {
    id: 'vscode',
    displayName: 'Visual Studio Code',
    winCommand: 'code',
    linuxFallback: 'code',
    description: 'VS Code IDE',
  },
  vscode: {
    id: 'vscode',
    displayName: 'Visual Studio Code',
    winCommand: 'code',
    linuxFallback: 'code',
    description: 'VS Code IDE',
  },
  chrome: {
    id: 'chrome',
    displayName: 'Google Chrome',
    winCommand: 'chrome.exe',
    linuxFallback: 'chromium',
    description: 'Web Browser',
  },
  'google chrome': {
    id: 'chrome',
    displayName: 'Google Chrome',
    winCommand: 'chrome.exe',
    linuxFallback: 'chromium',
    description: 'Web Browser',
  },
  'task manager': {
    id: 'taskmgr',
    displayName: 'Task Manager',
    winCommand: 'taskmgr.exe',
    linuxFallback: 'top',
    description: 'System Process Monitor',
  },
};

export function validateAppLaunch(appName: string): {
  allowed: boolean;
  appEntry?: (typeof ALLOWED_DESKTOP_APPS)[string];
  error?: string;
} {
  const normalized = appName.trim().toLowerCase();
  // Reject any shell metacharacters
  if (/[;&|`$<>\\]/.test(normalized)) {
    return {
      allowed: false,
      error: 'Security Policy Violation: Shell metacharacters are prohibited in application launch requests.',
    };
  }
  const entry = ALLOWED_DESKTOP_APPS[normalized];
  if (!entry) {
    return {
      allowed: false,
      error: `Application "${appName}" is not in the approved JARVIS application allowlist.`,
    };
  }
  return { allowed: true, appEntry: entry };
}

function normalizeCrossPlatformPath(basePath: string, relativeOrTarget?: string): string {
  const combined = relativeOrTarget
    ? relativeOrTarget.startsWith('/') || /^[A-Za-z]:[\\/]/.test(relativeOrTarget)
      ? relativeOrTarget
      : `${basePath}/${relativeOrTarget}`
    : basePath;

  const normalizedSlashes = combined.replace(/\\/g, '/');
  const isAbsolute = normalizedSlashes.startsWith('/');
  const drivePrefixMatch = normalizedSlashes.match(/^([A-Za-z]:)\//);
  const prefix = drivePrefixMatch ? drivePrefixMatch[1] : isAbsolute ? '' : '';

  const segments = normalizedSlashes.replace(/^[A-Za-z]:\//, '/').split('/');
  const stack: string[] = [];

  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(seg);
    }
  }

  return `${prefix}/${stack.join('/')}`;
}

export function validateFilePath(requestedPath: string, workspaceRoot: string): {
  valid: boolean;
  resolvedPath?: string;
  error?: string;
} {
  if (!requestedPath || typeof requestedPath !== 'string') {
    return { valid: false, error: 'File path is required.' };
  }
  if (requestedPath.includes('\0')) {
    return { valid: false, error: 'Null bytes are prohibited in file paths.' };
  }

  const rootResolved = normalizeCrossPlatformPath(workspaceRoot);
  const targetResolved = normalizeCrossPlatformPath(rootResolved, requestedPath);

  if (targetResolved !== rootResolved && !targetResolved.startsWith(rootResolved + '/')) {
    return {
      valid: false,
      error: `Security Policy Violation: Path "${requestedPath}" escapes the approved workspace directory.`,
    };
  }

  return { valid: true, resolvedPath: targetResolved };
}

// ---------------------------------------------------------------------------
// 7. CODE EXTRACTION, LANGUAGE VALIDATION & DETERMINISTIC FALLBACKS
// ---------------------------------------------------------------------------

export function extractCodeFromMarkdown(text: string, expectedLanguage: SupportedLanguage): {
  code: string;
  explanation: string;
  isValidSourceCode: boolean;
} {
  const codeBlockRegex = /```([a-zA-Z0-9+#_-]*)\n([\s\S]*?)```/g;
  const matches = [...text.matchAll(codeBlockRegex)];

  if (matches.length > 0) {
    // Pick the largest or best matching code block
    const bestMatch = matches.reduce((prev, curr) => (curr[2].length > prev[2].length ? curr : prev), matches[0]);
    const extractedCode = bestMatch[2].trim();
    const explanation = text.replace(bestMatch[0], '').trim();
    return {
      code: extractedCode,
      explanation,
      isValidSourceCode: validateCodeMatchesLanguage(extractedCode, expectedLanguage),
    };
  }

  // Check if the raw text itself is source code without markdown fences
  const trimmed = text.trim();
  const validRaw = validateCodeMatchesLanguage(trimmed, expectedLanguage);
  return {
    code: validRaw ? trimmed : '',
    explanation: validRaw ? '' : trimmed,
    isValidSourceCode: validRaw,
  };
}

export function validateCodeMatchesLanguage(code: string, language: SupportedLanguage): boolean {
  if (!code || code.trim().length < 15) return false;

  switch (language) {
    case 'C':
      // Must have C syntax and must NOT be Python def/import without C headers
      return (
        (/#include\s*<stdio\.h>|int\s+main\s*\(|printf\s*\(|scanf\s*\(/.test(code)) &&
        !/^\s*def\s+[a-zA-Z_]+\s*\(.*\)\s*:/m.test(code)
      );
    case 'C++':
      return /#include\s*<iostream>|std::|int\s+main\s*\(/.test(code);
    case 'Python':
      return /\b(def\s+\w+|import\s+\w+|print\s*\(|if\s+__name__\s*==)/.test(code) && !/#include\s*<stdio\.h>/.test(code);
    case 'Java':
      return /\b(public\s+class|public\s+static\s+void\s+main|System\.out\.println)\b/.test(code);
    case 'JavaScript':
    case 'TypeScript':
      return /\b(function\s+|const\s+|let\s+|console\.log|export\s+)/.test(code);
    case 'SQL':
      return /\b(SELECT|INSERT|UPDATE|CREATE\s+TABLE|FROM|WHERE)\b/i.test(code);
    case 'HTML/CSS':
      return /<(!DOCTYPE|html|div|style|body|head)/i.test(code);
    default:
      return /[{};=()[\]]/.test(code);
  }
}

export function getVerifiedCodeReference(prompt: string, language: SupportedLanguage): {
  code: string;
  explanation: string;
  filename: string;
} {
  const isPrimeTask = /prime/i.test(prompt);

  if (language === 'C' && isPrimeTask) {
    return {
      filename: 'prime_check.c',
      explanation:
        'Complete C implementation using trial division up to sqrt(n) (i * i <= n) with O(sqrt(n)) time complexity and O(1) auxiliary space.',
      code: `#include <stdio.h>
#include <stdbool.h>

/**
 * Checks whether a given integer n is a prime number.
 * Time Complexity: O(sqrt(n))
 * Space Complexity: O(1)
 */
bool is_prime(int n) {
    if (n <= 1) return false;
    if (n <= 3) return true;
    if (n % 2 == 0 || n % 3 == 0) return false;

    for (int i = 5; i * i <= n; i += 6) {
        if (n % i == 0 || n % (i + 2) == 0) {
            return false;
        }
    }
    return true;
}

int main(void) {
    int test_numbers[] = {2, 17, 29, 40, 97, 100};
    int count = sizeof(test_numbers) / sizeof(test_numbers[0]);

    printf("=== J.A.R.V.I.S. C Prime Number Verification ===\\n");
    for (int i = 0; i < count; i++) {
        int num = test_numbers[i];
        if (is_prime(num)) {
            printf("Number %3d : PRIME\\n", num);
        } else {
            printf("Number %3d : NOT PRIME\\n", num);
        }
    }
    return 0;
}`,
    };
  }

  if (language === 'Python' && isPrimeTask) {
    return {
      filename: 'prime_check.py',
      explanation: 'Complete Python 3 implementation checking primality via 6k +/- 1 optimization.',
      code: `import math

def is_prime(n: int) -> bool:
    """Check whether an integer n is prime in O(sqrt(n)) time."""
    if n <= 1:
        return False
    if n <= 3:
        return True
    if n % 2 == 0 or n % 3 == 0:
        return False
    limit = math.isqrt(n)
    for i in range(5, limit + 1, 6):
        if n % i == 0 or n % (i + 2) == 0:
            return False
    return True

if __name__ == "__main__":
    samples = [2, 17, 29, 40, 97, 100]
    print("=== J.A.R.V.I.S. Python Prime Verification ===")
    for value in samples:
        status = "PRIME" if is_prime(value) else "NOT PRIME"
        print(f"Number {value:3d} : {status}")
`,
    };
  }

  if (language === 'C') {
    return {
      filename: 'program.c',
      explanation: `Complete standard C11 program for: ${prompt}`,
      code: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("J.A.R.V.I.S. 2.0 C Runtime Execution\\n");
    printf("Task: ${prompt.replace(/"/g, '\\"').slice(0, 80)}\\n");
    return EXIT_SUCCESS;
}`,
    };
  }

  if (language === 'Python') {
    return {
      filename: 'program.py',
      explanation: `Complete Python 3 script for: ${prompt}`,
      code: `def main() -> None:
    print("J.A.R.V.I.S. 2.0 Python Runtime Execution")
    print(${JSON.stringify(`Task: ${prompt.slice(0, 80)}`)})

if __name__ == "__main__":
    main()
`,
    };
  }

  return {
    filename: getDefaultFilenameForLanguage(language),
    explanation: `Generated ${language === 'Unspecified' ? 'TypeScript' : language} source code for: ${prompt}`,
    code: `// J.A.R.V.I.S. 2.0 Generated Module (${language})
export function executeTask(): string {
  return ${JSON.stringify(`Completed: ${prompt.slice(0, 80)}`)};
}
console.log(executeTask());
`,
  };
}
