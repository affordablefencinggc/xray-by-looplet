import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const proofRoot = resolve(root, "proof/growth/2026-10-30-electrical-n08-containment-reproof");
const sourceRoot = resolve(root, "proof/growth/2026-10-27-electrical-containment");
const mvaPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const mvaSource = readFileSync(mvaPath, "utf8");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fixtureSource = resolve(sourceRoot, "fixtures/Synthetic-Printed-Scale-Plan.pdf");
const fixtureTarget = resolve(proofRoot, "fixtures/Synthetic-Printed-Scale-Plan.pdf");
mkdirSync(dirname(fixtureTarget), { recursive: true });
copyFileSync(fixtureSource, fixtureTarget);

const mvaBase64 = Buffer.from(mvaSource, "utf8").toString("base64");
const installMva = `eval(new TextDecoder().decode(Uint8Array.from(atob("${mvaBase64}"), c => c.charCodeAt(0))))`;
const waitForDevice = (width) => `(()=>{const f=document.querySelector('#__multi_view_audit iframe');const d=f?.contentDocument;return !!f&&f.contentWindow?.innerWidth===${width}&&!!d&&(!!d.querySelector('[data-hydration-status="ready"]')||!!d.querySelector('[data-workspace-access="read-only"]'))})()`;
const metrics = `(()=>{const f=document.querySelector('#__multi_view_audit iframe');const w=f.contentWindow,d=f.contentDocument,section=d.querySelector('[data-electrical-section="containment"]');section?.scrollIntoView({block:'center'});const e=d.documentElement,b=d.body;return {device:window.__mva.state().device,viewportWidth:w.innerWidth,documentWidth:e.scrollWidth,bodyWidth:b.scrollWidth,horizontalOverflow:Math.max(e.scrollWidth,b.scrollWidth)-w.innerWidth,workspaceAccess:d.querySelector('[data-workspace-access]')?.getAttribute('data-workspace-access')??null,workspaceHeading:d.querySelector('h1')?.innerText??null,workspaceStatus:d.querySelector('[role="status"]')?.innerText??null,containmentTables:section?.querySelectorAll('table').length??0,routeSource:!!d.querySelector('[data-containment-plan-source]'),calculatedFill:!!d.querySelector('[data-electrical-containment-fill]'),calculatedClearance:!!d.querySelector('[data-electrical-containment-clearances]')}})()`;

const specs = [
  ["desktop-1280x800-red-r8.scenario.json", "desktop-1280x800-red-r5.scenario.json", true],
  ["desktop-1280x800-green-r8.scenario.json", "desktop-1280x800-green-r5.scenario.json", true],
  ["tablet-834x1112-red-r8.scenario.json", "tablet-834x1112-red-r5.scenario.json", false],
  ["tablet-834x1112-green-r8.scenario.json", "tablet-834x1112-green-r5.scenario.json", false],
];

for (const [sourceName, outputName, addMva] of specs) {
  const source = JSON.parse(readFileSync(resolve(sourceRoot, "h1/scenarios", sourceName), "utf8"));
  const steps = source.map((step) => step.map((value) => typeof value === "string"
    ? value.replaceAll("http://127.0.0.1:8101/", "http://127.0.0.1:8129/")
      .replaceAll("proof/growth/2026-10-27-electrical-containment/fixtures/Synthetic-Printed-Scale-Plan.pdf", "proof/growth/2026-10-30-electrical-n08-containment-reproof/fixtures/Synthetic-Printed-Scale-Plan.pdf")
    : value));
  for (const step of steps) {
    if (["mouseDown", "mouseUp"].includes(step[0]) && step[3] === "588") step[3] = "670";
  }
  if (sourceName.includes("desktop-")) {
    const index = steps.findIndex((step) => step[0] === "click-selector" && String(step[2] ?? "").includes('button:first-of-type'));
    assert.ok(index >= 0, `${sourceName} has no Run tool selection`);
    steps.splice(index + 1, 0, ["eval", "default", "(()=>{const c=document.querySelector('[aria-label=\"Plan drawing canvas\"]');const col=document.querySelector('.measure-main-column');col.scrollTop+=c.getBoundingClientRect().y-424.9;const y=c.getBoundingClientRect().y;if(Math.abs(y-424.9)>2)throw Error('desktop canvas did not reach the pinned route origin: '+y);return {scrollTop:col.scrollTop,canvasY:y}})()"]);
  } else {
    const viewportIndex = steps.findIndex((step) => step[0] === "viewport" && step[2] === "834");
    const index = steps.findIndex((step, i) => i > viewportIndex && step[0] === "click-selector" && String(step[2] ?? "").includes('button:first-of-type'));
    assert.ok(viewportIndex >= 0 && index >= 0, `${sourceName} has no tablet Run tool selection`);
    for (const step of steps.slice(index + 1)) {
      if (!["mouseDown", "mouseUp"].includes(step[0])) continue;
      if (step[3] === "543") step[3] = "608";
      else if (step[3] === "819") step[3] = "884";
    }
    steps.splice(index + 1, 0, ["eval", "default", "(()=>{const c=document.querySelector('[aria-label=\"Plan drawing canvas\"]');const r=c.getBoundingClientRect();const points=[[268,608],[570,608],[570,884]];if(points.some(([x,y])=>x<r.x||x>r.right||y<r.y||y>r.bottom))throw Error('tablet route points fall outside plan canvas');return {canvas:{x:r.x,y:r.y,width:r.width,height:r.height},routePoints:points}})()"]);
  }
  if (sourceName.includes("-red-")) {
    const assertion = steps.find((step) => step[0] === "assert" && String(step[3] ?? "").includes("baseline has a calibrated measured plan run"));
    assert.ok(assertion, `${sourceName} has no baseline route assertion`);
    assertion[2] = "(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');const s=document.querySelector('select[aria-label=\"Measured plan route\"]');const options=s?[...s.options].filter(o=>o.value):[];const add=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Add measured plan route'));return !!j&&j.runs?.length===1&&!!j.calibrations?.some(c=>c.sheet===0&&c.locked)&&!!s&&options.length===0&&!!add?.disabled&&!document.querySelector('[data-containment-plan-source]')})()";
    assertion[3] = "scoped red mutation leaves the calibrated route out of the worksheet: no selectable plan run, binding, or add action";
  }
  if (addMva) {
    const errorsIndex = steps.findIndex((step) => step[0] === "errors");
    assert.ok(errorsIndex >= 0, `${sourceName} has no browser error assertion`);
    steps.splice(errorsIndex, 0,
      ["eval", "default", installMva],
      ["wait", "default", waitForDevice(390), "30000"],
      ["eval", "default", metrics],
      ["screenshot", "default", "04-mva-phone-390x844.png"],
      ["eval", "default", "window.__mva.tablet()"],
      ["wait", "default", waitForDevice(820), "30000"],
      ["eval", "default", metrics],
      ["screenshot", "default", "05-mva-tablet-820x1180.png"],
    );
  }
  const output = resolve(proofRoot, "h1/scenarios", outputName);
  mkdirSync(dirname(output), { recursive: true });
  const json = JSON.stringify(steps, null, 2) + "\n";
  assert.ok([...Buffer.from(json)].every((byte) => byte < 128), `${outputName} must remain ASCII`);
  writeFileSync(output, json, "utf8");
}

const manifest = {
  schema: "xray.n08-mva-injection/v1",
  sourcePath: mvaPath,
  sourceSha256: hash(Buffer.from(mvaSource, "utf8")),
  sourceBytes: Buffer.byteLength(mvaSource, "utf8"),
  behavior: "Look-only overlay injected in the headless browser; it adds a same-origin phone/tablet frame and records viewport/document/body widths.",
  fixture: { path: "fixtures/Synthetic-Printed-Scale-Plan.pdf", sha256: hash(readFileSync(fixtureTarget)), bytes: readFileSync(fixtureTarget).length },
};
  writeFileSync(resolve(proofRoot, "h1/mva-injection.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ scenarios: specs.map((spec) => spec[1]), fixtureSha256: manifest.fixture.sha256, mvaSourceSha256: manifest.sourceSha256 }, null, 2));
