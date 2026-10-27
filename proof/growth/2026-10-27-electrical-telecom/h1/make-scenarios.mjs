import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const suffix = process.argv[2] ?? "r1";
if (!/^[a-z0-9-]+$/.test(suffix)) throw new Error("Use a lowercase run suffix.");
const previewPort = Number(process.argv[3] ?? "8101");
if (!Number.isInteger(previewPort) || previewPort < 1024 || previewPort > 65535) throw new Error("Use a valid preview port.");
const packagePath = "proof/growth/2026-10-27-electrical-telecom/h1/scenarios";
const pointerGuard = "Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('Pointer lock is disabled in automated proof', 'NotSupportedError')); };";
const cancelReason = "The idle supplier-availability GET may be aborted when the initial pane unmounts during this worksheet journey; no search request is sent.";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];

function setup(viewport) {
  return [
    ["context", "default"],
    ["init-script", "default", pointerGuard],
    ["viewport", "default", String(viewport.width), String(viewport.height)],
    ["expect-cancelled-fetch", `http://127.0.0.1:${previewPort}/api/pricing-research`, 2, cancelReason],
    ["navigate", "default", `http://127.0.0.1:${previewPort}/`],
    ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"],
    ["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"],
    ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
    ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
    ["wait", "default", "!!document.querySelector('select[aria-label=\"Industry worksheet\"] option[value=electrical]')", "30000"],
    ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
    ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]')", "30000"],
  ];
}

function redScenario(viewport) {
  return [
    ...setup(viewport),
    ["assert", "default", "!document.querySelector('[data-electrical-telecom]') && !document.body.innerText.includes('Telecommunications and fibre')", "The review parent has no N-10 telecommunications worksheet."],
    ["eval", "default", "document.querySelector('[data-electrical-containment-routes]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "01-n10-absent-before.png"],
    ["errors"],
    ["dispose", "default"],
  ];
}

function greenScenario(viewport) {
  const ops = setup(viewport);
  ops.push(
    ["assert", "default", "!!document.querySelector('[data-electrical-telecom]')", "H0 shows the typed telecommunications and fibre worksheet."],
    ["find", "role", "button", "click", "--name", "Add port", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-port-row]').length === 1", "10000"],
    ["fill", "default", "input[id$=\"-telecom-port-0-id\"]", "P-01"],
    ["fill", "default", "input[id$=\"-telecom-port-0-device\"]", "SW-SYN-1"],
    ["fill", "default", "input[id$=\"-telecom-port-0-source\"]", "Synthetic port schedule row 1"],
    ["find", "role", "button", "click", "--name", "Add port", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-port-row]').length === 2", "10000"],
    ["fill", "default", "input[id$=\"-telecom-port-1-id\"]", "P-02"],
    ["fill", "default", "input[id$=\"-telecom-port-1-device\"]", "SW-SYN-2"],
    ["fill", "default", "input[id$=\"-telecom-port-1-source\"]", "Synthetic port schedule row 2"],
    ["find", "role", "button", "click", "--name", "Add fibre", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-fibre-row]').length === 1", "10000"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-id\"]", "F-01"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-from\"]", "P-01"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-to\"]", "P-02"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-length\"]", "2.5"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-length-source\"]", "Synthetic route table row 1"],
    ["fill", "default", "input[id$=\"-telecom-fibre-0-source\"]", "Synthetic fibre register row 1"],
    ["eval", "default", "(()=>{const b=[...document.querySelectorAll('[data-electrical-telecom] button')].find(x=>x.innerText.trim()==='Add splice');if(!b)throw Error('Add splice button is missing');b.scrollIntoView({block:'center'});return true})()"],
    ["find", "role", "button", "click", "--name", "Add splice", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-splice-row]').length === 1", "10000"],
    ["fill", "default", "input[id$=\"-telecom-splice-0-id\"]", "S-01"],
    ["fill", "default", "input[id$=\"-telecom-splice-0-fibre\"]", "F-01"],
    ["fill", "default", "input[id$=\"-telecom-splice-0-source\"]", "Synthetic splice schedule row 1"],
    ["eval", "default", "(()=>{const b=[...document.querySelectorAll('[data-electrical-telecom] button')].find(x=>x.innerText.trim()==='Add splice');if(!b)throw Error('Add splice button is missing');b.scrollIntoView({block:'center'});return true})()"],
    ["find", "role", "button", "click", "--name", "Add splice", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-splice-row]').length === 2", "10000"],
    ["fill", "default", "input[id$=\"-telecom-splice-1-id\"]", "S-02"],
    ["fill", "default", "input[id$=\"-telecom-splice-1-fibre\"]", "F-01"],
    ["fill", "default", "input[id$=\"-telecom-splice-1-source\"]", "Synthetic splice schedule row 2"],
    ["fill", "default", "input[id$=\"-telecom-loss-km-value\"]", "0.2"],
    ["fill", "default", "input[id$=\"-telecom-loss-km-ref\"]", "Synthetic loss table per km"],
    ["fill", "default", "input[id$=\"-telecom-loss-splice-value\"]", "0.05"],
    ["fill", "default", "input[id$=\"-telecom-loss-splice-ref\"]", "Synthetic loss table per splice"],
    ["eval", "default", "document.querySelector('[data-electrical-telecom]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "01-typed-telecom-records.png"],
    ["fill", "default", "[data-telecom-import] textarea", "recordType,recordId,deviceId,fromPortId,toPortId,fibreId,lengthKm\nport,P-03,SW-SYN-3,,,,\nfibre,F-02,,P-02,P-03,,2.5\nsplice,S-03,,,,F-02,"],
    ["find", "role", "button", "click", "--name", "Import telecommunications rows", "--exact"],
    ["wait", "default", "document.querySelector('[data-telecom-import-status]')?.dataset.telecomImportStatus === 'imported' && document.querySelectorAll('[data-electrical-telecom-port-row]').length === 3 && document.querySelectorAll('[data-electrical-telecom-fibre-row]').length === 2 && document.querySelectorAll('[data-electrical-telecom-splice-row]').length === 3", "20000"],
    ["assert", "default", "[...document.querySelectorAll('[data-electrical-telecom-port-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 2') && [...document.querySelectorAll('[data-electrical-telecom-fibre-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 3') && [...document.querySelectorAll('[data-electrical-telecom-splice-row] input')].some(i=>i.value==='Imported from pasted CSV 1, line 4')", "CSV records keep their physical line references."],
    ["eval", "default", "document.querySelector('[data-electrical-telecom]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "02-telecom-csv-imported.png"],
    ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
    ["wait", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"telecom\"]');const t=s?.innerText||'';return !!s&&t.includes('0.6 dB')&&t.includes('0.55 dB')&&t.includes('Status: draft, unverified.')})()", "20000"],
    ["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"telecom\"]');const t=s?.innerText||'';return !!s&&s.querySelectorAll('[data-electrical-telecom-ports-result] tbody tr').length===3&&s.querySelectorAll('[data-electrical-telecom-fibres-result] tbody tr').length===2&&s.querySelectorAll('[data-electrical-telecom-splices-result] tbody tr').length===3&&t.includes('2.5 km x 0.2 dB/km + 2 listed splices x 0.05 dB/splice = 0.6 dB')&&t.includes('2.5 km x 0.2 dB/km + 1 listed splice x 0.05 dB/splice = 0.55 dB')&&t.includes('Imported from pasted CSV 1, line 3')&&t.includes('Synthetic loss table per km')&&t.includes('Synthetic loss table per splice')})()", "The calculated budgets show supplied operands, splice counts, and all record sources."],
    ["eval", "default", "(()=>{const r=document.querySelector('[data-electrical-telecom-fibres-result]')?.getBoundingClientRect();if(!r||r.left<0||r.right>innerWidth)throw Error('Fibre result region leaves the viewport');if(document.documentElement.scrollWidth>innerWidth)throw Error('Page has horizontal overflow');return {left:r.left,right:r.right,width:r.width,viewport:innerWidth}})()"],
    ["eval", "default", "document.querySelector('[data-electrical-telecom-fibres-result]')?.scrollIntoView({block:'center'})"],
    ["assert", "default", "(()=>{const b=document.querySelector('.industry-workbench-body').getBoundingClientRect();const r=document.querySelector('[data-electrical-telecom-fibres-result]');const x=r.getBoundingClientRect();return x.left>=b.left-1&&x.right<=b.right+1&&r.scrollWidth<=r.clientWidth+1})()", "The fibre results region stays inside the worksheet content width and shows every column without horizontal scrolling."],
    ["eval", "default", "(()=>{const r=document.querySelector('[data-electrical-telecom-fibres-result]');r.scrollLeft=r.scrollWidth;return {scrollLeft:r.scrollLeft,max:r.scrollWidth-r.clientWidth}})()"],
    ["screenshot", "default", "03-calculated-loss-budgets.png"],
    ["wait", "default", "[...document.querySelectorAll('[role=status]')].some(e=>e.innerText.includes('Draft inputs saved on this device for this project.'))", "30000"],
    ["navigate", "default", `http://127.0.0.1:${previewPort}/`],
    ["wait", "default", "!!document.querySelector('[data-hydration-status=ready]')", "60000"],
    ["click-selector", "default", "nav.workflow-nav .workflow-main-tabs button:nth-child(5)"],
    ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
    ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
    ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
    ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]') && document.querySelector('input[id$=\"-telecom-fibre-1-source\"]')?.value === 'Imported from pasted CSV 1, line 3'", "30000"],
    ["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"telecom\"]');const v=document.querySelector('input[id$=\"-telecom-loss-splice-value\"]');return !!s&&!!v&&v.value==='0.05'&&document.querySelector('input[id$=\"-telecom-port-2-source\"]')?.value==='Imported from pasted CSV 1, line 2'&&document.querySelector('input[id$=\"-telecom-splice-2-source\"]')?.value==='Imported from pasted CSV 1, line 4'&&s.innerText.includes('0.6 dB')&&s.innerText.includes('0.55 dB')})()", "Manual and imported telecom records, sources, inputs, and results survive a real page reload."],
    ["eval", "default", "(()=>{const r=document.querySelector('[data-electrical-telecom-fibres-result]');r.scrollLeft=r.scrollWidth;return {scrollLeft:r.scrollLeft,max:r.scrollWidth-r.clientWidth}})()"],
    ["eval", "default", "document.querySelector('[data-electrical-telecom-fibres-result]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "04-reloaded-telecom-draft.png"],
    ["find", "role", "button", "click", "--name", "Add splice", "--exact"],
    ["wait", "default", "document.querySelectorAll('[data-electrical-telecom-splice-row]').length === 4", "10000"],
    ["fill", "default", "input[id$=\"-telecom-splice-3-id\"]", "S-01"],
    ["fill", "default", "input[id$=\"-telecom-splice-3-fibre\"]", "F-01"],
    ["fill", "default", "input[id$=\"-telecom-splice-3-source\"]", "Synthetic duplicate splice record"],
    ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
    ["wait", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"telecom\"]');return !!s&&s.innerText.includes('Splice S-01 appears more than once')})()", "20000"],
    ["assert", "default", "(()=>{const s=document.querySelector('[data-electrical-section=\"telecom\"]');const rows=[...(s?.querySelectorAll('[data-electrical-telecom-fibres-result] tbody tr')||[])];const a=rows.find(r=>r.cells[0].innerText.trim()==='F-01');const b=rows.find(r=>r.cells[0].innerText.trim()==='F-02');return !!a&&!!b&&a.cells[4].innerText.includes('Not calculated')&&b.cells[4].innerText.includes('0.55 dB')&&s.innerText.includes('Splice S-01 appears more than once')})()", "Duplicate splices are reported and withhold only the ambiguous fibre budget."],
    ["eval", "default", "(()=>{const r=document.querySelector('[data-electrical-telecom-fibres-result]');r.scrollLeft=r.scrollWidth;return {scrollLeft:r.scrollLeft,max:r.scrollWidth-r.clientWidth}})()"],
    ["eval", "default", "document.querySelector('[data-electrical-telecom-fibres-result]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "05-duplicate-splice-finding.png"],
    ["errors"],
    ["dispose", "default"],
  );
  return ops;
}

for (const viewport of viewports) {
  for (const mode of ["red", "green"]) {
    const operations = mode === "red" ? redScenario(viewport) : greenScenario(viewport);
    const file = resolve(root, packagePath, `${viewport.name}-${mode}-${suffix}.scenario.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(operations, null, 2) + "\n", "ascii");
    console.log(`${mode} ${viewport.name}: ${operations.length} operations -> ${file}`);
  }
}
