import test from "node:test";
import assert from "node:assert/strict";
import { assembleTurn, chooseBase, optimiseConversationHistory, readCarriedContext, rollbackFailedTurnContents, type ContextReaders } from "./contextTurn.ts";
import { contextState, measureContext, type HandoverEntry } from "./contextBudget.ts";
import { assistantRequestSchema, type AssistantContent } from "./contract.ts";
import { isPinnedUserEntry, PINNED_SENTINEL } from "./pinnedContext.ts";
import { DEFAULT_TRIGGER_AT } from "./compactTranscript.ts";
import type { ContextLogEntry } from "./contextLog.ts";
import { markWithheldCandidate, shortInteraction } from "./shortInteraction.ts";

/**
 * The send path in useAssistantChat.ts composes four pieces in a fixed order:
 *
 *     chooseBase -> shortInteraction -> readCarriedContext -> assembleTurn
 *
 * Each piece has its own suite. What was never covered is the composition itself, which is where
 * the SC-22 wiring lives and where a mistake is invisible: the transcript would still send, just
 * without the carried context or without its compaction persisting. These tests reproduce that
 * exact composition so a regression in the send path fails here rather than in a live chat.
 */

const userEntry = (text: string): AssistantContent => ({ role: "user", parts: [{ text }] });

const logEntry = (id: string): ContextLogEntry => ({
  id,
  at: "2026-01-01T00:00:00.000+10:00",
  topic: "Boundary fence",
  summary: "Traced the northern boundary and confirmed the setback.",
  evidence: "tool-receipt",
  tools: ["xray_read_design"],
});

/** A transcript long enough that the compactor actually cuts, mirroring a real chat. */
function longTranscript(rounds: number): AssistantContent[] {
  const contents: AssistantContent[] = [];
  for (let i = 0; i < rounds; i++) {
    contents.push(userEntry(`Request ${i}`));
    contents.push({ role: "model", parts: [{ functionCall: { id: `call-${i}`, name: "xray_read_design", args: {} } }] });
    contents.push({ role: "user", parts: [{ functionResponse: { id: `call-${i}`, name: "xray_read_design", response: { ok: true } } }] });
  }
  return contents;
}

/** Exactly what useAssistantChat.send does, so the test breaks when that composition changes. */
async function sendPath(
  stored: AssistantContent[],
  today: AssistantContent,
  readers: ContextReaders,
  jobId = "job-1",
) {
  const chosen = chooseBase(stored);
  const carried = await readCarriedContext(jobId, readers);
  const assembled = assembleTurn({
    base: shortInteraction(chosen.contents),
    carried,
    carriedCallIds: chosen.compaction.carriedCallIds,
    today,
  });
  return { chosen, carried, assembled };
}

const readers = (over: Partial<ContextReaders> = {}): ContextReaders => ({
  readProfile: async () => ({ notes: ["role: fencing contractor"] }),
  readLog: async () => [logEntry("e1")],
  ...over,
});

test("the send path carries the saved profile and digest as a pinned pair at index 0", async () => {
  const today = userEntry("Draw the eastern boundary.");
  const { assembled } = await sendPath([userEntry("Earlier question")], today, readers());

  assert.equal(assembled.pinned, true, "a stored profile and log entry must earn the pinned pair");
  assert.ok(isPinnedUserEntry(assembled.contents[0]), "the pinned pair must lead the transcript");
  const pinnedText = assembled.contents[0].parts.map(part => part.text ?? "").join("\n");
  assert.ok(pinnedText.startsWith(PINNED_SENTINEL), "the pair is found by its sentinel on the next turn");
  assert.ok(pinnedText.includes("fencing contractor"), "the carried profile must reach the model");
  assert.ok(pinnedText.includes("Boundary fence"), "the carried digest must reach the model");
});

test("the assembled request ends with the user entry and satisfies the provider contract", async () => {
  const today = userEntry("Draw the eastern boundary.");
  const { assembled } = await sendPath(longTranscript(DEFAULT_TRIGGER_AT), today, readers());

  const last = assembled.contents.at(-1);
  assert.equal(last?.role, "user", "the array must end with role 'user'");
  assert.equal(last?.parts[0]?.text, "Draw the eastern boundary.", "today's message must be last");
  // The full envelope, so the schema's own rule that a turn must end with user content is exercised
  // against what the wiring actually produces rather than against a fragment.
  assert.doesNotThrow(
    () => assistantRequestSchema.parse({
      schema: "xray.assistant-request/v1",
      requestId: "00000000-0000-4000-8000-000000000000",
      contents: assembled.contents,
      declarations: [],
      webSearch: false,
    }),
    "the wired composition must still satisfy the request schema",
  );
});

test("a long transcript is compacted before it is sent, and the stored base is the compacted one", async () => {
  const stored = longTranscript(DEFAULT_TRIGGER_AT);
  const { chosen, assembled } = await sendPath(stored, userEntry("Next"), readers());

  assert.equal(chosen.compaction.compacted, true, "a transcript past the trigger must compact");
  assert.ok(
    assembled.base.length < stored.length,
    `the stored base must shrink: ${assembled.base.length} entries from ${stored.length}`,
  );
  assert.ok(
    !assembled.base.includes(assembled.contents.at(-1)!),
    "the stored base must exclude today's entry so the next turn does not duplicate it",
  );
});

test("a failed profile read still sends the message and reports the loss", async () => {
  const { carried, assembled } = await sendPath(
    [userEntry("Earlier")],
    userEntry("Draw the eastern boundary."),
    readers({ readProfile: async () => { throw Error("IndexedDB unavailable"); } }),
  );

  assert.equal(carried.failed, true, "the failure must be reported, not swallowed");
  assert.match(carried.reason, /IndexedDB unavailable/, "the reason must survive for the notice");
  assert.equal(assembled.contents.at(-1)?.parts[0]?.text, "Draw the eastern boundary.",
    "the user's message must still be sent when carried context cannot be read");
});

test("both reads failing degrades to an unpinned send rather than blocking the user", async () => {
  const { carried, assembled } = await sendPath(
    [userEntry("Earlier")],
    userEntry("Still send this."),
    readers({
      readProfile: async () => { throw Error("profile store closed"); },
      readLog: async () => { throw Error("log store closed"); },
    }),
  );

  assert.equal(carried.failed, true);
  assert.equal(assembled.pinned, false, "nothing was carried, so no pair should occupy the budget");
  assert.equal(assembled.contents.at(-1)?.parts[0]?.text, "Still send this.");
});

test("an empty profile and empty log do not spend budget on an empty pair", async () => {
  const { assembled } = await sendPath(
    [userEntry("Earlier")],
    userEntry("Draw."),
    readers({ readProfile: async () => null, readLog: async () => [] }),
  );

  assert.equal(assembled.pinned, false, "an empty pair tells the model nothing and must be skipped");
  assert.ok(!isPinnedUserEntry(assembled.contents[0]));
});

test("the composed send path excludes withheld candidates while retaining delivered context and the current request", async () => {
  const stored: AssistantContent[] = [
    userEntry("Run the explicit fixture."),
    markWithheldCandidate({ role: "model", parts: [{ text: "Unsupported candidate result: 16." }] }),
    userEntry("[xray:tool-claim-check] No current invocation supports that result."),
    { role: "model", parts: [{ text: "Delivered answer: the required input is missing." }] },
  ];
  const before = structuredClone(stored);
  const today = userEntry("Here is the missing input; continue.");
  const { assembled } = await sendPath(stored, today, readers());
  const text = assembled.contents.flatMap(entry => entry.parts.map(part => part.text ?? "")).join("\n");
  assert.ok(isPinnedUserEntry(assembled.contents[0]));
  assert.ok(text.includes("Run the explicit fixture."));
  assert.ok(text.includes("Delivered answer: the required input is missing."));
  assert.ok(!text.includes("Unsupported candidate result"));
  assert.ok(!text.includes("[xray:tool-claim-check]"));
  assert.deepEqual(assembled.contents.at(-1), today);
  assert.deepEqual(stored, before, "the original audit transcript must remain unchanged");
});

test("a second turn upserts onto the same pinned pair instead of growing a new one", async () => {
  const first = await sendPath([userEntry("Earlier")], userEntry("First"), readers());
  // The next turn starts from what the first turn stored, exactly as the record does.
  const second = await sendPath(first.assembled.base, userEntry("Second"), readers());

  const pairs = second.assembled.contents.filter(entry => isPinnedUserEntry(entry)).length;
  assert.equal(pairs, 1, "the pinned pair must be replaced, never appended twice");
});

test("audit regression: refused turns before any provider response roll back contents so token count stays 0", () => {
  const initial: AssistantContent[] = [];
  const sentAttempt: AssistantContent[] = [
    userEntry("Current X-Ray project ID: demo\nReview sheet 8 and extract all materials.\n" + "x".repeat(3200)),
  ];
  assert.ok(measureContext(sentAttempt).tokens > 500, "sanity check: unsent attempt has measurable tokens");
  const afterFailure = rollbackFailedTurnContents(initial, sentAttempt, false);
  assert.deepEqual(afterFailure, []);
  assert.equal(measureContext(afterFailure).tokens, 0, "refused request must leave token counter at 0");
  const afterSuccess = rollbackFailedTurnContents(initial, sentAttempt, true);
  assert.equal(afterSuccess, sentAttempt, "completed turn retains transcript contents");
});

test("silent auto-optimisation compacts completed multi-turn chats and keeps valid provider requests", async () => {
  const completed: AssistantContent[] = [];
  for (let i = 0; i < 10; i++) {
    completed.push(
      userEntry(`Build storey ${i + 1}`),
      { role: "model", parts: [{ functionCall: { id: `tower-${i}`, name: "draw_architect_elements", args: {} } }] },
      { role: "user", parts: [{ functionResponse: { id: `tower-${i}`, name: "draw_architect_elements", response: { ok: true } } }] },
      { role: "model", parts: [{ text: `Completed storey ${i + 1}.` }] },
    );
  }
  const opt = optimiseConversationHistory({
    jobId: "tower-job",
    contents: completed,
    entries: [{ kind: "user", text: "Build a 10-storey tower" }, { kind: "assistant", text: "Completed storey 10." }],
  });
  assert.equal(opt.optimised, true);
  assert.equal(opt.strategy, "compacted");
  assert.ok(opt.contents.length < completed.length);
  assert.ok(opt.carriedCallIds.includes("tower-0"));

  const carried = await readCarriedContext("tower-job", readers());
  const assembled = assembleTurn({
    base: shortInteraction(opt.contents),
    carried,
    carriedCallIds: opt.carriedCallIds,
    today: userEntry("Add the rooftop plant room"),
  });
  assert.doesNotThrow(() => assistantRequestSchema.parse({
    schema: "xray.assistant-request/v1",
    requestId: "00000000-0000-4000-8000-000000000001",
    contents: assembled.contents,
    declarations: [],
    webSearch: false,
  }));
});

test("silent auto-optimisation falls back to carried handover seed when one massive turn hits 100% full", async () => {
  // Simulate ONE giant user turn with 65 sequential tool rounds (131 contents > CONTEXT_CONTENTS_FULL = 120)
  // where there are zero earlier user-text cut points for front-trim compaction.
  const hugeTurn: AssistantContent[] = [userEntry("Build the entire 25-storey tower in one go")];
  for (let i = 0; i < 65; i++) {
    hugeTurn.push(
      { role: "model", parts: [{ functionCall: { id: `mega-${i}`, name: "draw_architect_elements", args: {} } }] },
      { role: "user", parts: [{ functionResponse: { id: `mega-${i}`, name: "draw_architect_elements", response: { isError: false, text: `Step ${i} ok` } } }] },
    );
  }
  hugeTurn.push({ role: "model", parts: [{ text: "All 25 storeys are built." }] });

  const beforeMeasure = measureContext(hugeTurn);
  assert.equal(contextState(beforeMeasure.tokens, beforeMeasure).level, "full", "sanity: single giant turn hits 100% full");

  const entries: HandoverEntry[] = [
    { kind: "user", text: "Build the entire 25-storey tower in one go" },
    { kind: "tool", toolName: "draw_architect_elements", text: "Created 25 storeys; revision 26." },
    { kind: "assistant", text: "All 25 storeys are built." },
  ];
  const opt = optimiseConversationHistory({ jobId: "tower-job", contents: hugeTurn, entries });
  assert.equal(opt.optimised, true);
  assert.equal(opt.strategy, "handover-seed");
  assert.equal(opt.contents.length, 2, "condensed into 2-entry carried handover seed");
  const afterMeasure = measureContext(opt.contents);
  assert.equal(contextState(afterMeasure.tokens, afterMeasure).level, "ok", "optimised transcript returns cleanly to ok");
  assert.equal(opt.carriedCallIds.length, 65, "all 65 executed tool call IDs carried forward for replay protection");
  assert.match(opt.contents[0].parts[0].text ?? "", /Created 25 storeys; revision 26/);

  const carried = await readCarriedContext("tower-job", readers());
  const assembled = assembleTurn({
    base: shortInteraction(opt.contents),
    carried,
    carriedCallIds: opt.carriedCallIds,
    today: userEntry("Now check the fire stairs"),
  });
  assert.doesNotThrow(() => assistantRequestSchema.parse({
    schema: "xray.assistant-request/v1",
    requestId: "00000000-0000-4000-8000-000000000002",
    contents: assembled.contents,
    declarations: [],
    webSearch: false,
  }));
});
