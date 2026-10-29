/**
 * X-12: a change the person rejects after it was applied is recorded in the audit journal of the task that made it.
 *
 * The rejection itself is the Sketch workspace's own undo (rejectChange.ts decides when it is allowed). This adds the event
 * `person-rejected-change` to that task's hash-chained journal (workPacketStore.ts), so the exported task record holds the tool
 * result and its rejection together. The task is found by its saved tool result: the same tool, not failed, whose receipt left the
 * design revision the rejected change is at. Nothing is written when no task matches.
 */
import type { WorkPacket } from './workPacket.ts';
import type { WorkEvent } from './workPacketStore.ts';

export type JournalPorts = {
  listWorkPackets(projectId: string): Promise<WorkPacket[]>;
  readWorkEvents(packetId: string): Promise<WorkEvent[]>;
  saveWorkEvent(packet: WorkPacket, kind: string, payload: unknown): Promise<WorkPacket>;
};
export type RejectedChange = { tool: string; designRevision: number };
export type Rejection = { fromRevision: number; toRevision: number; at: string; chatEntryId: string };

const receiptRevision = (result: unknown): number | null => {
  const r = result as { isError?: unknown; content?: Array<{ text?: unknown }> } | null;
  if (!r || r.isError) return null;
  for (const part of r.content ?? []) {
    try { const value = JSON.parse(String(part.text)); if (Number.isSafeInteger(value?.designRevision) && value.saved !== false) return value.designRevision; } catch { /* not a receipt */ }
  }
  return null;
};

async function defaultPorts(): Promise<JournalPorts> {
  const store = await import('./workPacketStore.ts');
  return { listWorkPackets: store.listWorkPackets, readWorkEvents: store.readWorkEvents, saveWorkEvent: store.saveWorkEvent };
}

/** How many saves are tried when another action or window keeps advancing the task between this tab's read and its save. */
export const JOURNAL_ATTEMPTS = 3;
/**
 * What happened to the rejection in the task journal. `no-task`: no task on this device holds the change. `not-recorded`: the task
 * was found but every save was refused (review finding 7: another action or window advanced it each time). `unreadable`: the task
 * records could not be read, so whether a task holds the change is not known.
 */
export type JournalOutcome =
  | { status: 'recorded'; packet: WorkPacket; attempts: number }
  | { status: 'no-task' }
  | { status: 'not-recorded'; packetId: string; attempts: number; reason: string }
  | { status: 'unreadable'; reason: string };
export type JournalStatus = JournalOutcome['status'];

const reasonOf = (error: unknown) => error instanceof Error ? error.message : String(error);
const rejectionOf = (events: WorkEvent[], chatEntryId: string) => events.some((event) => event.kind === 'person-rejected-change' && (event.payload as { chatEntryId?: unknown })?.chatEntryId === chatEntryId);

/**
 * Records the rejection in the matching task's journal. The save is a compare-and-swap on the task's sequence and audit head; when
 * another action or window advanced the task in between, the task is read again and the save retried, up to JOURNAL_ATTEMPTS times.
 * A rejection already in the journal (recorded by another window) is not recorded twice.
 */
export async function recordRejectionInJournal(projectId: string, change: RejectedChange, rejection: Rejection, ports?: JournalPorts): Promise<JournalOutcome> {
  let io: JournalPorts, found: WorkPacket | null = null;
  try {
    io = ports ?? await defaultPorts();
    for (const packet of await io.listWorkPackets(projectId)) {
      const events = await io.readWorkEvents(packet.id);
      const made = events.some((event) => event.kind === 'tool-result' && (event.payload as { tool?: unknown })?.tool === change.tool
        && receiptRevision((event.payload as { result?: unknown }).result) === change.designRevision);
      if (made) { found = packet; break; }
    }
  } catch (error) { return { status: 'unreadable', reason: reasonOf(error) }; }
  if (!found) return { status: 'no-task' };
  const payload = { tool: change.tool, fromDesignRevision: rejection.fromRevision, toDesignRevision: rejection.toRevision,
    at: rejection.at, chatEntryId: rejection.chatEntryId, how: 'undo of exactly this change, at the design revision it left' };
  let packet: WorkPacket = found, reason = '';
  for (let attempt = 1; attempt <= JOURNAL_ATTEMPTS; attempt++) {
    try { return { status: 'recorded', packet: await io.saveWorkEvent(packet, 'person-rejected-change', payload), attempts: attempt }; }
    catch (error) { reason = reasonOf(error); }
    if (attempt === JOURNAL_ATTEMPTS) break;
    // Read the task again: its new sequence and audit head are what the next save must start from.
    try {
      const fresh = (await io.listWorkPackets(projectId)).find((item) => item.id === found!.id);
      if (!fresh) break;
      if (rejectionOf(await io.readWorkEvents(fresh.id), rejection.chatEntryId)) return { status: 'recorded', packet: fresh, attempts: attempt };
      packet = fresh;
    } catch (error) { reason = reasonOf(error); break; }
  }
  return { status: 'not-recorded', packetId: found.id, attempts: JOURNAL_ATTEMPTS, reason };
}

/** The sentence the receipt and the chat give for where the rejection is recorded. */
export function rejectionRecordNote(status: JournalStatus): string {
  switch (status) {
    case 'recorded': return 'Recorded in the task record.';
    case 'no-task': return "Recorded in this chat only: the task that made it is not in this device's task records.";
    case 'not-recorded': return 'The task that made it was found, but the rejection could not be recorded in its task record (it kept changing in another action or window); the rejection is recorded in this chat.';
    case 'unreadable': return "This device's task records could not be read, so the rejection is recorded in this chat only.";
  }
}
