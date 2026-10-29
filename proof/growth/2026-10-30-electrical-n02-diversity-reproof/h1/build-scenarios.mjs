import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const folder = resolve(root, "proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/scenarios");
mkdirSync(folder, { recursive: true });
const origin = "http://127.0.0.1:8129";
const boardCsv = "board,total ways\nDB-1,6";
const loadCsv = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,1,9,,L1,L1,,,,",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,L3,L3,,,,"
].join("\n");
const open = [
  ["init-script", "default", "Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is disabled in this proof', 'NotSupportedError')); };"],
  ["viewport", "default", "{{WIDTH}}", "{{HEIGHT}}"],
  ["expect-cancelled-fetch", `${origin}/api/pricing-research`, 2, "The idle supplier availability GET may abort while the initial pane unmounts; this journey sends no pricing search request."],
  ["navigate", "default", `${origin}/`],
  ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"],
  ["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"],
  ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
  ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
  ["wait", "default", "!!document.querySelector('select[aria-label=\"Industry worksheet\"] option[value=electrical]')", "30000"],
  ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
  ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]')", "30000"],
  ["fill", "default", "[data-board-import] textarea", boardCsv],
  ["find", "role", "button", "click", "--name", "Import boards", "--exact"],
  ["wait", "default", "document.querySelector('[data-board-import-status]')?.getAttribute('data-board-import-status')==='imported'", "30000"],
  ["assert", "default", "document.querySelector('[data-board-import-status]')?.getAttribute('data-board-import-status')==='imported'", "Synthetic DB-1 board with six ways imported"],
  ["fill", "default", "[data-load-schedule-import] textarea", loadCsv],
  ["find", "role", "button", "click", "--name", "Import circuit loads", "--exact"],
  ["wait", "default", "document.querySelector('[data-load-import-status]')?.getAttribute('data-load-import-status')==='imported'", "30000"],
  ["assert", "default", "document.querySelector('[data-load-import-status]')?.getAttribute('data-load-import-status')==='imported'", "Three synthetic phase rows imported"],
  ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
  ["wait", "default", "!!document.querySelector('[data-electrical-section=\"load-schedule\"]')", "30000"]
];
const expectedIssue = "Board DB-1: the connected-load imbalance is 66.7%, with L1 heaviest and L2 lightest, above your 20% threshold from SYNTHETIC DESIGN NOTE N-02; check DB-1 way 1 (circuit C1).";
const boardFactsExpression = `(()=>{const c=[...document.querySelectorAll('[data-electrical-phase-load] article')].find(e=>e.querySelector('h4')?.innerText.trim()==='Board DB-1');if(!c)return false;const d=Object.fromEntries([...c.querySelectorAll('dl > div')].map(e=>[e.querySelector('dt')?.innerText.trim(),e.querySelector('dd')?.innerText.trim()]));return d['Circuits on this board']==='C1, C2, C3'&&d['Direct connected load']==='18 kW'&&d['Connected load including fed boards']==='18 kW'&&d['Demand']==='Unknown'&&d['L1 connected']==='9 kW'&&d['L2 connected']==='3 kW'&&d['L3 connected']==='6 kW'&&d['Largest imbalance']==='66.7% (L1 to L2)'&&d['Your threshold']==='20%'&&d['Threshold source']==='SYNTHETIC DESIGN NOTE N-02'&&d['Within threshold']==='No'})()`;
function scenario(width, height, red) {
  const operations = [["context", "default"], ...open.map(operation => operation.map(value => value === "{{WIDTH}}" ? String(width) : value === "{{HEIGHT}}" ? String(height) : value))];
  if (red) {
    operations.push(
      ["assert", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"]')?.querySelectorAll('input[id$=phase-balance-value]').length===0", "Historical baseline has no phase-balance threshold input"],
      ["assert", "default", "document.querySelectorAll('[data-electrical-phase-load]').length===0", "Historical baseline has no phase-load balance table"],
      ["eval", "default", "document.querySelector('[data-electrical-section=\"load-schedule\"]')?.scrollIntoView({block:'start'})"],
      ["screenshot", "default", "01-phase-balance-unavailable.png"],
      ["assert", "default", "document.documentElement.scrollWidth<=innerWidth", "No page-width overflow"],
      ["dispose", "default"]
    );
  } else {
    operations.push(
      ["assert", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-ref]')?.value==='Imported from pasted CSV 1, line 2'&&document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=load-0-kw-ref]')?.value==='Imported from pasted CSV 1, line 2'&&document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=load-1-kw-ref]')?.value==='Imported from pasted CSV 1, line 3'&&document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=load-2-kw-ref]')?.value==='Imported from pasted CSV 1, line 4'", "Board and circuit CSV values retain source file and exact line numbers"],
      ["fill", "default", "form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-value]", "20"],
      ["fill", "default", "form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-ref]", "SYNTHETIC DESIGN NOTE N-02"],
      ["assert", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-value]')?.value==='20'&&document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-ref]')?.value==='SYNTHETIC DESIGN NOTE N-02'", "User threshold and source are entered"],
      ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
      ["wait", "default", "!!document.querySelector('[data-electrical-phase-load] article')", "30000"],
      ["assert", "default", boardFactsExpression, "Hand checked: 9 + 3 + 6 = 18 kW; (9 - 3) / 9 x 100 = 66.7%; blank diversity is Unknown; 66.7% is above the supplied 20% threshold"],
      ["assert", "default", `document.querySelector('[data-electrical-section=\"load-schedule\"]')?.innerText.includes(${JSON.stringify(expectedIssue)})`, "Exact board, percentage, phases, threshold source, way and circuit finding"],
      ["assert", "default", "document.documentElement.scrollWidth<=innerWidth", "No page-width overflow"],
      ["eval", "default", "document.querySelector('[data-electrical-section=\"load-schedule\"]')?.scrollIntoView({block:'start',inline:'nearest'})"],
      ["screenshot", "default", "01-phase-balance-finding.png"],
      ["eval", "default", "document.querySelector('[data-electrical-phase-load] article')?.scrollIntoView({block:'center',inline:'nearest'})"],
      ["screenshot", "default", "02-threshold-and-finding.png"],
      ["wait", "default", "document.querySelector('[data-draft-industry=electrical]')?.getAttribute('data-draft-save')==='saved'", "30000"],
      ["navigate", "default", `${origin}/`],
      ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"],
      ["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"],
      ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
      ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
      ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
      ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-value]')", "30000"],
      ["assert", "default", "document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-value]')?.value==='20'&&document.querySelector('form[data-electrical-worksheet=\"true\"] input[id$=board-0-phase-balance-ref]')?.value==='SYNTHETIC DESIGN NOTE N-02'", "Threshold and source survive reload"],
      ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
      ["wait", "default", "!!document.querySelector('[data-electrical-phase-load] article')", "30000"],
      ["assert", "default", boardFactsExpression, "Phase totals and the supplied threshold remain correct after reload"],
      ["assert", "default", `document.querySelector('[data-electrical-section=\"load-schedule\"]')?.innerText.includes(${JSON.stringify(expectedIssue)})`, "Exact way finding remains after reload"],
      ["eval", "default", "document.querySelector('[data-electrical-section=\"load-schedule\"]')?.scrollIntoView({block:'start',inline:'nearest'})"],
      ["screenshot", "default", "03-after-reload.png"],
      ["assert", "default", "document.documentElement.scrollWidth<=innerWidth", "No page-width overflow"],
      ["errors"],
      ["dispose", "default"]
    );
  }
  return operations;
}
const escapeNonAscii = text => Array.from(text, character => {
  const point = character.codePointAt(0);
  if (point <= 0x7f) return character;
  if (point <= 0xffff) return `\\u${point.toString(16).padStart(4, '0')}`;
  const scalar = point - 0x10000;
  return `\\u${(0xd800 + (scalar >> 10)).toString(16)}\\u${(0xdc00 + (scalar & 0x3ff)).toString(16)}`;
}).join('');
for (const red of [true, false]) {
  for (const [width, height] of [[1280, 800], [834, 1112]]) {
    const mode = red ? 'red' : 'green';
    const suffix = 'r7';
    const name = `${width === 1280 ? 'desktop-1280x800' : 'tablet-834x1112'}-${mode}-${suffix}.scenario.json`;
    const output = `${JSON.stringify(scenario(width, height, red), null, 2)}\n`;
    const ascii = escapeNonAscii(output);
    assert.ok(!/[^\x00-\x7f]/.test(ascii));
    const path = resolve(folder, name);
    assert.equal(existsSync(path), false, `Refusing to overwrite ${path}`);
    writeFileSync(path, ascii, { flag: 'wx' });
    console.log(JSON.stringify({ path, operations: scenario(width, height, red).length, asciiOnly: true, red }));
  }
}
