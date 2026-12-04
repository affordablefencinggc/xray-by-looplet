// From the built checkout: node path/to/smoke.mjs <new-receipt.json> [build.resources.json]
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync, closeSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const [outputArg, buildArg] = process.argv.slice(2);
if (!outputArg || process.argv.length > 4 || outputArg === "--help") {
  console.log("Usage: node smoke.mjs <new-receipt.json> [build.resources.json] (run from the built checkout)");
  process.exit(outputArg === "--help" ? 0 : 2);
}
const host = "127.0.0.1", port = 8154;
const url = `http://${host}:${port}`, endpoint = "/api/pricing-research";
const root = process.cwd(), output = resolve(outputArg), preview = "scripts/preview-built.mjs";
const target = ".vercel/output/functions/__server.func", staticFile = ".vercel/output/static/favicon.svg";
const sha = value => createHash("sha256").update(value).digest("hex");
const receipt = { startedUtc: new Date().toISOString(), origin: url, checkout: root, checks: [] };
mkdirSync(dirname(output), { recursive: true });
const fd = openSync(output, "wx");

async function freePort() {
  const probe = createServer();
  await new Promise((ok, fail) => {
    probe.once("error", fail);
    probe.listen({ host, port, exclusive: true }, () => probe.close(error => error ? fail(error) : ok()));
  });
}

function bounded(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error(label)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function http(method, pathname, body) {
  return new Promise((ok, fail) => {
    const headers = body ? { "content-type": "application/json", origin: url } : {};
    const req = request({ host, port, path: pathname, method, headers, agent: false, signal: AbortSignal.timeout(8000) }, res => {
      const chunks = [];
      let size = 0;
      res.on("error", fail);
      res.on("data", chunk => {
        size += chunk.length;
        if (size > 65536) req.destroy(Error("Unexpectedly large loopback response"));
        else chunks.push(chunk);
      });
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("error", fail);
    req.end(body);
  });
}

function json(reply, expectedStatus) {
  assert.equal(reply.status, expectedStatus);
  assert.equal(reply.headers["cache-control"], "no-store");
  assert.match(reply.headers["content-type"] ?? "", /^application\/json\b/i);
  return JSON.parse(reply.body.toString("utf8"));
}

let child, closed;
try {
  receipt.checkoutCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const index = join(target, "index.mjs"), nitroPath = ".vercel/output/nitro.json";
  for (const required of [index, nitroPath, staticFile, preview]) assert.ok(existsSync(required), `Built checkout is missing ${required}`);
  for (const file of [".env", ".env.local", ".env.production", ".env.production.local", "env.local"]) {
    assert.ok(!existsSync(file), `Credential-isolated smoke needs a checkout without ${file}`);
  }
  const nitro = JSON.parse(readFileSync(nitroPath, "utf8"));
  const serverFiles = readdirSync(join(target, "_ssr")).filter(name => /pricingResearch/i.test(name)).sort();
  receipt.artifact = { builtUtc: nitro.date, buildSourceCommit: null, fileSha256: Object.fromEntries(
    [preview, index, nitroPath, ...serverFiles.map(name => join(target, "_ssr", name))].map(file => [file.replaceAll("\\", "/"), sha(readFileSync(file))]),
  ) };
  if (buildArg) {
    const raw = readFileSync(resolve(buildArg)), gate = JSON.parse(raw.toString("utf8").replace(/^\uFEFF/, ""));
    assert.match(gate.gate, /build/i);
    assert.equal(gate.exitCode, 0);
    assert.equal(resolve(gate.cwd).toLowerCase(), resolve(root).toLowerCase());
    assert.match(gate.sourceCommit, /^[a-f0-9]{40}$/);
    const stamp = Date.parse(nitro.date);
    assert.ok(Date.parse(gate.startUtc) <= stamp && stamp <= Date.parse(gate.lastActivityUtc), "Built output timestamp falls outside the supplied build receipt");
    receipt.artifact.buildSourceCommit = gate.sourceCommit;
    receipt.artifact.buildResourceSha256 = sha(raw);
  }

  const temp = tmpdir();
  const env = { NODE_ENV: "production", PREVIEW_HOST: host, PREVIEW_PORT: String(port), TEMP: temp, TMP: temp, TMPDIR: temp };
  if (process.platform === "win32") {
    for (const name of ["SystemRoot", "WINDIR"]) if (process.env[name]) env[name] = process.env[name];
  }
  receipt.childEnvironmentNames = Object.keys(env).sort();
  await freePort();
  child = spawn(process.execPath, [preview], { cwd: root, env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  receipt.process = { pid: child.pid, executable: process.execPath, argument: preview, createdUtc: new Date().toISOString() };
  closed = new Promise((done, fail) => { child.once("error", fail); child.once("close", (code, signal) => done({ code, signal })); });
  child.stderr.resume();
  const ready = new Promise(done => {
    let tail = "";
    child.stdout.setEncoding("utf8").on("data", data => {
      const available = tail + data;
      if (available.includes(`[preview] built Vercel output on ${url}`)) done();
      tail = available.slice(-1024);
    });
  });
  await bounded(Promise.race([ready, closed.then(() => { throw Error("Owned preview exited before announcing readiness"); })]), 30000, "Owned preview did not announce readiness");

  const statusReply = await http("GET", endpoint), status = json(statusReply, 200);
  assert.deepEqual(Object.keys(status).sort(), ["available", "configured", "message", "provider"]);
  assert.equal(status.provider, "Firecrawl");
  assert.equal(status.configured, false);
  assert.equal(status.available, false);
  assert.match(status.message, /provider not configured/i);
  receipt.checks.push({ method: "GET", path: endpoint, status: 200, cacheControl: "no-store", publicStatus: status });

  const invalid = { requestId: "p09-preview-invalid", projectId: "synthetic-preview", query: "fixture bracket", country: "AU", limit: 0 };
  const refusedReply = await http("POST", endpoint, JSON.stringify(invalid)), refused = json(refusedReply, 400);
  assert.deepEqual(Object.keys(refused), ["failure"]);
  const failure = refused.failure;
  assert.deepEqual(Object.keys(failure).sort(), ["code", "finishedAt", "message", "requestId", "retryable", "schema", "startedAt"]);
  assert.equal(failure.schema, "xray.pricing-research/v1");
  assert.equal(failure.requestId, invalid.requestId);
  assert.equal(failure.code, "invalid-request");
  assert.equal(failure.retryable, false);
  assert.match(failure.message, /limit/i);
  assert.ok(Date.parse(failure.startedAt) <= Date.parse(failure.finishedAt));
  receipt.checks.push({ method: "POST", path: endpoint, invalidInput: invalid, status: 400, cacheControl: "no-store", failure });

  const asset = await http("GET", "/favicon.svg");
  assert.equal(asset.status, 200);
  assert.equal(asset.headers["content-type"], "image/svg+xml");
  assert.equal(sha(asset.body), sha(readFileSync(staticFile)));
  receipt.checks.push({ method: "GET", path: "/favicon.svg", status: 200, bytes: asset.body.length, sha256: sha(asset.body) });
} catch (error) {
  receipt.failure = error instanceof Error ? error.message : "Preview check failed";
} finally {
  if (child && closed) {
    try {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      let result;
      try { result = await bounded(closed, 4000, "Owned preview did not exit"); }
      catch { child.kill("SIGKILL"); result = await bounded(closed, 4000, "Owned preview did not stop"); }
      await freePort();
      Object.assign(receipt.process, { ...result, closed: true, portReleased: true, endedUtc: new Date().toISOString() });
    } catch (error) { receipt.cleanupFailure = error.message; }
  }
  receipt.finishedUtc = new Date().toISOString();
  receipt.passed = !receipt.failure && !receipt.cleanupFailure && receipt.checks.length === 3 && receipt.process?.portReleased === true;
  writeFileSync(fd, JSON.stringify(receipt, null, 2) + "\n");
  closeSync(fd);
}
console.log(JSON.stringify({ passed: receipt.passed, receipt: output, failure: receipt.failure, cleanupFailure: receipt.cleanupFailure }));
process.exitCode = receipt.passed ? 0 : 1;
