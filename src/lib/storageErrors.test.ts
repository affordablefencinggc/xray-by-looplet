import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultJob } from "../studio/domain.ts";
import { loadFencingJob, saveFencingJob } from "../studio/persistence.ts";
import { STORAGE_FULL_SENTENCE, isQuotaError } from "./storageErrors.ts";

// Z-10: a failed save or upgrade says why in words, and the last confirmed record is untouched.
test("quota errors are recognised by name or message, and nothing else is", () => {
  assert.equal(isQuotaError(Object.assign(new Error("x"), { name: "QuotaExceededError" })), true);
  assert.equal(isQuotaError(new Error("Setting the value of 'k' exceeded the quota.")), true);
  assert.equal(isQuotaError(new Error("Access is denied")), false);
  assert.equal(isQuotaError("quota"), false);
});

test("a project save that hits the browser's quota says storage is full first, keeps the technical detail, and leaves the stored record alone", () => {
  const map = new Map<string, string>();
  let failing = false;
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => { if (failing) throw Object.assign(new Error("The quota has been exceeded."), { name: "QuotaExceededError" }); map.set(k, v); },
  };
  const job = createDefaultJob("2026-10-22T00:00:00.000Z");
  assert.equal(saveFencingJob(job, storage as unknown as Storage).ok, true);
  const loaded = loadFencingJob(storage as unknown as Storage);
  const before = JSON.stringify([...map.entries()]);
  failing = true;
  const result = saveFencingJob({ ...job, name: "A longer name that needs more room" }, storage as unknown as Storage, { expectedRaw: loaded.raw });
  assert.equal(result.ok, false);
  const error = (result as { error?: string | null }).error ?? "";
  assert.ok(error.includes(STORAGE_FULL_SENTENCE), "the plain sentence is in the message: " + error);
  assert.ok(error.includes("The quota has been exceeded."), "and the technical detail follows it");
  assert.equal(JSON.stringify([...map.entries()]), before, "the stored record is unchanged");
});

test("a record from a newer version is refused in words, with the technical detail after, and its bytes are kept", () => {
  const raw = JSON.stringify({ schemaVersion: 99, name: "From the future" });
  const storage = { getItem: (k: string) => (k === "xray:fencing-job:v2" ? raw : null), setItem: () => { throw new Error("must not write"); }, removeItem: () => { throw new Error("must not remove"); } };
  const loaded = loadFencingJob(storage as unknown as Storage);
  assert.equal(loaded.job, null);
  assert.match(loaded.error ?? "", /^This project was saved by a newer version of X-Ray. Unsupported project schema version 99; expected 2./);
  assert.equal(loaded.raw, raw, "the stored text is kept for download");
});
