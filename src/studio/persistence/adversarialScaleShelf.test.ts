import test from "node:test";
import assert from "node:assert/strict";
import { createUnverifiedCalibration } from "../calibration.ts";
import { createDefaultJob, type FencingJob } from "../domain.ts";
import { useStudio } from "../store.ts";
import { verifiedPlanRuntime } from "../testPlanRuntime.ts";
import { saveScaleRecovery, scaleRecoveryKey } from "../scaleRecovery.ts";
import { peekShelvedJobText, readJobSummary, shelfKey, shelveJobText, takeShelvedJobText } from "../projectRegistry.ts";

/**
 * Q-12: the last two stores the standing suite (adversarialStores.test.ts) did not cover. The scale recovery note is read back
 * before a scale is applied, so hostile bytes must stop the change and change nothing; the project shelf parks the exact bytes of a
 * project that is not open, so hostile bytes must come back byte for byte, never be adopted as a summary, and a failing write or
 * removal must leave what is stored as it was.
 */
const DXF_SHA = "d".repeat(64);
const PDF_SHA = "e".repeat(64);
const MM_PER_PT = 17.638888888888886;
const quota = () => Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" });

type Mem = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; dump(): Record<string, string> };
function memory(initial: Record<string, string> = {}, fail: { set?: boolean; remove?: boolean; get?: boolean } = {}): Mem {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => { if (fail.get) throw new Error("read failed"); return map.get(k) ?? null; },
    setItem: (k, v) => { if (fail.set) throw quota(); map.set(k, v); },
    removeItem: (k) => { if (fail.remove) throw new Error("remove failed"); map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

const HOSTILE: [string, string][] = [
  ["not JSON", "not json {"],
  ["truncated JSON", '{"projectId":"job-a","revision":1,"calibr'],
  ["an array", "[]"],
  ["null", "null"],
  ["a future schema", JSON.stringify({ schemaVersion: 99, projectId: "job-a" })],
  ["prototype pollution", '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}'],
  ["wrong field types", JSON.stringify({ projectId: 5, revision: "x", sha256: null, calibration: 7 })],
  ["an empty string", ""],
  ["an 8 MB string", "x".repeat(8 * 1024 * 1024)],
];

function cadJob(): FencingJob {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = {
    ...job.documents[0], id: "doc-cad", kind: "dxf", name: "house.dxf", pageCount: 1, sha256: DXF_SHA, source: "web",
    cadView: { renderer: "cad-view-v1" as const, pdfSha256: PDF_SHA, ratio: "1:50", mmPerPt: MM_PER_PT, unit: "mm", unitBasis: "block name WIN_1200MM", unitVerified: true },
  };
  job.activeDocumentId = "doc-cad";
  job.calibrations = [{ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const }];
  return job;
}
function resetStore(job: FencingJob) {
  useStudio.setState({
    job, sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1, calibrationCapture: null, calibrationError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none", ...verifiedPlanRuntime(job),
  });
}
function withStorage<T>(storage: Mem, run: () => T): T {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try { return run(); } finally { if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor); else Reflect.deleteProperty(globalThis, "localStorage"); }
}

test("Q-12 scale recovery: hostile note bytes stop the scale change, never throw and change nothing", () => {
  for (const [label, bytes] of HOSTILE) {
    const job = cadJob();
    resetStore(job);
    const before = JSON.stringify(useStudio.getState().job);
    const key = scaleRecoveryKey(job.id, job.revision, 0);
    const storage = memory({ [key]: bytes });
    withStorage(storage, () => assert.doesNotThrow(() => useStudio.getState().applyCadViewScale(job.revision, key), label));
    assert.ok(useStudio.getState().calibrationError, `${label}: the change was refused with a message`);
    // The person reads words, not the JSON parser's complaint about byte 0 of their own note.
    assert.ok(!/JSON|Unexpected|Expected|position|token/i.test(useStudio.getState().calibrationError ?? ""), `${label}: refused in plain words, not as a parser error: ${useStudio.getState().calibrationError}`);
    assert.equal(useStudio.getState().currentCalibration.locked, false, `${label}: nothing was locked`);
    assert.equal(JSON.stringify(useStudio.getState().job), before, `${label}: the project is unchanged`);
    assert.equal(storage.dump()[key], bytes, `${label}: the stored note is untouched`);
    assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: no prototype pollution`);
  }
});

test("Q-12 scale recovery: another project's note and a stale revision are refused; a failed write leaves earlier bytes", () => {
  const job = cadJob();
  resetStore(job);
  const before = JSON.stringify(useStudio.getState().job);
  const key = scaleRecoveryKey(job.id, job.revision, 0);
  const foreign = JSON.stringify({ projectId: "job-someone-else", revision: job.revision, sha256: DXF_SHA, calibration: job.calibrations[0] });
  withStorage(memory({ [key]: foreign }), () => useStudio.getState().applyCadViewScale(job.revision, key));
  assert.match(useStudio.getState().calibrationError ?? "", /must be saved/);
  const valid = JSON.stringify({ projectId: job.id, revision: job.revision, sha256: DXF_SHA, calibration: job.calibrations[0] });
  withStorage(memory({ [key]: valid }), () => useStudio.getState().applyCadViewScale(job.revision + 1, key));
  assert.match(useStudio.getState().calibrationError ?? "", /project changed/);
  assert.equal(JSON.stringify(useStudio.getState().job), before);
  const earlier = memory({ [key]: "earlier bytes" }, { set: true });
  assert.throws(() => saveScaleRecovery(earlier, 0, { projectId: job.id, revision: job.revision, sha256: DXF_SHA, calibration: job.calibrations[0] }), /quota/i);
  assert.equal(earlier.dump()[key], "earlier bytes", "a failing write leaves the earlier note as it was");
  const ok = memory();
  assert.equal(saveScaleRecovery(ok, 2, { projectId: job.id, revision: 7, sha256: DXF_SHA, calibration: null }), `xray:scale-recovery:${job.id}:7:2`);
});

test("Q-12 project shelf: hostile bytes come back byte for byte, are never adopted as a summary, and an empty record is refused", () => {
  for (const [label, bytes] of HOSTILE) {
    const storage = memory();
    if (bytes === "") {
      assert.throws(() => shelveJobText(storage, "job-a", bytes), /empty project record/i, label);
      assert.deepEqual(storage.dump(), {}, `${label}: nothing was written`);
    } else {
      shelveJobText(storage, "job-a", bytes);
      assert.equal(peekShelvedJobText(storage, "job-a"), bytes, `${label}: parked verbatim`);
    }
    let adopted: unknown = null;
    try { adopted = readJobSummary(bytes); } catch (error) { assert.ok(error instanceof Error, `${label}: refused with an Error`); }
    if (["not JSON", "truncated JSON", "null", "an empty string", "an 8 MB string"].includes(label)) assert.equal(adopted, null, `${label}: not adopted as a project`);
    assert.equal(({} as Record<string, unknown>).polluted, undefined, `${label}: no prototype pollution`);
  }
});

test("Q-12 project shelf: a failing write, read or removal leaves what is stored, and another project's slot is never touched", () => {
  const storage = memory({ [shelfKey("job-a")]: "A bytes", [shelfKey("job-b")]: "B bytes" });
  shelveJobText(storage, "job-a", "A newer bytes");
  assert.equal(storage.dump()[shelfKey("job-b")], "B bytes", "another project's slot is untouched");
  const full = memory({ [shelfKey("job-a")]: "A bytes", [shelfKey("job-b")]: "B bytes" }, { set: true });
  assert.throws(() => shelveJobText(full, "job-a", "replacement"), /quota/i);
  assert.deepEqual(full.dump(), { [shelfKey("job-a")]: "A bytes", [shelfKey("job-b")]: "B bytes" }, "a failing write leaves every slot as it was");
  const unreadable = memory({ [shelfKey("job-a")]: "A bytes" }, { get: true });
  assert.equal(peekShelvedJobText(unreadable, "job-a"), null, "peek never throws when storage cannot be read");
  assert.throws(() => takeShelvedJobText(unreadable, "job-a"), /read failed/, "take propagates a read failure");
  assert.equal(unreadable.dump()[shelfKey("job-a")], "A bytes", "and removes nothing");
  const stuck = memory({ [shelfKey("job-a")]: "A bytes" }, { remove: true });
  assert.throws(() => takeShelvedJobText(stuck, "job-a"), /remove failed/);
  assert.equal(stuck.dump()[shelfKey("job-a")], "A bytes", "a failed removal keeps the parked bytes");
  const good = memory({ [shelfKey("job-a")]: "A bytes", [shelfKey("job-b")]: "B bytes" });
  assert.equal(takeShelvedJobText(good, "job-a"), "A bytes");
  assert.deepEqual(good.dump(), { [shelfKey("job-b")]: "B bytes" }, "take clears only its own slot");
  assert.throws(() => shelfKey(""), /project id/);
});
