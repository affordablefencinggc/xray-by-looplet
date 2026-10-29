import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const mvaPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const mvaSource = readFileSync(mvaPath, "utf8");
const form = 'form[data-electrical-worksheet="true"]';
const protection = `${form} > fieldset:nth-of-type(7)`;
const addCircuit = `${protection} > div.industry-actions:nth-of-type(1) > button`;
const addDevice = `${protection} > div.industry-actions:nth-of-type(2) > button`;
const addFaultSet = `${protection} > div.industry-actions:nth-of-type(3) > button`;
const addCurveTable = `${protection} > div.industry-actions:nth-of-type(4) > button`;
const sameOriginCancel = [
  "expect-cancelled-fetch",
  "http://127.0.0.1:8111/api/pricing-research",
  2,
  "The homepage-only pricing research fetch is canceled when the main view and same-origin tablet frame leave Drawings.",
];
const ops = {
  context: () => [["context", "default"]],
  openElectrical: (width, height) => [
    ["viewport", "default", String(width), String(height)],
    ["navigate", "default", "{{ORIGIN}}"],
    ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", 60000],
    [...sameOriginCancel],
    ["click-selector", "default", "div.workflow-main-tabs button:nth-of-type(5)"],
    ["wait", "default", "!!document.querySelector('.industry-workbench')", 10000],
    ["click-selector", "default", ".industry-workbench > summary"],
    ["wait", "default", "document.querySelector('.industry-workbench')?.open === true", 10000],
    ["select", "default", "select[aria-label='Industry worksheet']", "electrical"],
    ["wait", "default", `!!document.querySelector('${form}')`, 60000],
  ],
  createProtectionInputs: () => [
    ["click-selector", "default", addCircuit],
    ["wait", "default", `!!document.querySelector('${form} input[id$="-pc-0-id"]')`, 10000],
    ["click-selector", "default", addDevice],
    ["wait", "default", `!!document.querySelector('${form} input[id$="-pd-0-id"]')`, 10000],
    ["fill", "default", `${form} input[id$="-pc-0-id"]`, "C-SYN-1"],
    ["fill", "default", `${form} input[id$="-pc-0-design-value"]`, "16"],
    ["fill", "default", `${form} input[id$="-pc-0-design-ref"]`, "Synthetic design worksheet, revision A"],
    ["fill", "default", `${form} input[id$="-pc-0-cable-value"]`, "25"],
    ["fill", "default", `${form} input[id$="-pc-0-cable-ref"]`, "Synthetic cable note, revision A"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-value"]`, "6"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-ref"]`, "Synthetic fault level, revision A"],
    ["fill", "default", `${form} input[id$="-pd-0-id"]`, "D-SYN-1"],
    ["fill", "default", `${form} input[id$="-pd-0-circuit"]`, "C-SYN-1"],
    ["fill", "default", `${form} input[id$="-pd-0-rating-value"]`, "20"],
    ["fill", "default", `${form} input[id$="-pd-0-rating-ref"]`, "Synthetic device sheet, revision A"],
    ["fill", "default", `${form} input[id$="-pd-0-break-value"]`, "10"],
    ["fill", "default", `${form} input[id$="-pd-0-break-ref"]`, "Synthetic device sheet, revision A"],
  ],
  addVersionedInputs: () => [
    ["click-selector", "default", addFaultSet],
    ["wait", "default", "!!document.querySelector('#protection-fault-assumption-set-id')", 10000],
    ["fill", "default", "#protection-fault-assumption-set-id", "SYNTHETIC-FAULT-ASSUMPTIONS"],
    ["fill", "default", "#protection-fault-assumption-set-revision", "A"],
    ["fill", "default", "#protection-fault-assumption-set-source", "Synthetic fault assumptions, revision A"],
    ["click-selector", "default", addCurveTable],
    ["wait", "default", "!!document.querySelector('[data-protection-curve-table-editor]')", 10000],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-id"]`, "SYNTHETIC-CURVES"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-revision"]`, "A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-source"]`, "Synthetic curve table, revision A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-device"]`, "D-SYN-1"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-fault"]`, "2"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-fault-source"]`, "Synthetic curve point, revision A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-time"]`, "100"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-time-source"]`, "Synthetic curve point, revision A"],
  ],
  calculate: () => [
    ["click-selector", "default", `${form} button[type="submit"]`],
    ["wait", "default", "!!document.querySelector('[data-electrical-section=protection]')", 30000],
    ["wait", "default", "document.querySelector('[data-draft-industry=electrical]')?.getAttribute('data-draft-save') === 'saved'", 60000],
  ],
  scrollProtection: () => [["eval", "default", "document.querySelector('[data-electrical-section=protection]')?.scrollIntoView({block:'center',inline:'nearest'}); true"]],
  scrollStale: () => [["eval", "default", "(()=>{const staleNode=document.querySelector('[data-electrical-protection-fault-assumption-stale]');staleNode?.scrollIntoView({block:'center',inline:'nearest'});return !!staleNode})()"]],
  noOverflow: (label) => [["assert", "default", "document.documentElement.scrollWidth <= innerWidth", `${label}: no horizontal document overflow`]],
  capture: (file) => [["screenshot", "default", file]],
  changeToRevisionB: () => [
    ["fill", "default", "#protection-fault-assumption-set-revision", "B"],
    ["fill", "default", "#protection-fault-assumption-set-source", "Synthetic fault assumptions, revision B"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-value"]`, "6.2"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-ref"]`, "Synthetic fault level, revision B"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-revision"]`, "B"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-source"]`, "Synthetic curve table, revision B"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-fault-source"]`, "Synthetic curve point, revision B"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-time-source"]`, "Synthetic curve point, revision B"],
  ],
  changeToRevisionA: () => [
    ["fill", "default", "#protection-fault-assumption-set-revision", "A"],
    ["fill", "default", "#protection-fault-assumption-set-source", "Synthetic fault assumptions, revision A"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-value"]`, "6"],
    ["fill", "default", `${form} input[id$="-pc-0-fault-ref"]`, "Synthetic fault level, revision A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-revision"]`, "A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-table-source"]`, "Synthetic curve table, revision A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-fault-source"]`, "Synthetic curve point, revision A"],
    ["fill", "default", `${form} [data-protection-curve-table-editor] input[id$="-curve-0-point-0-time-source"]`, "Synthetic curve point, revision A"],
  ],
  assertRevision: (revision) => [[
    "assert",
    "default",
    `(()=>{const result=document.querySelector('[data-electrical-section="protection"]');const text=result?.innerText??'';return text.includes('Fault assumption set SYNTHETIC-FAULT-ASSUMPTIONS, revision ${revision}')&&text.includes('Recorded curve table SYNTHETIC-CURVES, revision ${revision}')&&text.includes('Every device you listed sits between its circuit design current')})()`,
    `Protection result carries curve and fault-assumption revision ${revision} and the supplied comparison is consistent.`,
  ]],
  assertStale: () => [[
    "assert",
    "default",
    `(()=>{const fault=document.querySelector('[data-electrical-protection-fault-assumption-stale]')?.innerText??'';const curve=document.querySelector('[data-electrical-protection-curve-stale]')?.innerText??'';return fault.includes('Last used set SYNTHETIC-FAULT-ASSUMPTIONS, revision A')&&fault.includes('current set SYNTHETIC-FAULT-ASSUMPTIONS, revision B')&&curve.includes('Last used table SYNTHETIC-CURVES, revision A')&&curve.includes('current table SYNTHETIC-CURVES, revision B')})()`,
    "Changing the set, circuit fault operand and curve revision flags both prior results stale.",
  ]],
  assertRed: () => [[
    "assert",
    "default",
    `(()=>{const result=document.querySelector('[data-electrical-section="protection"]');const text=result?.innerText??'';return text.includes('No revisioned fault assumption set is attached; the fault-level comparison is not bound to a set revision.')&&text.includes('Add the supplied set id, revision and source reference before treating this comparison as version-bound.')&&!text.includes('Every device you listed sits between its circuit design current')})()`,
    "A comparison without a revisioned fault-assumption set is visibly refused as consistent.",
  ]],
  waitForMva: () => [[
    "wait",
    "default",
    `(()=>{const frame=document.querySelector('#__multi_view_audit iframe');const doc=frame?.contentDocument;const text=doc?.body?.innerText??'';return !!doc&&(!!doc.querySelector('[data-hydration-status="ready"]')||text.includes('Project is currently open in another window'))})()`,
    30000,
  ]],
  assertMvaFrame: () => [[
    "assert",
    "default",
    `(()=>{const frame=document.querySelector('#__multi_view_audit iframe');const text=frame?.contentDocument?.body?.innerText??'';return frame?.contentWindow?.innerWidth===820&&frame?.contentWindow?.innerHeight===1180&&text.includes('Project is currently open in another window (Read-Only Mode)')})()`,
    "The multi-view tablet frame is 820x1180 and shows the app's second-window read-only guard; exact 834x1112 behavior is checked in its own viewport run.",
  ]],
  injectMva: () => [[
    "eval",
    "default",
    `(()=>{${mvaSource}\n;window.__mva.tablet();window.__mva.moveTo(760,12);return window.__mva.state()})()`,
  ]],
  closeMva: () => [["eval", "default", "window.__mva?.close(); true"]],
};

function writeScenario(file, operations) {
  writeFileSync(resolve(here, file), `${JSON.stringify(operations, null, 2)}\n`);
}

const red = [
  ...ops.context(),
  ...ops.openElectrical(1280, 800),
  ...ops.createProtectionInputs(),
  ...ops.calculate(),
  ...ops.assertRed(),
  ...ops.scrollProtection(),
  ...ops.noOverflow("desktop 1280x800 expected-red"),
  ...ops.capture("desktop-1280x800/no-revisioned-fault-assumption.png"),
  ...ops.injectMva(),
  ...ops.waitForMva(),
  ...ops.assertMvaFrame(),
  ...ops.capture("multi-view/desktop-1280x800-with-tablet-frame-read-only-guard.png"),
  ...ops.closeMva(),
  ["viewport", "default", "834", "1112"],
  ...ops.scrollProtection(),
  ...ops.assertRed(),
  ...ops.noOverflow("tablet 834x1112 expected-red"),
  ...ops.capture("tablet-834x1112/no-revisioned-fault-assumption.png"),
  ["errors", "default"],
];

const green = [
  ...ops.context(),
  ...ops.openElectrical(1280, 800),
  ...ops.createProtectionInputs(),
  ...ops.addVersionedInputs(),
  ...ops.calculate(),
  ...ops.assertRevision("A"),
  ...ops.scrollProtection(),
  ...ops.noOverflow("desktop 1280x800 revision A"),
  ...ops.capture("desktop-1280x800/revision-a-result.png"),
  ...ops.changeToRevisionB(),
  ["wait", "default", "!!document.querySelector('[data-electrical-protection-fault-assumption-stale]')&&!!document.querySelector('[data-electrical-protection-curve-stale]')", 10000],
  ...ops.assertStale(),
  ...ops.scrollStale(),
  ...ops.capture("desktop-1280x800/revision-b-stale.png"),
  ...ops.calculate(),
  ...ops.assertRevision("B"),
  ...ops.scrollProtection(),
  ...ops.noOverflow("desktop 1280x800 revision B"),
  ...ops.capture("desktop-1280x800/revision-b-result.png"),
  ...ops.injectMva(),
  ...ops.waitForMva(),
  ...ops.assertMvaFrame(),
  ...ops.capture("multi-view/desktop-1280x800-with-tablet-frame-read-only-guard.png"),
  ...ops.closeMva(),
  ["viewport", "default", "834", "1112"],
  ...ops.changeToRevisionA(),
  ...ops.calculate(),
  ...ops.assertRevision("A"),
  ...ops.scrollProtection(),
  ...ops.noOverflow("tablet 834x1112 revision A"),
  ...ops.capture("tablet-834x1112/revision-a-result.png"),
  ...ops.changeToRevisionB(),
  ["wait", "default", "!!document.querySelector('[data-electrical-protection-fault-assumption-stale]')&&!!document.querySelector('[data-electrical-protection-curve-stale]')", 10000],
  ...ops.assertStale(),
  ...ops.scrollStale(),
  ...ops.capture("tablet-834x1112/revision-b-stale.png"),
  ...ops.calculate(),
  ...ops.assertRevision("B"),
  ...ops.scrollProtection(),
  ...ops.noOverflow("tablet 834x1112 revision B"),
  ...ops.capture("tablet-834x1112/revision-b-result.png"),
  ["errors", "default"],
];

mkdirSync(here, { recursive: true });
writeScenario("expected-red.json", red);
writeScenario("green.json", green);
writeFileSync(resolve(here, "mva-injector.sha256.txt"), `${createHash("sha256").update(mvaSource).digest("hex")}  ${mvaPath}\n`);
console.log(JSON.stringify({ redOperations: red.length, greenOperations: green.length, mvaInjectorSha256: createHash("sha256").update(mvaSource).digest("hex") }, null, 2));
