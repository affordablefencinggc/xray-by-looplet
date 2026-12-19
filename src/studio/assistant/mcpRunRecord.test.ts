import test from "node:test";
import assert from "node:assert/strict";
import { claimStep, closeRun, completeStep, getRunState, startRun } from "./mcpRunRecord.ts";

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test("durable MCP run record tracks multi-step engineering progress across chats & providers with idempotency", () => {
  const storage = makeMemoryStorage();
  const jobId = "proj-tower-1";

  const empty = getRunState(jobId, undefined, storage);
  assert.equal(empty.activeRun, null);

  const started = startRun(
    {
      expectedJobId: jobId,
      kind: "high-rise-design",
      title: "25-Storey Tower Full Audit",
      idempotencyKey: "req-1",
      steps: [
        { key: "tower", title: "Generate 25-storey parametric tower" },
        { key: "struct", title: "Run AS/NZS structural analysis & auto-size" },
      ],
    },
    storage,
  );
  assert.equal(started.replayed, false);
  assert.equal(started.run.steps.length, 2);

  // Replaying with same idempotencyKey returns the exact same run without duplication
  const replayed = startRun(
    {
      expectedJobId: jobId,
      kind: "high-rise-design",
      title: "Duplicate attempt",
      idempotencyKey: "req-1",
      steps: [{ key: "tower", title: "Duplicate" }],
    },
    storage,
  );
  assert.equal(replayed.replayed, true);
  assert.equal(replayed.run.id, started.run.id);

  // ChatGPT claims step 1, Claude takes over step 1 cleanly with takeOver: true
  const claimed = claimStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "tower", actor: "ChatGPT" }, storage);
  assert.ok(claimed.writeKey.includes(":tower"));
  assert.throws(
    () => claimStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "tower", actor: "Claude" }, storage),
    /currently held by ChatGPT/,
  );
  const taken = claimStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "tower", actor: "Claude", takeOver: true }, storage);
  assert.equal(taken.step.claimedBy, "Claude");
  assert.equal(taken.writeKey, claimed.writeKey);

  // Complete step 1; cannot close run done while step 2 is pending
  completeStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "tower", resultRef: "rev:2" }, storage);
  assert.throws(
    () => closeRun({ expectedJobId: jobId, runId: started.run.id, outcome: "done" }, storage),
    /remain incomplete/,
  );

  // Complete step 2 & close cleanly
  claimStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "struct", actor: "Claude" }, storage);
  completeStep({ expectedJobId: jobId, runId: started.run.id, stepKey: "struct", resultRef: "rev:3" }, storage);
  const closed = closeRun({ expectedJobId: jobId, runId: started.run.id, outcome: "done" }, storage);
  assert.equal(closed.run.status, "done");
});
