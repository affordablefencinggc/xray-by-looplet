import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyProject } from "./model.ts";
import {
  buildOfficeBatchProject,
  hasTauriServiceBridge,
  parseServiceBatchResult,
  parseServiceRoutingResult,
  requestServiceBatch,
  requestServiceRouting,
  serviceRoutingBody,
  TAURI_SERVICE_FALLBACK_MESSAGE,
  unwrapTauriServiceEnvelope,
} from "./serviceRouting.ts";

const example = JSON.parse(readFileSync(new URL("../../../engine/fixtures/cad/service-room.json", import.meta.url), "utf8"));
const officeReview = JSON.parse(readFileSync(new URL("../../../engine/fixtures/cad/office-review.json", import.meta.url), "utf8"));

test("route waypoints are optional, ordered, distinct integer XYZ pins limited to eight", () => {
  const service = example.services[0];
  const pins = Array.from({ length: 8 }, (_, i) => [600 + 100 * i, 2800, 8240]);
  const request = (via: unknown[]) => serviceRoutingBody({ ...example, services: [{ ...service, via }] }).request;
  assert.deepEqual(request(pins).services[0].via, pins);
  for (const via of [[service.start], [service.end], [pins[0], pins[1], pins[0]], [...pins, [1500, 2800, 8240]], [[1.1, 1, 1]], [[1, 1]]])
    assert.throws(() => request(via));
});

test("the example never includes a design and a project calculation binds its actual ID and revision", () => {
  const p = emptyProject("job-routing");
  const original = structuredClone(p);
  assert.deepEqual(serviceRoutingBody(example), { request: example });
  const body = serviceRoutingBody(example, p);
  assert.deepEqual(body, { request: { ...example, design: { id: p.id, revision: p.revision } }, design: p });
  assert.deepEqual(p, original);
  assert.throws(() => serviceRoutingBody({ ...example, design: { id: "spoof", revision: 1 } }, p));
});

test("coordination refuses reused layer names, backwards boxes and impossible input", () => {
  for (const bad of [
    { bounds: [...example.bounds].reverse() }, { clearance: -1 }, { services: [] },
    { obstacles: [{ id: example.services[0].id.toLowerCase(), box: example.bounds }] },
    { services: [{ ...example.services[0], id: "XR-1" }] },
    { services: [{ ...example.services[0], start: example.services[0].end }] },
    { services: [{ ...example.services[0], size: [300, -10, 100] }] },
    { services: [{ ...example.services[0], trade: "unrecognised" }] },
  ]) assert.throws(() => serviceRoutingBody({ ...example, ...bad }));
});

test("blocked routes carry no measured length and a broken file payload cannot be displayed", () => {
  const report = {
    status: "incomplete", scope: "Synthetic", blocked: ["D-01"], routedLengthMm: null,
    services: [{ id: "D-01", trade: "hvac", status: "blocked", lengthMm: null, bends: null, reason: "No route" }],
  };
  const files = { "sheet.svg": "YQ==", "schedule.csv": "Yg==", "report.json": "e30=" };
  assert.equal(parseServiceRoutingResult({ report, files }).report.services[0].lengthMm, null);
  assert.throws(() => parseServiceRoutingResult({ report, files: { ...files, "sheet.svg": "not a file" } }));
  assert.throws(() => parseServiceRoutingResult({ report, files: { ...files, "schedule.csv": null } }));
});

test("parseServiceBatchResult validates xray.service-batch-report/v1 envelopes and rejects broken manifests or counts", () => {
  const validFiles = {
    "report.json": Buffer.from("{}").toString("base64"),
    "schedule.csv": Buffer.from("label,status\n").toString("base64"),
    "delta.csv": Buffer.from("label,change\n").toString("base64"),
    "zone-Shaft/sheet.svg": Buffer.from("<svg/>").toString("base64"),
  };
  const parsed = parseServiceBatchResult({
    ok: true,
    schema: "xray.service-batch-report/v1",
    report: officeReview.after,
    files: validFiles,
  });
  assert.equal(parsed.report.routedCount, 32);
  assert.deepEqual(parsed.report.blocked, ["L07-E/F1"]);
  assert.equal(parsed.report.comparison?.comparableDeltaMm, 1190);

  // Rejects mismatched routedCount, missing required files, unexpected file keys, or bad schema
  assert.throws(() => parseServiceBatchResult({
    ok: true,
    schema: "xray.service-batch-report/v1",
    report: { ...officeReview.after, routedCount: 33 },
    files: validFiles,
  }));
  assert.throws(() => parseServiceBatchResult({
    ok: true,
    schema: "xray.service-batch-report/v1",
    report: officeReview.after,
    files: { "report.json": validFiles["report.json"] },
  }));
  assert.throws(() => parseServiceBatchResult({
    ok: true,
    schema: "xray.service-batch-report/v1",
    report: officeReview.after,
    files: { ...validFiles, "../escape.txt": "YQ==" },
  }));
  assert.throws(() => parseServiceBatchResult({
    ok: false,
    error: { code: "engine-unavailable", safeMessage: "Batch engine is offline." },
  }), /Batch engine is offline\./);
});

test("requestServiceBatch sends exact /api/service-batch headers and parses response", async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const files = {
    "report.json": Buffer.from("{}").toString("base64"),
    "schedule.csv": Buffer.from("label,status\n").toString("base64"),
  };
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify({
      ok: true,
      schema: "xray.service-batch-report/v1",
      report: officeReview.before,
      files,
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  const rev1 = buildOfficeBatchProject(1);
  const rev2 = buildOfficeBatchProject(2);
  assert.equal(rev1.zones.length, 17);
  assert.equal(rev2.zones.find(z => z.id === "L04-E")?.request.obstacles[0].id, "Beam");
  assert.equal(rev2.zones.find(z => z.id === "L07-E")?.request.obstacles[0].id, "TerminalBlock");

  const res = await requestServiceBatch({ project: rev1, previous: officeReview.before }, { fetcher });
  assert.equal(res.report.routedCount, 33);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/service-batch");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(calls[0].init.headers, {
    "Content-Type": "application/json",
    "X-Xray-Client": "service-batch",
    "Sec-Fetch-Site": "same-origin",
  });
});

test("Tauri IPC detection and fail-closed envelope handling surface safeMessage without leaking raw JSON", async () => {
  assert.equal(hasTauriServiceBridge(undefined), false);
  assert.equal(hasTauriServiceBridge({}), false);
  assert.equal(hasTauriServiceBridge({ __TAURI_INTERNALS__: {} }), false);
  assert.equal(hasTauriServiceBridge({ __TAURI_INTERNALS__: { invoke: () => {} } }), true);

  const recorded: Array<{ command: string; mode: string; requestJson: string }> = [];
  await assert.rejects(
    () => requestServiceBatch(
      { project: buildOfficeBatchProject(1) },
      {
        tauriInvoker: async (command, args) => {
          recorded.push({ command, mode: args.mode, requestJson: args.requestJson });
          return {
            ok: false,
            error: {
              code: "engine-unavailable",
              safeMessage: "Local Python routing sidecar is not bundled in this desktop build.",
            },
          };
        },
      },
    ),
    /Local Python routing sidecar is not bundled in this desktop build\./,
  );
  assert.equal(recorded[0].command, "xray_run_service_routing");
  assert.equal(recorded[0].mode, "service-batch");

  await assert.rejects(
    () => requestServiceRouting(example, undefined, {
      tauriInvoker: async (command, args) => {
        recorded.push({ command, mode: args.mode, requestJson: args.requestJson });
        return {
          ok: false,
          error: {
            code: "unsupported-contract",
            safeMessage: "{\"raw\":\"json\",\"traceback\":\"C:\\\\secret\\\\path\"}",
          },
        };
      },
    }),
    (err: Error) => {
      assert.equal(err.message, TAURI_SERVICE_FALLBACK_MESSAGE);
      assert.doesNotMatch(err.message, /raw|traceback|secret/);
      return true;
    },
  );
  assert.equal(recorded[1].mode, "service-routing");
  assert.throws(() => unwrapTauriServiceEnvelope("not-json"), new RegExp(TAURI_SERVICE_FALLBACK_MESSAGE));
});
