// X-12: a change the person rejects after it was applied is recorded in the audit journal of the task that made it, hash-chained like
// every other event of that task, so the exported task record shows the change and its rejection together.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recordRejectionInJournal, type JournalPorts } from "./rejectionJournal.ts";
import type { WorkPacket } from "./workPacket.ts";
import type { WorkEvent } from "./workPacketStore.ts";

const receipt = (designRevision: number) => ({ isError: false, content: [{ type: "text", text: JSON.stringify({ designRevision, saved: true, created: 3 }) }] });
function store(packets: Array<{ id: string; updatedAt: string; events: Array<{ kind: string; payload: unknown }> }>) {
  const saved: Array<{ packetId: string; kind: string; payload: unknown }> = [];
  const ports: JournalPorts = {
    listWorkPackets: async () => packets.map((p) => ({ id: p.id, projectId: "job-1", updatedAt: p.updatedAt, sequence: p.events.length }) as unknown as WorkPacket),
    readWorkEvents: async (id) => (packets.find((p) => p.id === id)?.events ?? []).map((e, i) => ({ ...e, sequence: i + 1, packetId: id }) as unknown as WorkEvent),
    saveWorkEvent: async (packet, kind, payload) => { saved.push({ packetId: packet.id, kind, payload }); return { ...packet, sequence: packet.sequence + 1 } as WorkPacket; },
  };
  return { ports, saved };
}

test("the rejection is recorded in the task whose tool result left the rejected design revision", async () => {
  const { ports, saved } = store([
    { id: "newer", updatedAt: "2026-10-29T02:00:00.000Z", events: [{ kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(5) } }] },
    { id: "older", updatedAt: "2026-10-29T01:00:00.000Z", events: [{ kind: "tool-intent", payload: { tool: "draw_architect_elements" } }, { kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(3) } }] },
  ]);
  const at = "2026-10-29T03:00:00.000Z";
  const result = await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, { fromRevision: 3, toRevision: 6, at, chatEntryId: "entry-9" }, ports);
  assert.equal(result?.id, "older");
  assert.deepEqual(saved, [{ packetId: "older", kind: "person-rejected-change", payload: { tool: "draw_architect_elements", fromDesignRevision: 3, toDesignRevision: 6, at, chatEntryId: "entry-9", how: "undo of exactly this change, at the design revision it left" } }]);
});

test("a failed tool result, another tool or another revision does not match; with no matching task nothing is written", async () => {
  const { ports, saved } = store([
    { id: "p", updatedAt: "2026-10-29T01:00:00.000Z", events: [
      { kind: "tool-result", payload: { tool: "draw_architect_elements", result: { ...receipt(3), isError: true } } },
      { kind: "tool-result", payload: { tool: "edit_architect_elements", result: receipt(3) } },
      { kind: "tool-result", payload: { tool: "draw_architect_elements", result: receipt(4) } },
    ] },
  ]);
  assert.equal(await recordRejectionInJournal("job-1", { tool: "draw_architect_elements", designRevision: 3 }, { fromRevision: 3, toRevision: 4, at: "2026-10-29T03:00:00.000Z", chatEntryId: "e" }, ports), null);
  assert.deepEqual(saved, []);
});

test("the chat records the rejection in the task journal after the undo, and keeps its own copy of the task record current", () => {
  const source = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(source, /const journalled = await recordRejectionInJournal\(jobId, applied, \{ fromRevision: applied\.designRevision, toRevision: toRevision as number, at, chatEntryId: entryId \}\)\.catch\(\(\) => null\);/);
  assert.match(source, /workPacket: journalled && value\.workPacket\?\.id === journalled\.id \? journalled : value\.workPacket/);
  assert.match(source, /Recorded in the task record\./);
});

test("the receipt says where the rejection is recorded, and the saved chat keeps that", () => {
  const view = readFileSync(new URL("./ConversationView.tsx", import.meta.url), "utf8");
  const history = readFileSync(new URL("./chatHistory.ts", import.meta.url), "utf8");
  const chat = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(view, /entry\.rejected\.recordedInTask === true \? ' Recorded in the task record\.' : entry\.rejected\.recordedInTask === false \? " Recorded in this chat only: the task that made it is not in this device.s task records\." : ''/);
  assert.match(history, /recordedInTask: z\.boolean\(\)\.optional\(\)/);
  assert.match(chat, /rejected: \{ \.\.\.item\.rejected, recordedInTask: journalled !== null \}/);
});
