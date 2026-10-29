import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const packageRoot = resolve(root, "proof/growth/2026-10-30-electrical-n08-containment-reproof");
const input = resolve(packageRoot, "h1/scenarios/tablet-834x1112-green-r5.scenario.json");
const steps = JSON.parse(readFileSync(input, "utf8"));
const errorsIndex = steps.findIndex((step) => step[0] === "errors");
assert.ok(errorsIndex >= 0, "green tablet scenario has no browser error check");
const state = `(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');const r=j?.runs?.[0],c=j?.calibrations?.[0],d=j?.documents?.find(x=>x.id===j?.activeDocumentId);return {document:d?{name:d.name,sha256:d.sha256}:null,calibration:c?{sheet:c.sheet,locked:c.locked,coordinateSpace:c.coordinateSpace,metresPerUnit:c.metresPerUnit,knownDistanceM:c.knownDistanceM,points:c.points,transform:c.transform,axisScales:c.axisScales??null}:null,run:r?{id:r.id,revision:r.revision,sheet:r.sheet,label:r.label,points:r.points,lengthM:r.lengthM,grossLengthM:r.grossLengthM,gateDeductionM:r.gateDeductionM,netLengthM:r.netLengthM,sourceRef:r.sourceRef}:null}})()`;
steps.splice(errorsIndex, 0, ["eval", "default", state]);
const output = resolve(packageRoot, "h1/scenarios/tablet-green-detail-r1.scenario.json");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(steps, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ input, output, operations: steps.length }, null, 2));
