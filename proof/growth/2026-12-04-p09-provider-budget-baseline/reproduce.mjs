import assert from "node:assert/strict";
import { fork, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = new URL("../../../", import.meta.url);
const product = "4399189a6838e363375cdb4e791fd1b5277ec250";
const service = "src/lib/pricingResearch.server.ts";
const files = {
  [service]: "eda54419e28e8b5f15c345ba503205d046e4da77",
  "src/studio/pricing/pricingResearch.ts": "5bcf9c6ea98a0cf9e86ed01e37493b54da41da07",
  "src/routes/api.pricing-research.ts": "27e5c865bce5c9d84b177c60534f9b2c4a36f580",
  "src/lib/secretBoundary.ts": "3276f9f27d63dea58a5d3e552709d9ebfac6874f",
};
const request = { projectId: "fixture-p09-duplicate", requestId: "same-fixture-request",
  query: "Fixture catalogue timber", country: "AU", limit: 5 };
const env = { FIRECRAWL_API_KEY: "synthetic-injected-transport-only-123456789", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true" };

if (process.argv[2] === "--worker") {
  globalThis.fetch = () => { throw Error("A real fetch is outside this fixture"); };
  const { searchSupplierProducts, failureHttpStatus, PricingResearchError } =
    await import(new URL(service, root).href);
  let calls = 0, release;
  process.on("message", async message => {
    if (message.command === "stop") { process.disconnect(); return; }
    if (message.command === "release") { release(); return; }
    try {
      const result = await searchSupplierProducts(JSON.stringify({ ...request, ...message.change }), {
        env,
        fetcher: async () => {
          calls++;
          if (message.hold) {
            await new Promise(resolve => {
              release = resolve;
              process.send({ event: "dispatched", case: message.case, processCalls: calls });
            });
          }
          return Response.json({ success: true, id: message.case, data: { web: [] },
            ...(message.usage === undefined ? {} : { creditsUsed: message.usage }) });
        },
      });
      process.send({ event: "finished", case: message.case, processCalls: calls, requestId: result.requestId,
        query: result.query, providerJobId: result.providerJobId, creditsUsed: result.creditsUsed, nominalCreditEstimate: result.nominalCreditEstimate });
    } catch (error) {
      if (!(error instanceof PricingResearchError)) throw error;
      process.send({ event: "failed", case: message.case, processCalls: calls, requestId: error.failure.requestId,
        failure: error.failure.code, status: failureHttpStatus(error.failure.code), retryable: error.failure.retryable });
    }
  });
  process.send({ event: "ready" });
} else {
  const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root), encoding: "utf8" }).trim();
  for (const [name, expected] of Object.entries(files)) {
    assert.equal(git("rev-parse", product + ":" + name), expected);
    assert.equal(git("hash-object", "--path=" + name, name), expected, "Use the pinned stock input for " + name);
  }
  createRequire(new URL(service, root)).resolve("zod");
  const children = new Set();
  const limits = () => ({ signal: AbortSignal.timeout(6000) });
  async function client() {
    const child = fork(fileURLToPath(import.meta.url), ["--worker"], { execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"],
      env: Object.fromEntries(["SystemRoot", "WINDIR", "PATH"].filter(name => process.env[name]).map(name => [name, process.env[name]])) });
    children.add(child);
    const [ready] = await once(child, "message", limits());
    assert.equal(ready.event, "ready");
    return child;
  }
  async function command(child, message) {
    const reply = once(child, "message", limits());
    child.send(message);
    const [result] = await reply;
    return result;
  }
  function search(child, name, options = {}) { return command(child, { command: "search", case: name, ...options }); }
  function finish(child) { return command(child, { command: "release" }); }
  async function stop(child) {
    const done = once(child, "exit", limits());
    child.send({ command: "stop" });
    const [code, signal] = await done;
    children.delete(child);
    assert.equal(code, 0);
    assert.equal(signal, null);
  }
  function complete(reply, usage, count) {
    assert.equal(reply.event, "finished");
    assert.equal(reply.requestId, request.requestId);
    assert.equal(reply.providerJobId, reply.case);
    assert.equal(reply.creditsUsed, usage);
    assert.equal(reply.nominalCreditEstimate, 2);
    assert.equal(reply.processCalls, count);
  }
  try {
    const first = await client();
    const limitSix = await search(first, "exceeds-result-limit", { change: { limit: 6 } });
    assert.deepEqual([limitSix.event, limitSix.failure, limitSix.status, limitSix.processCalls], ["failed", "invalid-request", 400, 0]);
    const held = await search(first, "same-worker-first", { hold: true });
    assert.equal(held.event, "dispatched");
    const duplicate = await search(first, "same-worker-overlap");
    const unrelated = await search(first, "same-worker-other-id", { change: { requestId: "different-fixture-request" } });
    for (const failed of [duplicate, unrelated]) {
      assert.deepEqual([failed.event, failed.failure, failed.status, failed.retryable, failed.processCalls], ["failed", "busy", 409, true, 1]);
    }
    const initial = await finish(first);
    const replay = await search(first, "same-worker-replay", { usage: 1 });
    const changed = await search(first, "same-id-different-query", { usage: 0, change: { query: "Fixture catalogue fasteners" } });
    complete(initial, null, 1);
    complete(replay, 1, 2);
    complete(changed, 0, 3);
    assert.notEqual(changed.query, replay.query);

    const second = await client();
    const [overlapA, overlapB] = await Promise.all([search(first, "other-process-a", { hold: true }), search(second, "other-process-b", { hold: true })]);
    assert.deepEqual([overlapA.event, overlapB.event, overlapA.processCalls, overlapB.processCalls], ["dispatched", "dispatched", 4, 1]);
    const [unknownA, unknownB] = await Promise.all([finish(first), finish(second)]);
    complete(unknownA, null, 4);
    complete(unknownB, null, 1);
    const oldPid = first.pid;
    await stop(first);
    const replacement = await client();
    assert.notEqual(replacement.pid, oldPid);
    const afterRestart = await search(replacement, "after-process-restart", { usage: 1 });
    complete(afterRestart, 1, 1);
    await Promise.all([stop(second), stop(replacement)]);
    console.log(JSON.stringify({ product, files, mode: "normal service entry, synthetic fetch injection, independent Node processes",
      request, resultAllowance: { acceptedLimit: request.limit, rejectedLimit: 6, refusal: limitSix },
      sameProcess: { first: initial, overlappingDuplicate: duplicate, overlappingDifferentId: unrelated, exactReplay: replay, changedQuery: changed },
      simultaneousProcesses: { bothDispatchedBeforeEitherReply: true, a: unknownA, b: unknownB },
      restartedAfterMissingUsage: { freshProcess: true, result: afterRestart },
      simulatedProviderAttempts: unknownA.processCalls + unknownB.processCalls + afterRestart.processCalls,
      realProviderCalls: 0, allWorkersExited: children.size === 0 }, null, 2));
  } finally {
    await Promise.all([...children].map(async child => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, "exit", limits());
      child.kill();
      await exited;
    }));
  }
}
