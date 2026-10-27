import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const out = resolve(root, "proof/growth/2026-10-27-electrical-security/h1/scenarios");
const suffix = process.argv[2] ?? "r1";
if (!/^[a-z0-9-]+$/.test(suffix)) throw new Error("Scenario suffix must contain lowercase letters, numbers or hyphens only");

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
  ["assert", "default", "document.querySelectorAll('[data-electrical-security-coverage]').length === 0", "the review baseline has no N-11 security records section"],
  ["eval", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"]')?.scrollIntoView({block:'start'})"],
  ["screenshot", "default", "01-security-records-absent-before.png"],
  ["errors"],
  ["dispose", "default"],
];

const greenScenario = (width, height) => {
  const commands = [
    ...prelude(width, height),
    ["assert", "default", "!!document.querySelector('[data-electrical-security-coverage]')", "H0 shows the security, CCTV and access records section"],
  ];
  const add = () => commands.push(["find", "role", "button", "click", "--name", "Add device record", "--exact"]);
  const fill = (row, field, value) => commands.push(["fill", "default", `input[id$=\"-security-${row}-${field}\"]`, value]);
  const rows = [
    ["CAM-SYN-01", "CCTV camera", "Lobby", "Doorway view noted on supplied plan", "Synthetic plan A, sheet 1"],
    ["CAM-SYN-01", "CCTV camera", "Rear door", "Second supplied description for the same id", "Synthetic plan A, sheet 2"],
    ["ACCESS-SYN-01", "Access reader", "North entry", "Reader location noted on supplied schedule", "Synthetic access schedule, row 4"],
    ["CAM-SYN-03", "CCTV camera", "", "Area deliberately left blank", "Synthetic plan B, sheet 3"],
  ];
  for (let index = 0; index < rows.length; index += 1) {
    add();
    commands.push(["wait", "default", `document.querySelectorAll('[data-electrical-security-coverage-row]').length === ${index + 1}`, "10000"]);
    ["id", "type", "area", "coverage", "source"].forEach((field, column) => { if (rows[index][column] !== "") fill(index, field, rows[index][column]); });
  }
  commands.push(["eval", "default", "document.querySelector('[data-electrical-security-coverage]')?.scrollIntoView({block:'start'})"]);
  commands.push(["screenshot", "default", "01-typed-device-records.png"]);

  const area = '[data-security-coverage-import] textarea';
  const sentinel = "TEST-ONLY-DO-NOT-STORE";
  commands.push(["fill", "default", area, `deviceid,devicetype,area,coverage,password\nCAM-SECRET,CCTV,Office,Description,${sentinel}`]);
  commands.push(["find", "role", "button", "click", "--name", "Import device records", "--exact"]);
  commands.push(["wait", "default", "document.querySelector('[data-security-coverage-import-status]')?.dataset.securityCoverageImportStatus === 'refused'", "10000"]);
  commands.push(["assert", "default", `(()=>{const box=document.querySelector('[data-security-coverage-import]');const values=[...document.querySelectorAll('input,textarea')].map(e=>e.value);const stored=Object.keys(localStorage).map(k=>localStorage.getItem(k)||'').join(' ');return document.querySelectorAll('[data-electrical-security-coverage-row]').length===4&&box?.querySelector('textarea')?.value===''&&!values.some(v=>v.includes('${sentinel}'))&&!stored.includes('${sentinel}')&&!document.documentElement.outerHTML.includes('${sentinel}')})()`, "a credential column is refused atomically and its pasted text is cleared from the page"]);
  commands.push(["screenshot", "default", "02-credential-column-refused-and-cleared.png"]);

  commands.push(["fill", "default", area, "deviceid,devicetype,area,coverage\nCAM-SYN-04,CCTV camera,Loading Bay,Description noted on supplied plan\nACCESS-SYN-02,Access reader,West entry,Reader location noted on supplied schedule"]);
  commands.push(["find", "role", "button", "click", "--name", "Import device records", "--exact"]);
  commands.push(["wait", "default", "document.querySelector('[data-security-coverage-import-status]')?.dataset.securityCoverageImportStatus === 'imported'&&document.querySelectorAll('[data-electrical-security-coverage-row]').length===6", "10000"]);
  commands.push(["assert", "default", "[...document.querySelectorAll('[data-electrical-security-coverage-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 2')&&[...document.querySelectorAll('[data-electrical-security-coverage-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 3')", "CSV rows retain their source filename and physical line"]);
  commands.push(["find", "role", "checkbox", "click", "--name", "A restricted credential record exists elsewhere (existence only; no credential details are stored here)", "--exact"]);
  commands.push(["screenshot", "default", "03-valid-csv-and-separate-record-flag.png"]);

  commands.push(["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"]);
  commands.push(["wait", "default", "!!document.querySelector('[data-electrical-section=\"security-coverage\"]')", "20000"]);
  commands.push(["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"security-coverage\"]');const t=s?.innerText||'';return !!s&&document.querySelectorAll('[data-electrical-security-coverage-result] article').length===6&&t.includes('Status: draft, unverified.')&&t.includes('Device CAM-SYN-01 appears more than once')&&t.includes('Device CAM-SYN-03 needs area')&&t.includes('Imported from pasted CSV 1, line 2')&&t.includes('Imported from pasted CSV 1, line 3')&&t.includes('A restricted credential record exists elsewhere: Yes')&&!t.includes('TEST-ONLY-DO-NOT-STORE')&&!document.documentElement.outerHTML.includes('TEST-ONLY-DO-NOT-STORE')})()", "typed and imported rows, cross-check findings, draft status, credential separation and source lines are visible"]);
  commands.push(["eval", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"security-coverage\"]');s?.scrollIntoView({block:'start'});const r=document.querySelector('[data-electrical-security-coverage-result]')?.getBoundingClientRect();if(!r||r.left<0||r.right>innerWidth)throw Error('Security record cards leave the viewport');if(document.documentElement.scrollWidth>innerWidth)throw Error('Page has horizontal overflow');for(const c of document.querySelectorAll('[data-electrical-security-coverage-result] article')){const b=c.getBoundingClientRect();if(b.left<0||b.right>innerWidth)throw Error('Security record card leaves the viewport')}return {left:r.left,right:r.right,viewport:innerWidth,records:document.querySelectorAll('[data-electrical-security-coverage-result] article').length}})()"]);
  commands.push(["screenshot", "default", "04-calculated-findings-and-status.png"]);
  commands.push(["eval", "default", "document.querySelector('[data-electrical-security-coverage-result]')?.scrollIntoView({block:'start'})"]);
  commands.push(["screenshot", "default", "05-calculated-device-records.png"]);
  commands.push(["navigate", "default", "http://127.0.0.1:8101/"]);
  commands.push(["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"]);
  commands.push(["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"]);
  commands.push(["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"]);
  commands.push(["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"]);
  commands.push(["wait", "default", "!!document.querySelector('select[aria-label=\"Industry worksheet\"] option[value=electrical]')", "30000"]);
  commands.push(["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"]);
  commands.push(["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]')&&!!document.querySelector('[data-electrical-section=\"security-coverage\"]')", "30000"]);
  commands.push(["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"security-coverage\"]');return !!s&&s.innerText.includes('A restricted credential record exists elsewhere: Yes')&&s.innerText.includes('Imported from pasted CSV 1, line 2')&&!document.documentElement.outerHTML.includes('TEST-ONLY-DO-NOT-STORE')})()", "saved draft retains the separate boolean and source-linked rows without credential text"]);
  commands.push(["eval", "default", "document.querySelector('[data-electrical-section=\"security-coverage\"]')?.scrollIntoView({block:'start'})"]);
  commands.push(["screenshot", "default", "06-security-records-after-reload.png"]);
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
console.log("Wrote four pinned desktop/tablet N-11 expected-red and green scenarios.");
