// X-12: a change the person rejects after it was applied is recorded in the audit journal of the task that made it, hash-chained like
// every other event of that task, so the exported task record shows the change and its rejection together.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// A namespace import, so on the code before finding 7 the file still loads and each test fails on what it checks.
import * as journal from "./rejectionJournal.ts";
import type { JournalPorts } from "./rejectionJournal.ts";
const { recordRejectionInJournal } = journal;
const rejectionRecordNote = (status: string) => (journal as unknown as { rejectionRecordNote?: (s: string) => string }).rejectionRecordNote?.(status) ?? "(no rejectionRecordNote)";
const JOURNAL_ATTEMPTS = (journal as unknown as { JOURNAL_ATTEMPTS?: number }).JOURNAL_ATTEMPTS ?? NaN;
import type { WorkPacket } from "./workPacket.ts";
import type { WorkEvent } from "./workPacketStore.ts";

const receipt = (designRevision: number) => ({ isError: false, content: [{ type: "text", text: JSON.stringify({ designRevision, saved: true, created: 3 }) }] });
const CONFLICT = "Work packet changed in another action/window. Refresh before continuing.";
type Stored = { id: string; updatedAt: string; events: Array<{ kind: string; payload: unknown }> };
/**
 * An in-memory journal with the store's compare-and-swap: a save succeeds only from the sequence the task is at now.
 * `interleave` runs before each save, standing for another window that appends an event between this tab's read and its save.
 */
function store(packets: Stored[], interleave: (attempt: number, packets: Stored[]) => void = () => {}) {
  const saved: Array<{ packetId: string; kind: string; payload: unknown; fromSequence: number }> = [], tried: number[] = [];
  const view = (p: Stored) => ({ id: p.id, projectId: "job-1", updatedAt: p.updatedAt, sequence: p.events.length }) as unknown as WorkPacket;
  const ports: JournalPorts = {
    listWorkPackets: async () => packets.map(view),
    readWorkEvents: async (id) => (packets.find((p) => p.id === id)?.events ?? []).map((e, i) => ({ ...e, sequence: i + 1, packetId: id }) as unknown as WorkEvent),
    saveWorkEvent: async (packet, kind, payload) => {
      tried.push(packet.sequence);
      interleave(tried.length, packets);
      const live = packets.find((p) => p.id === packet.id)!;
      if (live.events.length !== packet.sequence) throw Error(CONFLICT);
      live.events.push({ kind, payload }); saved.push({ packetId: packet.id, kind, payload, fromSequence: packet.sequence });
      return view(live);
    },
  };
  return { ports, saved, tried };
}
const twelve = () => Array.from({ length: 11 }, () => ({ kind: "task-checkpoint", payload: {} })).concat([{ kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(3) } }]);
const anotherWindowAppends = (packets: Stored[]) => packets[0].events.push({ kind: "task-checkpoint", payload: { from: "another window" } });
const rejection = { fromRevision: 3, toRevision: 4, at: "2026-10-29T03:00:00.000Z", chatEntryId: "entry-9" };

test("the rejection is recorded in the task whose tool result left the rejected design revision", async () => {
  const { ports, saved } = store([
    { id: "newer", updatedAt: "2026-10-29T02:00:00.000Z", events: [{ kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(5) } }] },
    { id: "older", updatedAt: "2026-10-29T01:00:00.000Z", events: [{ kind: "tool-intent", payload: { tool: "draw_architect_elements" } }, { kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(3) } }] },
  ]);
  const at = "2026-10-29T03:00:00.000Z";
  const result: any = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, { fromRevision: 3, toRevision: 6, at, chatEntryId: "entry-9" }, ports);
  assert.equal(result.status, "recorded");
  assert.equal(result.status === "recorded" && result.packet.id, "older");
  assert.deepEqual(saved.map(({ fromSequence: _, ...s }) => s), [{ packetId: "older", kind: "person-rejected-change", payload: { tool: "draw_architect_elements", fromDesignRevision: 3, toDesignRevision: 6, at, chatEntryId: "entry-9", how: "undo of exactly this change, at the design revision it left" } }]);
});

test("a failed tool result, another tool or another revision does not match; with no matching task nothing is written", async () => {
  const { ports, saved } = store([
    { id: "p", updatedAt: "2026-10-29T01:00:00.000Z", events: [
      { kind: "tool-result", payload: { tool: "draw_architect_elements", result: { ...receipt(3), isError: true } } },
      { kind: "tool-result", payload: { tool: "edit_architect_elements", result: receipt(3) } },
      { kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(4) } },
    ] },
  ]);
  assert.deepEqual(await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, { fromRevision: 3, toRevision: 4, at: "2026-10-29T03:00:00.000Z", chatEntryId: "e" }, ports), { status: "no-task" });
  assert.deepEqual(saved, []);
});

// Review finding 7 (Codex, 2026-10-29): one save was attempted and a compare-and-swap conflict was swallowed; the chat then said the
// task was not on this device. The finding's input: the matching task is at sequence 12; after this tab reads it another window
// appends an event (sequence 13), so this tab's save from 12 is refused.
test("finding 7: after a compare-and-swap conflict the task is read again and the rejection is recorded on top of the other window's event", async () => {
  const packets = [{ id: "task", updatedAt: "2026-10-29T01:00:00.000Z", events: twelve() }];
  const { ports, saved, tried } = store(packets, (attempt, all) => { if (attempt === 1) anotherWindowAppends(all); });
  const result: any = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, rejection, ports);
  assert.equal(result.status, "recorded");
  assert.equal(result.status === "recorded" && result.attempts, 2);
  assert.deepEqual(tried, [12, 13], "the first save from 12 was refused; the second, after reading the task again, went from 13");
  assert.deepEqual(saved.map((s) => [s.kind, s.fromSequence]), [["person-rejected-change", 13]]);
  assert.deepEqual(packets[0].events.slice(-2).map((e) => e.kind), ["task-checkpoint", "person-rejected-change"]);
});

test("finding 7: a conflict on every attempt ends after a bounded number of tries, and says the task was found but the rejection could not be recorded", async () => {
  const packets = [{ id: "task", updatedAt: "2026-10-29T01:00:00.000Z", events: twelve() }];
  const { ports, saved, tried } = store(packets, (_attempt, all) => anotherWindowAppends(all));
  const result: any = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, rejection, ports);
  assert.equal(result.status, "not-recorded");
  assert.equal(tried.length, JOURNAL_ATTEMPTS);
  assert.ok(JOURNAL_ATTEMPTS >= 3 && JOURNAL_ATTEMPTS <= 5);
  assert.deepEqual(saved, []);
  const note = rejectionRecordNote(result.status);
  assert.match(note, /task that made it was found, but the rejection could not be recorded in its task record/);
  assert.doesNotMatch(note, /not in this device/);
});

test("a rejection another window already recorded is not recorded twice", async () => {
  const packets = [{ id: "task", updatedAt: "2026-10-29T01:00:00.000Z", events: twelve() }];
  const { ports, saved } = store(packets, (attempt, all) => {
    if (attempt === 1) all[0].events.push({ kind: "person-rejected-change", payload: { tool: "draw_architect_elements", chatEntryId: "entry-9" } });
  });
  const result: any = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, rejection, ports);
  assert.equal(result.status, "recorded");
  assert.deepEqual(saved, []);
  assert.equal(packets[0].events.filter((e) => e.kind === "person-rejected-change").length, 1);
});

test("task records that cannot be read are not reported as 'no task'", async () => {
  const ports: JournalPorts = { listWorkPackets: async () => { throw Error("blocked"); }, readWorkEvents: async () => [], saveWorkEvent: async (p) => p };
  const result: any = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, rejection, ports);
  assert.equal(result.status, "unreadable");
  assert.doesNotMatch(rejectionRecordNote(result.status), /not in this device/);
  assert.equal(rejectionRecordNote("recorded"), "Recorded in the task record.");
  assert.equal(rejectionRecordNote("no-task"), "Recorded in this chat only: the task that made it is not in this device's task records.");
});

test("the chat records the rejection in the task journal after the undo, keeps its own copy of the task record current, and says what happened", () => {
  const source = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(source, /const journal = await recordRejectionInJournal\(jobId, applied, \{ fromRevision: applied\.designRevision, toRevision: toRevision as number, at, chatEntryId: entryId \}\);/);
  assert.match(source, /workPacket: journal\.status === 'recorded' && value\.workPacket\?\.id === journal\.packet\.id \? journal\.packet : value\.workPacket/);
  assert.match(source, /rejectionRecordNote\(journal\.status\)/);
  assert.doesNotMatch(source, /not in this device.s task records/, "the chat's wording comes from rejectionRecordNote only");
});

test("the receipt says where the rejection is recorded, and the saved chat keeps that", () => {
  const view = readFileSync(new URL("./ConversationView.tsx", import.meta.url), "utf8");
  const history = readFileSync(new URL("./chatHistory.ts", import.meta.url), "utf8");
  const chat = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(view, /rejectionRecordNote\(/);
  assert.match(history, /journal: z\.enum\(\['recorded', 'no-task', 'not-recorded', 'unreadable'\]\)\.optional\(\)/);
  assert.match(history, /recordedInTask: z\.boolean\(\)\.optional\(\)/, "chats saved before this change still open");
  assert.match(chat, /rejected: \{ \.\.\.item\.rejected, recordedInTask: journal\.status === 'recorded', journal: journal\.status \}/);
});
