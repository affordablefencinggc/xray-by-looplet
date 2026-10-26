import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const base = JSON.parse(readFileSync(resolve(root, "proof/growth/2026-10-27-electrical-containment/h1/explore/calibrate-route.scenario.json"), "utf8"));
const readyIndex = base.findIndex((op) => op[0] === "wait" && String(op[2]).includes("Measurement tools") && String(op[2]).includes("disabled"));
if (readyIndex < 0) throw new Error("calibration-ready wait missing");
const prelude = base.slice(0, readyIndex + 2);
const variants = [
  { name: "desktop-1280x800", width: 1280, height: 800, points: [[454, 528], [674, 528], [674, 730]] },
  { name: "tablet-834x1112", width: 834, height: 1112, points: [[268, 543], [570, 543], [570, 819]] },
];

function routeDrawingOps(spec) {
  const ops = [];
  if (spec.width !== 1280) {
    ops.push(["viewport", "default", String(spec.width), String(spec.height)]);
    ops.push(["wait", "default", "(()=>{const e=document.querySelector('[aria-label=\"Plan drawing canvas\"]');const r=e?.getBoundingClientRect();return !!r&&r.width>=800&&r.height>=500&&document.querySelector('[data-state=\"empty\"]')})()", "30000"]);
    ops.push(["eval", "default", "(()=>{const e=document.querySelector('[aria-label=\"Plan drawing canvas\"]');const r=e.getBoundingClientRect();return {canvas:{x:r.x,y:r.y,width:r.width,height:r.height},linework:document.querySelector('[data-state]')?.dataset.state}})()"]);
  }
  ops.push(
    ["click-selector", "default", "fieldset[aria-label=\"Measurement tools\"] button:first-of-type"],
  );
  for (const [x, y] of spec.points) {
    ops.push(["mouseDown", "default", String(x), String(y), "left"]);
    ops.push(["mouseUp", "default", String(x), String(y), "left"]);
  }
  ops.push(
    ["wait", "default", "!document.querySelector('fieldset[aria-label=\"Measurement tools\"] button:nth-last-of-type(2)')?.disabled", "10000"],
    ["click-selector", "default", "fieldset[aria-label=\"Measurement tools\"] button:nth-last-of-type(2)"],
    ["wait", "default", "(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');return !!j&&j.runs?.length===1&&j.runs[0].points?.length===3})()", "30000"],
    ["assert", "default", "(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');const r=j?.runs?.[0];const c=j?.calibrations?.find(x=>x.sheet===0);return !!r&&r.sourceRef?.documentId===j.activeDocumentId&&!!r.sourceRef?.sourceSha256&&!!c?.locked&&Number.isFinite(r.lengthM)&&Math.abs(r.lengthM-19.175502445)<0.2})()", "the measured route must use the active source and locked 10 m calibration"],
    ["screenshot", "default", "01-measured-plan-route.png"],
  );
  return ops;
}

function navToElectricalOps() {
  return [
    ["expect-cancelled-fetch", "http://127.0.0.1:8101/api/pricing-research", 4, "The optional pricing research status GET is aborted when its pane unmounts; no failed asset or search is exempted."],
    ["find", "role", "button", "click", "--name", "Estimate", "--exact"],
    ["wait", "default", "!!document.querySelector('details.industry-workbench')", "30000"],
    ["eval", "default", "(()=>{const d=document.querySelector('details.industry-workbench');if(d&&!d.open)d.querySelector(':scope > summary')?.click();return !!d?.open})()"],
    ["wait", "default", "!!document.querySelector('select[aria-label=\"Industry worksheet\"] option[value=electrical]')", "30000"],
    ["select", "default", "select[aria-label=\"Industry worksheet\"]", "electrical"],
    ["wait", "default", "!!document.querySelector('form[data-electrical-worksheet=\"true\"]')", "30000"],
  ];
}

function createOps(spec, red) {
  const ops = [...prelude, ...routeDrawingOps(spec), ...navToElectricalOps()];
  if (red) {
    ops.push(
      ["assert", "default", "(()=>{const j=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');return !!j&&j.runs?.length===1&&!document.querySelector('select[aria-label=\"Measured plan route\"]')&&!document.querySelector('[data-containment-plan-source]')})()", "baseline has a calibrated measured plan run but no electrical measured-route link"],
      ["eval", "default", "(()=>{const fs=[...document.querySelectorAll('form[data-electrical-worksheet=true] fieldset')].find(x=>x.querySelector(':scope > legend')?.innerText.includes('Containment routes'));fs?.scrollIntoView({block:'start'});return fs?.querySelector(':scope > legend')?.innerText||null})()"],
      ["screenshot", "default", "02-baseline-no-plan-link.png"],
      ["errors"],
      ["dispose", "default"],
    );
    return ops;
  }

  ops.push(
    ["assert", "default", "!!document.querySelector('select[aria-label=\"Measured plan route\"]')", "H0 exposes a measured plan route selector"],
    ["eval", "default", "(()=>{const s=document.querySelector('select[aria-label=\"Measured plan route\"]');const o=[...s.options].find(x=>x.value&& !x.disabled);if(!o)throw Error('No available measured plan route');const d=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');d.set.call(s,o.value);s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));return {value:s.value,label:o.textContent.trim()}})()"],
    ["click-selector", "default", "button"],
  );
  // Replace the generic click with an accessible name to avoid relying on a broad selector.
  ops[ops.length - 1] = ["find", "role", "button", "click", "--name", "Add measured plan route", "--exact"];
  ops.push(
    ["wait", "default", "!!document.querySelector('[data-containment-route-id]')&&!!document.querySelector('[data-containment-plan-source]')", "15000"],
    ["fill", "default", "input[id$=\"-cr-0-circuits\"]", "LIGHT-1"],
    ["fill", "default", "input[id$=\"-cr-0-area-value\"]", "500"],
    ["fill", "default", "input[id$=\"-cr-0-area-ref\"]", "Synthetic tray record, row 1"],
    ["fill", "default", "input[id$=\"-cr-0-fill-value\"]", "50"],
    ["fill", "default", "input[id$=\"-cr-0-fill-ref\"]", "Synthetic project input, row 1"],
    ["find", "role", "button", "click", "--name", "Add listed circuit", "--exact"],
    ["fill", "default", "input[id$=\"-ic-0-id\"]", "LIGHT-1"],
    ["key", "default", "Tab", 0],
    ["assert", "default", "(()=>{const e=document.querySelector('input[id$=\"-ic-0-id\"]');return e?.value==='LIGHT-1'&&document.activeElement?.id.endsWith('-ic-0-board')&&!document.querySelector('[data-circuit-rename-error]')})()", "the listed circuit id is committed before route calculation"],
    ["fill", "default", "input[id$=\"-ic-0-board\"]", "DB-1"],
    ["fill", "default", "input[id$=\"-ic-0-desc\"]", "Synthetic containment circuit"],
    ["fill", "default", "input[id$=\"-ic-0-ref\"]", "Synthetic circuit list row 1"],
    ["fill", "default", "input[id$=\"-ct-id\"]", "SYN-CABLE-DIA"],
    ["fill", "default", "input[id$=\"-ct-revision\"]", "A"],
    ["fill", "default", "input[id$=\"-ct-source\"]", "Synthetic cable schedule sheet 1"],
    ["find", "role", "button", "click", "--name", "Add cable diameter row", "--exact"],
    ["fill", "default", "input[id$=\"-ct-0-id\"]", "CABLE-A"],
    ["fill", "default", "input[id$=\"-ct-0-circuit\"]", "LIGHT-1"],
    ["fill", "default", "input[id$=\"-ct-0-count\"]", "2"],
    ["fill", "default", "input[id$=\"-ct-0-diameter-value\"]", "10"],
    ["fill", "default", "input[id$=\"-ct-0-diameter-ref\"]", "Synthetic cable schedule, row 1"],
    ["find", "role", "button", "click", "--name", "Add typed clearance", "--exact"],
    ["fill", "default", "input[id$=\"-clr-0-0-id\"]", "CL-1"],
    ["fill", "default", "input[id$=\"-clr-0-0-label\"]", "Synthetic beam clearance"],
    ["fill", "default", "input[id$=\"-clr-0-0-measured-value\"]", "100"],
    ["fill", "default", "input[id$=\"-clr-0-0-measured-ref\"]", "Synthetic plan note line 1"],
    ["fill", "default", "input[id$=\"-clr-0-0-required-value\"]", "75"],
    ["fill", "default", "input[id$=\"-clr-0-0-required-ref\"]", "Synthetic project note row 1"],
    ["assert", "default", "(()=>{const s=document.querySelector('[data-containment-plan-source]');const g=document.querySelector('[data-containment-plan-segments]');return !!s&&s.innerText.includes('Synthetic-Printed-Scale-Plan.pdf')&&g?.querySelectorAll('li').length===2})()", "the route editor keeps the synthetic drawing source and two recalculated segments"],
    ["eval", "default", "document.querySelector('[data-containment-route-id]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "02-supplied-containment-inputs.png"],
    ["find", "role", "button", "click", "--name", "Calculate electrical draft", "--exact"],
    ["wait", "default", "!!document.querySelector('[data-electrical-error]')||!!document.querySelector('[data-electrical-section=\"containment\"] [data-electrical-containment-fill]')&&!!document.querySelector('[data-electrical-section=\"containment\"] [data-electrical-containment-clearances]')", "20000"],
    ["assert", "default", "(()=>{const s=document.querySelector('[data-containment-plan-source]');const g=document.querySelector('[data-containment-plan-segments]');const section=document.querySelector('[data-electrical-section=\"containment\"]');const route=[...section.querySelectorAll('table')].find(t=>t.caption?.innerText.includes('Length of each containment route'))?.querySelector('tbody tr');const circuit=[...section.querySelectorAll('table')].find(t=>t.caption?.innerText.includes('Cable length for each circuit'))?.querySelector('tbody tr');const fill=section.querySelector('[data-electrical-containment-fill] tbody tr');const clear=section.querySelector('[data-electrical-containment-clearances] tbody tr');const segments=[...g.querySelectorAll('li')].map(li=>Number(li.innerText.match(/([0-9]+(?:\\.[0-9]+)?) m/)?.[1]));const routeLength=Number(route?.cells[4]?.innerText);const circuitLength=Number(circuit?.cells[2]?.innerText);const order=Number(circuit?.cells[3]?.innerText);const fillPercent=Number(fill?.cells[3]?.innerText);const within=fill?.cells[5]?.innerText;const clearance=clear?.cells[4]?.innerText;const pass=!!s&&s.innerText.includes('Synthetic-Printed-Scale-Plan.pdf')&&segments.length===2&&Math.abs(segments.reduce((a,b)=>a+b,0)-routeLength)<0.002&&routeLength>19&&routeLength<19.5&&Math.abs(routeLength-circuitLength)<0.001&&order===Math.ceil(routeLength)&&route?.innerText.includes('LIGHT-1')&&fillPercent===31.42&&within==='Yes'&&clearance==='Meets your stated requirement'&&!document.querySelector('[data-electrical-error]');return pass?{pass:true,routeLengthM:routeLength,segmentsM:segments,circuitLengthM:circuitLength,orderLengthM:order,fillPercent:fillPercent,withinMaximum:within,clearance:clearance}:false})()", "calculation must show two source-derived segments, route and circuit totals from those segments, rounded order length, 31.42 percent against supplied figures, and the stated clearance finding"],
    ["assert", "default", "(()=>{const field=[...document.querySelectorAll('label')].find(e=>e.innerText.includes('Usable internal area'));const fill=document.querySelector('[data-electrical-containment-fill]');const source=document.querySelector('[data-containment-plan-source]');return !!field&&field.innerText.includes('(mm2)')&&!!fill&&fill.innerText.includes('Cable area (mm2)')&&fill.innerText.includes('Usable area (mm2)')&&!!source&&source.innerText.includes('| sheet 1 |')&&!document.body.innerText.includes(String.fromCharCode(65533))})()", "containment labels render in readable ASCII without replacement glyphs"],
    ["eval", "default", "document.querySelector('[data-electrical-section=\"containment\"]')?.scrollIntoView({block:'center'})"],
    ["screenshot", "default", "03-calculated-containment-result.png"],
    ["errors"],
    ["dispose", "default"],
  );
  return ops;
}

for (const spec of variants) {
  for (const red of [true, false]) {
    const name = spec.name + (red ? "-red" : "-green") + "-r8";
    const output = resolve(root, "proof/growth/2026-10-27-electrical-containment/h1/scenarios", name + ".scenario.json");
    writeFileSync(output, JSON.stringify(createOps(spec, red), null, 2) + "\n", "utf8");
  }
}
