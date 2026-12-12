import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyProject } from "./model.ts";
import { parseServiceRoutingResult, serviceRoutingBody } from "./serviceRouting.ts";

const example = JSON.parse(readFileSync(new URL("../../../engine/fixtures/cad/service-room.json", import.meta.url), "utf8"));

test("the example never includes a design and a project calculation binds its actual ID and revision", () => {
  const p = emptyProject("job-routing");
  const original = structuredClone(p);
  assert.deepEqual(serviceRoutingBody(example), { request: example });
  const body = serviceRoutingBody(example, p);
  assert.deepEqual(body, { request: { ...example, design: { id: p.id, revision: p.revision } }, design: p });
  assert.deepEqual(p, original);
  assert.throws(() => serviceRoutingBody({ ...example, design: {id: "spoof", revision: 1} }, p));
});

test("coordination refuses reused layer names, backwards boxes and impossible input", () => {
  for (const bad of [
    { bounds: [...example.bounds].reverse() }, { clearance: -1 }, { services: [] },
    { obstacles: [{ id: example.services[0].id.toLowerCase(), box: example.bounds }] },
    { services: [{ ...example.services[0], id: "XR-1" }] },
    { services: [{ ...example.services[0], start: example.services[0].end }] },
    { services: [{ ...example.services[0], size: [300, -10, 100] }] },
    { services: [{ ...example.services[0], trade: "unrecognised" }] }
  ]) assert.throws(() => serviceRoutingBody({ ...example, ...bad }));
});

test("blocked routes carry no measured length and a broken file payload cannot be displayed", () => {
  const report = { status: "incomplete", scope: "Synthetic", blocked: ["D-01"], routedLengthMm: null,
    services: [{id: "D-01", trade: "hvac", status: "blocked", lengthMm: null, bends: null, reason: "No route"}] };
  const files = { "sheet.svg": "YQ==", "schedule.csv": "Yg==", "report.json": "e30=" };
  assert.equal(parseServiceRoutingResult({ report, files }).report.services[0].lengthMm, null);
  assert.throws(() => parseServiceRoutingResult({ report, files: { ...files, "sheet.svg": "not a file" } }));
  assert.throws(() => parseServiceRoutingResult({ report, files: { ...files, "schedule.csv": null } }));
});
