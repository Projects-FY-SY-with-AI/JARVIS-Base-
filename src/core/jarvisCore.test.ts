/**
 * J.A.R.V.I.S. 2.0 — Automated Unit & Integration Logic Test Suite
 * Run via: tsx --test src/core/jarvisCore.test.ts
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCommand,
  detectProgrammingLanguage,
  extractCodeFromMarkdown,
  getVerifiedCodeReference,
  rankBrowserTargets,
  TaskController,
  UtteranceAssembler,
  validateAppLaunch,
  validateCodeMatchesLanguage,
  validateFilePath,
} from './jarvisCore';
import { AccessiblePageElement } from './types';

test('Part 8: C prime-checking request preserves C language and never substitutes Python', () => {
  const plan = classifyCommand('Jarvis, write a C program to check whether a number is prime or not.');
  assert.equal(plan.intent, 'write_code');
  assert.equal(plan.language, 'C');
  assert.equal(plan.outputType, 'source_code');
  assert.equal(plan.executionPolicy, 'do_not_execute_automatically');

  const ref = getVerifiedCodeReference(plan.normalizedCommand, plan.language);
  assert.equal(validateCodeMatchesLanguage(ref.code, 'C'), true);
  assert.equal(validateCodeMatchesLanguage(ref.code, 'Python'), false);
  assert.match(ref.code, /#include <stdio\.h>/);
  assert.match(ref.code, /bool is_prime\(int n\)/);
});

test('Part 8: Python is generated only when Python is explicitly requested', () => {
  const plan = classifyCommand('Write a Python program to check whether a number is prime');
  assert.equal(plan.intent, 'write_code');
  assert.equal(plan.language, 'Python');

  const ref = getVerifiedCodeReference(plan.normalizedCommand, plan.language);
  assert.equal(validateCodeMatchesLanguage(ref.code, 'Python'), true);
  assert.equal(validateCodeMatchesLanguage(ref.code, 'C'), false);
});

test('Part 8: C++ is distinguished accurately from C', () => {
  assert.equal(detectProgrammingLanguage('Write a C++ program for binary search'), 'C++');
  assert.equal(detectProgrammingLanguage('Write a C program for binary search'), 'C');
});

test('Part 4 & 8: Multi-fragment speech requests are assembled before execution', () => {
  const assembler = new UtteranceAssembler({
    wakeWord: 'jarvis',
    wakeWordRequired: true,
    silenceThresholdMs: 1000,
    minConfidence: 0.5,
  });

  // Fragment 1 with wake word
  const r1 = assembler.ingestFragment({
    text: 'Jarvis, write a C program to check whether the',
    confidence: 0.92,
    isFinal: true,
    timestamp: 1000,
  });
  assert.equal(r1.status, 'buffering');
  assert.equal(r1.previewText, 'write a C program to check whether the');
  // Not enough silence elapsed yet
  assert.equal(assembler.checkSilenceAndFinalize(1500), null);

  // Fragment 2 without repeating wake word
  const r2 = assembler.ingestFragment({
    text: 'number is prime or not',
    confidence: 0.95,
    isFinal: true,
    timestamp: 1600,
  });
  assert.equal(r2.status, 'buffering');
  assert.equal(r2.previewText, 'write a C program to check whether the number is prime or not');

  // After silence threshold elapses, complete utterance is finalized
  const finalCommand = assembler.checkSilenceAndFinalize(2700);
  assert.equal(finalCommand, 'write a C program to check whether the number is prime or not');

  const plan = classifyCommand(finalCommand!);
  assert.equal(plan.intent, 'write_code');
  assert.equal(plan.language, 'C');
});

test('Part 4: Background conversation without wake word and low-confidence noise are ignored', () => {
  const assembler = new UtteranceAssembler({
    wakeWord: 'jarvis',
    wakeWordRequired: true,
    minConfidence: 0.6,
  });

  const bg = assembler.ingestFragment({
    text: 'pass me the coffee cup please',
    confidence: 0.9,
    isFinal: true,
    timestamp: 1000,
  });
  assert.equal(bg.status, 'awaiting_wake_word');

  const noise = assembler.ingestFragment({
    text: 'Jarvis blargle fizz',
    confidence: 0.25,
    isFinal: false,
    timestamp: 1200,
  });
  assert.equal(noise.status, 'ignored_noise');
});

test('Part 5: Global Stop/Cancel prevents cancelled operations from applying stale results', () => {
  const controller = new TaskController();
  const op1 = controller.startOperation('op-1', 'write_code', 'Generate C Prime Program', 'generating');
  assert.equal(op1.state, 'generating');
  assert.equal(controller.isStaleOrCancelled('op-1'), false);

  // Cancel op-1
  const cancelled = controller.cancelOperation('op-1');
  assert.equal(cancelled?.state, 'cancelled');
  assert.equal(cancelled?.cancelled, true);
  assert.equal(controller.isStaleOrCancelled('op-1'), true);
  assert.equal(controller.getAbortSignal('op-1')?.aborted, true);

  // Late result from op-1 must be rejected
  const staleUpdate = controller.updateOperation('op-1', {
    state: 'completed',
    result: 'stale code output',
  });
  assert.equal(staleUpdate, null);
  assert.equal(controller.getOperation('op-1')?.state, 'cancelled');
});

test('Part 10: Semantic browser targeting resolves ordinal result and detects ambiguity', () => {
  const mockElements: AccessiblePageElement[] = [
    {
      id: 'yt-1',
      role: 'link',
      label: 'Mere Rashke Kamar - Official Full Song | Nusrat Fateh Ali Khan',
      visibleText: 'Mere Rashke Kamar - Official Full Song',
      selector: 'a#video-title-1',
      visible: true,
    },
    {
      id: 'yt-2',
      role: 'link',
      label: 'Mere Rashke Kamar Remix | Baadshaho | Rahat Fateh Ali Khan',
      visibleText: 'Mere Rashke Kamar Remix | Baadshaho',
      selector: 'a#video-title-2',
      visible: true,
    },
    {
      id: 'yt-3',
      role: 'button',
      label: 'Subscribe',
      visibleText: 'Subscribe',
      selector: 'button.sub',
      visible: true,
    },
  ];

  // 1. Ambiguous when no ordinal is provided and two songs match equally
  const ambiguousRes = rankBrowserTargets('Mere Rashke Kamar', mockElements);
  assert.equal(ambiguousRes.status, 'ambiguous');
  assert.equal(ambiguousRes.candidates.length, 2);

  // 2. Unique match when "first song result for Mere Rashke Kamar" is parsed
  const plan = classifyCommand('Click the first song result for Mere Rashke Kamar');
  assert.equal(plan.intent, 'browser_click');
  assert.equal(plan.parameters.ordinalIndex, 1);
  assert.equal(plan.parameters.elementQuery, 'Mere Rashke Kamar');

  const uniqueRes = rankBrowserTargets(
    plan.parameters.elementQuery!,
    mockElements,
    plan.parameters.ordinalIndex
  );
  assert.equal(uniqueRes.status, 'unique_match');
  assert.equal(uniqueRes.selectedTarget?.id, 'yt-1');

  // 3. Missing target handled honestly
  const missingRes = rankBrowserTargets('Nonexistent Quantum Opera', mockElements);
  assert.equal(missingRes.status, 'not_found');
});

test('Part 14 & 17: Security validators block path traversal and unapproved shell commands', () => {
  const workspace = '/tmp/jarvis_workspace';
  const safe = validateFilePath('projects/prime.c', workspace);
  assert.equal(safe.valid, true);

  const traversal = validateFilePath('../../etc/passwd', workspace);
  assert.equal(traversal.valid, false);
  assert.match(traversal.error!, /Security Policy Violation/);

  const validApp = validateAppLaunch('Notepad');
  assert.equal(validApp.allowed, true);
  assert.equal(validApp.appEntry?.winCommand, 'notepad.exe');

  const maliciousApp = validateAppLaunch('notepad.exe; rm -rf /');
  assert.equal(maliciousApp.allowed, false);

  const unknownApp = validateAppLaunch('format_disk.exe');
  assert.equal(unknownApp.allowed, false);
});

test('Part 12: WhatsApp message commands require explicit confirmation before sending', () => {
  const plan = classifyCommand('Send a WhatsApp message to Rohan saying I will join the meeting at 5 PM');
  assert.equal(plan.intent, 'whatsapp_assist');
  assert.equal(plan.requiresConfirmation, true);
  assert.equal(plan.executionPolicy, 'requires_confirmation');
  assert.equal(plan.parameters.whatsappContact, 'Rohan');
});

test('Part 8: Code extraction separates markdown fences from explanation and validates language', () => {
  const markdown = `Here is the C program you requested:\n\`\`\`c\n#include <stdio.h>\nint main(void) {\n    printf("Prime check\\n");\n    return 0;\n}\n\`\`\`\nCompile with gcc.`;
  const extracted = extractCodeFromMarkdown(markdown, 'C');
  assert.equal(extracted.isValidSourceCode, true);
  assert.match(extracted.code, /#include <stdio\.h>/);
  assert.doesNotMatch(extracted.code, /```/);
});
