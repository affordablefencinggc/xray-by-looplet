import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bounded, start } from "./clients.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const directory = await mkdtemp(path.join(await realpath(tmpdir()), "xray-p09-verification-"));
const owned = new Set(), receipts = [];
let db, a, b;
async function worker(file, args, broker) {
  const child = await start(file, args, broker);
  owned.add(child);
  return child;
}
async function stop(child, crash = false) {
  const result = await child.stop(crash);
  if (!crash) assert.deepEqual(result, { code: 0, signal: null });
  owned.delete(child);
}
async function openPool(migrate) {
  db = await worker("sql-broker.mjs", [directory]);
  if (migrate) await bounded(db.call("migrate").done);
  a = await worker("request-worker.mjs", ["integrated"], db);
  b = await worker("request-worker.mjs", ["integrated"], db);
}
async function closePool() {
  await Promise.all([stop(a), stop(b)]);
  await stop(db);
}
async function snapshot() {
  const accounts = await bounded(db.call("query", { text: "select accounted_credits::text as credits from pricing_research_budget_account" }).done);
  const receipts = await bounded(db.call("query", { text: "select request_key, reserved_credits::text as nominal, actual_credits::text as actual from pricing_research_budget_requests order by request_key" }).done);
  assert.ok(accounts.length <= 1);
  return { credits: accounts.length ? Number(accounts[0].credits) : 0,
    entries: receipts.map(row => ({ key: row.request_key, nominal: Number(row.nominal), actual: row.actual === null ? null : Number(row.actual) })) };
}
async function checkLedger(nominalTotal, actuals) {
  const result = await snapshot();
  assert.equal(result.credits, nominalTotal);
  assert.ok(result.entries.every(row => row.nominal === 2 && /^[a-f0-9]{64}$/.test(row.key)));
  const ordered = values => values.toSorted((x, y) => (x ?? -1) - (y ?? -1));
  assert.deepEqual(ordered(result.entries.map(row => row.actual)), ordered(actuals));
  return result;
}
function check(response, status, code, dispatches, actual) {
  assert.deepEqual([response.status, response.code, response.dispatches], [status, code, dispatches]);
  if (status === 200) assert.deepEqual([response.actual, response.nominal], [actual, 2]);
  return response;
}
const post = (client, id, extra = {}) => bounded(client.call("post", { id, ...extra }).done);
const settle = (client, key, actual) => bounded(client.call("settle", { key, actual }).done);
const step = (name, result) => receipts.push({ name, ...result });
const reqA = "fixture-missing-use", reqB = "fixture-explicit-zero";
const reqC = "fixture-provider-failure", reqCrash = "fixture-worker-crash", reqD = "fixture-above-hold";
try {
  await openPool(true);
  const registeredRoute = await bounded(a.call("default-route", { id: "fixture-no-shared-db" }).done);
  assert.deepEqual(registeredRoute, { get: 200, configured: true, available: false, post: 503, code: "disabled", dispatches: 0, networkAttempts: 0 });
  const invalid = check(await post(a, "fixture-invalid", { change: { limit: 6 } }), 400, "invalid-request", 0);
  const unavailable = check(await post(b, "fixture-unavailable", { storeUnavailable: true }), 503, "disabled", 0);
  step("refusals before dispatch", { registeredRouteWithoutSharedDatabase: registeredRoute, invalid, unavailable, ledger: await checkLedger(0, []) });

  const first = a.call("post", { id: reqA, hold: true });
  await first.waitForDispatch();
  const duplicate = check(await post(b, reqA), 409, "busy", 0);
  const exhausted = check(await post(b, reqB), 429, "rate-limited", 0);
  const during = await checkLedger(2, [null]);
  first.release();
  const missing = check(await bounded(first.done), 200, "ok", 1, null);
  assert.deepEqual(await snapshot(), during);
  step("held request across independent workers", { duplicate, exhausted, missing, ledger: during });

  const oldPids = [db.pid, a.pid, b.pid];
  await closePool();
  await openPool(false);
  assert.ok([db.pid, a.pid, b.pid].every(pid => !oldPids.includes(pid)));
  assert.deepEqual(await snapshot(), during);
  const retry = check(await post(a, reqA, { change: { query: "Changed fixture query" } }), 409, "busy", 0);
  const recapped = check(await post(b, reqB), 429, "rate-limited", 0);
  step("reopened data directory and replaced every process", { distinctProcessIds: true, retry, recapped, sameLedger: true });
  await settle(b, during.entries[0].key, 0);
  await settle(a, during.entries[0].key, 0);
  await checkLedger(0, [0]);
  const refusedAfterZero = check(await post(a, reqA), 409, "busy", 0);
  const knownZero = check(await post(b, reqB, { usage: 0 }), 200, "ok", 1, 0);
  step("late zero and a new explicitly zero reply", { refusedAfterZero, knownZero, ledger: await checkLedger(0, [0, 0]) });

  const failed = check(await post(a, reqC, { providerStatus: 503 }), 502, "upstream-error", 1);
  const failureLedger = await checkLedger(2, [0, 0, null]);
  const duplicateFailure = check(await post(b, reqC), 409, "busy", 0);
  await settle(b, failureLedger.entries.find(row => row.actual === null).key, 0);
  step("failed provider attempt retains its hold", { failed, duplicateFailure, ledger: failureLedger, afterLateZero: (await checkLedger(0, [0, 0, 0])).credits });

  const interrupted = a.call("post", { id: reqCrash, hold: true });
  const outcome = interrupted.done.then(() => "unexpected completion", () => "interrupted");
  await interrupted.waitForDispatch();
  const crashLedger = await checkLedger(2, [0, 0, 0, null]);
  const interruptedPid = a.pid;
  await stop(a, true);
  assert.equal(await outcome, "interrupted");
  a = await worker("request-worker.mjs", ["integrated"], db);
  assert.notEqual(a.pid, interruptedPid);
  const crashRetry = check(await post(a, reqCrash), 409, "busy", 0);
  const other = check(await post(b, reqD), 429, "rate-limited", 0);
  assert.deepEqual(await snapshot(), crashLedger);
  await settle(a, crashLedger.entries.find(row => row.actual === null).key, 0);
  step("worker terminated after dispatch and before a reply", { crashRetry, competingRequest: other, protectedCredits: 2, lateSettledCredits: 0 });

  const above = check(await post(b, reqD, { usage: 3.5 }), 200, "ok", 1, 3.5);
  const excess = await checkLedger(3.5, [0, 0, 0, 0, 3.5]);
  const excessKey = excess.entries.find(row => row.actual === 3.5).key;
  await settle(a, excessKey, 3.5);
  await assert.rejects(settle(a, excessKey, 0));
  const capAfter = check(await post(a, "fixture-after-overshoot"), 429, "rate-limited", 0);
  assert.deepEqual(await snapshot(), excess);
  step("provider reports above the original reservation", { above, capAfter, conflictingSettlementRejected: true, ledger: excess });

  await closePool();
  db = await worker("sql-broker.mjs", [directory]);
  assert.deepEqual(await snapshot(), excess);
  await stop(db);
  assert.equal(owned.size, 0);
  const sourceFiles = ["src/routes/api.pricing-research.ts", "src/lib/pricingResearchHttp.server.ts", "src/lib/pricingResearchBudget.server.ts",
    "src/lib/pricingResearchBudgetStore.server.ts", "src/lib/pricingResearch.server.ts", "src/studio/pricing/pricingResearch.ts",
    "src/lib/secretBoundary.ts", "migrations/0001_pricing_research_budget.sql"];
  const files = Object.fromEntries(sourceFiles.map(file => [file, execFileSync("git", ["hash-object", "--path=" + file, file], { cwd: root, encoding: "utf8" }).trim()]));
  console.log(JSON.stringify({ files, configuredCredits: 2, receipts, finalDiskReopenSameLedger: true, allProcessesExited: true }, null, 2));
} finally {
  await Promise.allSettled([...owned].map(child => child.stop(true)));
  const resolvedParent = await realpath(tmpdir());
  assert.equal(path.dirname(directory), resolvedParent);
  assert.ok(path.basename(directory).startsWith("xray-p09-verification-"));
  await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}
