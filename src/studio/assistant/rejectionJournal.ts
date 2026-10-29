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

/** Records the rejection in the matching task's journal and returns that task's record as saved, or null when no task matches. */
export async function recordRejectionInJournal(projectId: string, change: RejectedChange, rejection: Rejection, ports?: JournalPorts): Promise<WorkPacket | null> {
  const io = ports ?? await defaultPorts();
  for (const packet of await io.listWorkPackets(projectId)) {
    const events = await io.readWorkEvents(packet.id);
    const made = events.some((event) => event.kind === 'tool-result' && (event.payload as { tool?: unknown })?.tool === change.tool
      && receiptRevision((event.payload as { result?: unknown }).result) === change.designRevision);
    if (!made) continue;
    return io.saveWorkEvent(packet, 'person-rejected-change', { tool: change.tool, fromDesignRevision: rejection.fromRevision, toDesignRevision: rejection.toRevision,
      at: rejection.at, chatEntryId: rejection.chatEntryId, how: 'undo of exactly this change, at the design revision it left' });
  }
  return null;
}
