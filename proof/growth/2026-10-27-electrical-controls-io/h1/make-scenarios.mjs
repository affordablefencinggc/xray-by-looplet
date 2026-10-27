import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const out = resolve(root, "proof/growth/2026-10-27-electrical-controls-io/h1/scenarios");
const suffix = process.argv[2] ?? "r5";
if (!/^[a-z0-9-]+$/.test(suffix)) throw new Error("Scenario suffix must contain lowercase letters, numbers or hyphens only");
const esc = value => JSON.stringify(value);
const prelude = (width, height) => [
  ["context", "default"],
  ["init-script", "default", "Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is disabled in automated proof', 'NotSupportedError')); };"],
  ["viewport", "default", String(width), String(height)],
  ["expect-cancelled-fetch", "http://127.0.0.1:8101/api/pricing-research", 2, "The idle supplier-availability GET may be aborted when the initial pane unmounts during this worksheet journey; no search request is sent."],
  ["navigate", "default", "http://127.0.0.1:8101/"],
  ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"],
  ["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"],
  ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
  ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
  ["wait", "default", "!!document.querySelector('select[aria-label=\"Industry worksheet\"] option[value=electrical]')", "30000"],
  ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
  ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]')", "30000"],
];
const redScenario = (width, height) => [
  ...prelude(width, height),
  ["assert", "default", "document.querySelectorAll('[data-electrical-controls-io]').length === 0", "the review baseline has no controls I/O tag schedule"],
  ["eval", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"]')?.scrollIntoView({block:'start'})"],
  ["screenshot", "default", "01-controls-io-absent-before.png"],
  ["errors"],
  ["dispose", "default"],
];
const greenScenario = (width, height) => {
  const commands = [
    ...prelude(width, height),
    ["assert", "default", "!!document.querySelector('[data-electrical-controls-io]')", "H0 shows the controls I/O tag schedule"],
  ];
  const add = () => commands.push(["find", "role", "button", "click", "--name", "Add controls I/O mapping", "--exact"]);
  const fill = (row, field, value) => commands.push(["fill", "default", `input[id$=\"-cio-${row}-${field}\"]`, value]);
  const rows = [
    ["AI-101", "PLC-SYN-1", "TB-SYN-1", "AI-SYN-01", "Synthetic controls schedule, row 1"],
    ["AI-101", "PLC-SYN-2", "TB-SYN-2", "AI-SYN-02", "Synthetic controls schedule, row 2"],
    ["AI-102", "PLC-SYN-1", "TB-SYN-3", "AI-SYN-01", "Synthetic controls schedule, row 3"],
    ["", "PLC-SYN-1", "TB-SYN-4", "AI-SYN-04", "Synthetic controls schedule, row 4"],
  ];
  for (let index = 0; index < rows.length; index += 1) {
    add();
    commands.push(["wait", "default", `document.querySelectorAll('[data-electrical-controls-io-row]').length === ${index + 1}`, "10000"]);
    ["tag", "device", "terminal", "channel", "source"].forEach((field, column) => { if (rows[index][column] !== "") fill(index, field, rows[index][column]); });
  }
  commands.push(["eval", "default", "document.querySelector('[data-electrical-controls-io]')?.scrollIntoView({block:'center'})"]);
  commands.push(["screenshot", "default", "01-controls-io-typed-rows.png"]);
  const area = '[data-controls-io-import] textarea';
  commands.push(["fill", "default", area, "tag,device,terminal,channel\nDI-BAD,PLC-SYN-9,TB-SYN-9"]);
  commands.push(["find", "role", "button", "click", "--name", "Import controls I/O rows", "--exact"]);
  commands.push(["wait", "default", "document.querySelector('[data-controls-io-import-status]')?.dataset.controlsIoImportStatus === 'refused'", "10000"]);
  commands.push(["assert", "default", "document.querySelectorAll('[data-electrical-controls-io-row]').length === 4", "a malformed CSV row refuses the whole batch without adding partial rows"]);
  commands.push(["screenshot", "default", "02-malformed-csv-refused.png"]);
  commands.push(["fill", "default", area, "tag,device,terminal,channel\nDI-201,PLC-SYN-2,TB-SYN-5,DI-SYN-01\n,PLC-SYN-2,TB-SYN-6,DI-SYN-02"]);
  commands.push(["find", "role", "button", "click", "--name", "Import controls I/O rows", "--exact"]);
  commands.push(["wait", "default", "document.querySelector('[data-controls-io-import-status]')?.dataset.controlsIoImportStatus === 'imported' && document.querySelectorAll('[data-electrical-controls-io-row]').length === 6", "10000"]);
  commands.push(["assert", "default", "[...document.querySelectorAll('[data-electrical-controls-io-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 2') && [...document.querySelectorAll('[data-electrical-controls-io-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 3')", "CSV rows retain the pasted filename and physical source line"]);
  commands.push(["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"]);
  commands.push(["wait", "default", "!!document.querySelector('[data-electrical-section=\"controls-io\"]')", "20000"]);
  commands.push(["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"controls-io\"]');const t=s?.querySelector('tbody');const text=s?.innerText||'';return !!s&&t?.querySelectorAll('tr').length===6&&text.includes('Tag AI-101 appears more than once')&&text.includes('channel AI-SYN-01 is assigned more than once')&&text.includes('has no tag mapping')&&text.includes('Imported from pasted CSV 1, line 2')&&text.includes('Imported from pasted CSV 1, line 3')&&text.includes('Status: draft, unverified.')})()", "duplicate tags, duplicate device channels, unmapped channels, CSV provenance and draft status are visible"]);
  commands.push(["eval", "default", "document.querySelector('[data-electrical-controls-io-result]')?.scrollIntoView({block:'center'})"]);
  commands.push(["eval", "default", "(()=>{const r=document.querySelector('[data-electrical-controls-io-result]')?.getBoundingClientRect();if(!r||r.left<0||r.right>innerWidth)throw Error('Controls I/O result region leaves the viewport');if(document.documentElement.scrollWidth>innerWidth)throw Error('Page has horizontal overflow');return {left:r.left,right:r.right,width:r.width,viewport:innerWidth}})()"]);
  commands.push(["screenshot", "default", "03-calculated-controls-io.png"]);
  commands.push(["errors"], ["dispose", "default"]);
  return commands;
};
mkdirSync(out, { recursive: true });
for (const [viewport, width, height] of [["desktop-1280x800", 1280, 800], ["tablet-834x1112", 834, 1112]]) {
  for (const [mode, scenario] of [["red", redScenario(width, height)], ["green", greenScenario(width, height)]]) {
    const path = resolve(out, `${viewport}-${mode}-${suffix}.scenario.json`);
    const contents = JSON.stringify(scenario, null, 2) + "\n";
    if (existsSync(path)) assert.equal(readFileSync(path, "utf8"), contents, `Refusing to replace changed scenario ${path}`);
    else writeFileSync(path, contents, "utf8");
  }
}
console.log("Wrote four pinned desktop/tablet expected-red and green N-09 scenarios.");
