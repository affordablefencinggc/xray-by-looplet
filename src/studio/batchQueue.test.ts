import test from "node:test";
import assert from "node:assert/strict";
import {
  cancelBatchJob,
  createEmptyBatchQueue,
  enqueueBatchJob,
  loadBatchQueue,
  pauseBatchQueue,
  resumeBatchQueue,
  runNextBatchJob,
  saveBatchQueue,
} from "./batchQueue.ts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
  };
}

test("X-05: jobs are individually diagnosed, cancellable, pausable and resumable across storage reload", () => {
  const storage = memoryStorage();
  let q = createEmptyBatchQueue();
  q = enqueueBatchJob(q, { id: "job-1", label: "Engineering benchmarks", kind: "benchmark" }, "2026-12-06T00:00:00Z");
  q = enqueueBatchJob(q, { id: "job-2", label: "Clash check", kind: "clash-check" }, "2026-12-06T00:00:01Z");
  q = enqueueBatchJob(q, { id: "job-3", label: "Export verify (failing case)", kind: "export-verify" }, "2026-12-06T00:00:02Z");

  // Cancel job-2 before running
  q = cancelBatchJob(q, "job-2", "2026-12-06T00:00:03Z");
  assert.equal(q.jobs[1].status, "cancelled");

  // Pause queue -> runNextBatchJob does nothing while paused
  q = pauseBatchQueue(q, "2026-12-06T00:00:04Z");
  q = runNextBatchJob(q, () => ({ ok: true, diagnosis: "should not run" }));
  assert.equal(q.jobs[0].status, "queued");

  // Persist paused queue and reload from storage -> resume and run jobs individually
  assert.equal(saveBatchQueue(q, storage), true);
  q = loadBatchQueue(storage);
  assert.equal(q.paused, true);
  assert.equal(q.jobs.length, 3);

  q = resumeBatchQueue(q, "2026-12-06T00:00:05Z");
  q = runNextBatchJob(q, (job) => ({ ok: true, diagnosis: `${job.id}: 5/5 benchmarks passed` }));
  assert.equal(q.jobs[0].status, "completed");
  assert.match(q.jobs[0].diagnosis, /5\/5 benchmarks passed/);

  // Next job skips cancelled job-2 and runs job-3 with isolated failure diagnosis
  q = runNextBatchJob(q, () => { throw new Error("Missing export manifest for job-3"); });
  assert.equal(q.jobs[1].status, "cancelled");
  assert.equal(q.jobs[2].status, "failed");
  assert.match(q.jobs[2].diagnosis, /Missing export manifest for job-3/);
  // Completed job-1 remains intact despite job-3 failure
  assert.equal(q.jobs[0].status, "completed");
});

test("Finding #5: loading a queue with duplicate queued batches collapses identical queued entries while keeping history", () => {
  const storage = memoryStorage();
  let q = createEmptyBatchQueue();
  for (let i = 1; i <= 3; i++) {
    q = enqueueBatchJob(q, { id: `bm-${i}`, label: "Engineering benchmarks", kind: "benchmark" });
    q = enqueueBatchJob(q, { id: `cc-${i}`, label: "Clash check", kind: "clash-check" });
    q = enqueueBatchJob(q, { id: `ev-${i}`, label: "Export verification", kind: "export-verify" });
  }
  assert.equal(q.jobs.length, 9);
  saveBatchQueue(q, storage);
  const reloaded = loadBatchQueue(storage);
  assert.equal(reloaded.jobs.length, 3, "Duplicate queued jobs must collapse to 1 per (kind, label)");
  assert.deepEqual(
    reloaded.jobs.map((j) => j.kind),
    ["benchmark", "clash-check", "export-verify"],
  );
});
