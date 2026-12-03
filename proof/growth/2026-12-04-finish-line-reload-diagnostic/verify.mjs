import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const base = new URL("./", import.meta.url);
const json = async (file) => JSON.parse(await readFile(new URL(file, base), "utf8"));
const applicationTip = "2025f4beb2c31ba4068c1ba89d31d4cb9f7cca3e";
const prefix = "proof/growth/2026-12-04-finish-line-reload-diagnostic/";
const dimensions = { "desktop.png": [1280, 800], "phone.png": [390, 844], "tablet.png": [834, 1112],
  "desktop-with-phone.png": [1280, 800], "desktop-with-tablet.png": [1280, 800],
  "normal-desktop-with-phone.png": [1280, 800], "normal-desktop-with-tablet.png": [1280, 800] };

const first = await json("run-1/resources.json");
assert.notEqual(first.exitCode, 0);
assert.equal(first.finalActiveJobProcesses, 0);
assert.match(await readFile(new URL("run-1/console.log", base), "utf8"), /Failed to resolve import "@pdf-lib\/fontkit"/);

for (const run of ["run-2", "run-3", "run-4"]) {
  const observations = await json(run + "/observations.json");
  const resources = await json(run + "/resources.json");
  const changed = execFileSync("git", ["diff", "--name-only", applicationTip, observations.sourceCommit], { encoding: "utf8" }).trim().split(/\r?\n/);
  assert.ok(changed.every((file) => file.startsWith(prefix)), "diagnostic source differs outside its own proof folder");
  assert.equal(resources.jobFlags, 5);
  assert.equal(resources.jobCpuRate, 2000);
  assert.equal(resources.childVerifiedBeforeResume, true);
  assert.equal(resources.exitCode, 1, "the uncleared browser errors must have failed the overall check");
  assert.equal(resources.finalActiveJobProcesses, 0);
  assert.equal(observations.cleanup.viteClosed, true);
  assert.equal(observations.cleanup.browserExitCode, 0);
  assert.deepEqual(observations.cleanup.contexts.disposed, ["desktop", "phone", "tablet"]);
  assert.deepEqual(observations.errors, []);
  assert.deepEqual(observations.measurements.map((row) => [row.name, row.label]),
    [["desktop", "cold"], ["desktop", "reload-1"], ["desktop", "reload-2"], ["phone", "cold"], ["tablet", "cold"]]);
  const origins = new Set();
  for (const row of observations.measurements) {
    assert.equal(row.hydration, "ready");
    assert.equal(row.readyState, "complete");
    assert.equal(row.navigation, row.label === "cold" ? "navigate" : "reload");
    assert.equal(row.scriptsFailed, 0);
    assert.ok(row.scriptsRequested > 0 && row.wallMs < row.budgetMs);
    if (row.name === "desktop") origins.add(row.timeOrigin);
  }
  assert.equal(origins.size, 3);
  const defaultFrames = observations.frames.filter((frame) => (frame.mode ?? "default") === "default");
  assert.deepEqual(defaultFrames.map(({ device }) => device), ["phone", "tablet"]);
  for (const frame of observations.frames) {
    assert.deepEqual([frame.observed.width, frame.observed.height], [frame.expectedWidth, frame.expectedHeight]);
  }
  for (const frame of defaultFrames) {
    assert.equal(frame.observed.bodyTextLength, 0);
    assert.equal(frame.observed.hydration, null);
  }
  assert.ok(observations.browserErrors.some((item) => item.kind === "uncaught-exception" && item.message.includes("$_TSR")));
  if (run !== "run-2") {
    const standalone = observations.browserEvents.filter((e) => /^(desktop|tablet|phone)\//.test(e.phase));
    assert.ok(standalone.length > 0);
    assert.ok(standalone.every((e) => e.kind === "load-failure" && e.type === "Stylesheet" &&
      e.location === "https://fonts.googleapis.com/css2" && e.blockedReason === "inspector"));
  }
  if (run === "run-4") {
    const normalFrames = observations.frames.filter((frame) => frame.mode === "normal-self");
    assert.deepEqual(normalFrames.map(({ device }) => device), ["phone", "tablet"]);
    assert.ok(defaultFrames.every((f) => !f.observed.sameSelf));
    assert.ok(normalFrames.every((f) => f.observed.sameSelf && f.observed.workspaceNotice && f.observed.bodyTextLength > 0));
    const nested = observations.documents.filter((d) => d.phase.includes("with-phone"));
    assert.equal(nested.length, 2);
    assert.ok(nested.every((d) => d.status === 200 && !d.fromServiceWorker && d.tanstackBootstrap && /^[a-f0-9]{64}$/.test(d.sha256)));
    const exceptions = observations.browserEvents.filter((e) => e.kind === "exception");
    assert.equal(exceptions.length, 2);
    assert.ok(exceptions.every((e) => e.phase === "desktop-with-phone" && e.message.includes("$_TSR")));
  }
  assert.equal(observations.captures.length, run === "run-4" ? 7 : 5);
  for (const capture of observations.captures) {
    const bytes = await readFile(new URL(run + "/" + capture.file, base));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), capture.sha256);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions[capture.file]);
  }
  console.log(run + " validated: 5 ready standalone documents, 2 blank default frames, " + observations.captures.length +
    " screenshot hashes checked, diagnostic exit 1, 0 remaining job processes.");
}
console.log("Recorded hydration, partial multi-view result and cleanup evidence are internally consistent.");
