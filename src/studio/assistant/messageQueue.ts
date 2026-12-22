/**
 * FIFO prompt queue & double-Enter interrupt state machine for Live Assistant.
 * Keeps the composer unlocked while a turn is running:
 * - Single Enter while busy queues the draft cleanly for the active project.
 * - Double Enter within `DOUBLE_ENTER_WINDOW_MS` (600 ms) interrupts the active turn
 *   and immediately dispatches the new or next queued prompt.
 */

export const DOUBLE_ENTER_WINDOW_MS = 600;
export const MAX_QUEUED_PROMPTS = 12;

export interface QueuedPrompt {
  id: string;
  projectId: string;
  text: string;
  queuedAt: number;
}

export interface EnterKeyDecision {
  action: "send-now" | "enqueue" | "interrupt-and-send" | "noop";
  nextLastEnterAt: number;
  promptText?: string;
}

export function decideComposerEnter(params: {
  busy: boolean;
  draft: string;
  queuedForProject: readonly QueuedPrompt[];
  now: number;
  lastEnterAt: number;
}): EnterKeyDecision {
  const trimmed = params.draft.trim();
  if (!params.busy) {
    if (!trimmed) return { action: "noop", nextLastEnterAt: 0 };
    return { action: "send-now", nextLastEnterAt: 0, promptText: trimmed };
  }

  const isDoubleEnter =
    params.lastEnterAt > 0 && params.now - params.lastEnterAt <= DOUBLE_ENTER_WINDOW_MS;

  if (isDoubleEnter) {
    const promptText = trimmed || params.queuedForProject[0]?.text || "";
    if (!promptText) return { action: "noop", nextLastEnterAt: 0 };
    return { action: "interrupt-and-send", nextLastEnterAt: 0, promptText };
  }

  if (trimmed) {
    return { action: "enqueue", nextLastEnterAt: params.now, promptText: trimmed };
  }

  if (params.queuedForProject.length > 0) {
    // First Enter on an empty box when something is already queued arms double-Enter interrupt.
    return { action: "noop", nextLastEnterAt: params.now };
  }

  return { action: "noop", nextLastEnterAt: 0 };
}

export function enqueuePrompt(
  queue: readonly QueuedPrompt[],
  projectId: string,
  text: string,
  now = Date.now(),
  id = `q-${now}-${Math.random().toString(36).slice(2, 7)}`,
): QueuedPrompt[] {
  const trimmed = text.trim();
  if (!trimmed) return [...queue];
  const next = [...queue, { id, projectId, text: trimmed, queuedAt: now }];
  const forProject = next.filter((item) => item.projectId === projectId);
  if (forProject.length <= MAX_QUEUED_PROMPTS) return next;
  const oldestId = forProject[0]!.id;
  return next.filter((item) => item.id !== oldestId);
}

export function dequeueProjectPrompt(
  queue: readonly QueuedPrompt[],
  projectId: string,
): { next: QueuedPrompt | null; remaining: QueuedPrompt[] } {
  const idx = queue.findIndex((item) => item.projectId === projectId);
  if (idx < 0) return { next: null, remaining: [...queue] };
  return {
    next: queue[idx]!,
    remaining: [...queue.slice(0, idx), ...queue.slice(idx + 1)],
  };
}

export function removeQueuedPrompt(
  queue: readonly QueuedPrompt[],
  id: string,
): QueuedPrompt[] {
  return queue.filter((item) => item.id !== id);
}
