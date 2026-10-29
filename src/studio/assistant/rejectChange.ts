/**
 * X-12: rejecting a change that was already applied.
 *
 * Declining a proposal before it is applied leaves the design untouched (permissions.ts). A change that was allowed and applied
 * can be rejected from its own receipt in the chat: the app undoes exactly that change through the same undo the Sketch toolbar
 * uses, but only while the design is still exactly as that change left it (the design revision in its receipt is the live one).
 * Changes are rejected newest first, like an undo stack; once the newest is rejected the one before it becomes the newest, at
 * the revision the rejection produced. Nothing here touches the design: it decides which receipt may offer the action, and what
 * the model is told afterwards.
 */
export type RejectedMark = { at: string; fromRevision: number; toRevision: number; told?: boolean;
  /** True when the rejection is also an event in the audit journal of the task that made the change. */
  recordedInTask?: boolean;
  /** Where the rejection went in the task journal (rejectionJournal.ts); chats saved before it was kept carry recordedInTask only. */
  journal?: 'recorded' | 'no-task' | 'not-recorded' | 'unreadable' };
/** The fields of a chat entry this logic reads. */
export type ReviewEntry = { id: string; kind: string; toolName?: string; text: string; failed?: boolean; rejected?: RejectedMark };

const REJECTABLE_TOOLS = ['draw_architect_elements', 'edit_architect_elements'] as const;
const revisionIn = (text: string): number | null => {
  try {
    const value = JSON.parse(text);
    return Number.isSafeInteger(value?.designRevision) && value.designRevision > 0 && value.saved !== false ? value.designRevision : null;
  } catch { return null; }
};

/** The design revision a saved design edit left behind, read from its receipt; null for anything else. */
export function appliedDesignChange(entry: ReviewEntry): { tool: string; designRevision: number } | null {
  if (entry.kind !== 'tool' || entry.failed || !entry.toolName || !(REJECTABLE_TOOLS as readonly string[]).includes(entry.toolName)) return null;
  const designRevision = revisionIn(entry.text);
  return designRevision === null ? null : { tool: entry.toolName, designRevision };
}

/**
 * The entry whose "Reject this change" action may be offered now, or null. It is the newest applied change that has not been
 * rejected, and only when the live design revision is the one the transcript says the design is at.
 */
export function latestRejectableChange(entries: readonly ReviewEntry[], currentDesignRevision: number | null): string | null {
  let expected: number | null = null;
  let stack: string[] = [];
  for (const entry of entries) {
    const applied = appliedDesignChange(entry);
    if (applied) {
      expected = applied.designRevision;
      if (entry.rejected) expected = entry.rejected.toRevision; else stack.push(entry.id);
      continue;
    }
    // The assistant undid something itself: what it undid is not known here, so nothing earlier can be rejected from the chat.
    if (entry.kind === 'tool' && entry.toolName === 'undo_architect_change' && !entry.failed) {
      const revision = revisionIn(entry.text);
      if (revision !== null) { expected = revision; stack = []; }
    }
  }
  return currentDesignRevision !== null && expected === currentDesignRevision && stack.length ? stack[stack.length - 1] : null;
}

/** What the model is told before the next message when the person has rejected changes it made. Null when there is nothing new to say. */
export function rejectionNote(entries: readonly ReviewEntry[]): { text: string; ids: string[] } | null {
  const untold = entries.filter(entry => entry.rejected && !entry.rejected.told);
  if (!untold.length) return null;
  const last = untold[untold.length - 1].rejected!;
  const list = untold.map(entry => `${entry.toolName ?? 'a change'} (design revision ${entry.rejected!.fromRevision})`).join('; ');
  return {
    ids: untold.map(entry => entry.id),
    text: `Note from X-Ray (not typed by the user): the user rejected and undid ${untold.length} earlier change${untold.length === 1 ? '' : 's'}: ${list}. The design was restored to what it was before, as design revision ${last.toRevision}. Read the design before relying on anything those changes did.`,
  };
}
