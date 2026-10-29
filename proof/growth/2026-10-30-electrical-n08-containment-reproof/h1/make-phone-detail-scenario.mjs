import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const packageRoot = resolve(root, "proof/growth/2026-10-30-electrical-n08-containment-reproof");
const input = resolve(packageRoot, "h1/scenarios/desktop-1280x800-green-r5.scenario.json");
const steps = JSON.parse(readFileSync(input, "utf8")).filter((step) => {
  const detail = String(step[2] ?? "");
  return !detail.includes("#__multi_view_audit") && !detail.includes("window.__mva") && !detail.includes("TextDecoder().decode(Uint8Array.from(atob(");
});
const errorsIndex = steps.findIndex((step) => step[0] === "errors");
assert.ok(errorsIndex >= 0, "green desktop scenario has no browser error check");
const state = `(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');const r=j?.runs?.[0],c=j?.calibrations?.[0],d=j?.documents?.find(x=>x.id===j?.activeDocumentId);return {document:d?{name:d.name,sha256:d.sha256}:null,calibration:c?{sheet:c.sheet,locked:c.locked,coordinateSpace:c.coordinateSpace,metresPerUnit:c.metresPerUnit,knownDistanceM:c.knownDistanceM,points:c.points,transform:c.transform,axisScales:c.axisScales??null}:null,run:r?{id:r.id,revision:r.revision,sheet:r.sheet,label:r.label,points:r.points,lengthM:r.lengthM,grossLengthM:r.grossLengthM,gateDeductionM:r.gateDeductionM,netLengthM:r.netLengthM,sourceRef:r.sourceRef}:null}})()`;
const phone = `(()=>{const f=document.querySelector('[data-electrical-containment-fill]'),c=document.querySelector('[data-electrical-containment-clearances]');f?.scrollIntoView({block:'center'});const e=document.documentElement,b=document.body;const t=f?.closest('[data-electrical-result-table],table')??f;return {viewportWidth:innerWidth,viewportHeight:innerHeight,documentWidth:e.scrollWidth,bodyWidth:b.scrollWidth,horizontalOverflow:Math.max(e.scrollWidth,b.scrollWidth)-innerWidth,containmentFillVisible:!!f,clearanceVisible:!!c,fillTableWidth:t?.getBoundingClientRect().width??null,fillTableScrollWidth:t?.scrollWidth??null,fillTableClientWidth:t?.clientWidth??null}})()`;
steps.splice(errorsIndex, 0,
  ["eval", "default", state],
  ["viewport", "default", "390", "844"],
  ["wait", "default", "innerWidth===390&&!!document.querySelector('[data-electrical-containment-fill]')", "15000"],
  ["eval", "default", phone],
  ["screenshot", "default", "04-direct-phone-result-390x844.png"],
);
const output = resolve(packageRoot, "h1/scenarios/desktop-green-phone-detail-r1.scenario.json");
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(steps, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ input, output, operations: steps.length }, null, 2));
