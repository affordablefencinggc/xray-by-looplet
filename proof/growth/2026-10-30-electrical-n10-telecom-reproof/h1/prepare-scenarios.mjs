import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const pkg = "proof/growth/2026-10-30-electrical-n10-telecom-reproof";
const source = "proof/growth/2026-10-27-electrical-telecom/h1/scenarios";
const skillRoot = process.env.MVA_SKILL_ROOT || "C:/Users/danie/.agents/skills/multi-view-audit";
const inject = readFileSync(resolve(skillRoot, "inject.js"), "utf8");
const previewPort = process.argv[2] || "8114";
const tag = process.argv[3] || "mva";
assert.match(previewPort, /^\d{4,5}$/);
assert.match(tag, /^[a-z0-9-]+$/);
const cases = [
  { name: "desktop-1280x800", viewport: "desktop-1280x800", mode: "red" },
  { name: "tablet-834x1112", viewport: "tablet-834x1112", mode: "red" },
  { name: "desktop-1280x800", viewport: "desktop-1280x800", mode: "green" },
  { name: "tablet-834x1112", viewport: "tablet-834x1112", mode: "green" },
];
for (const item of cases) {
  const oldName = item.viewport + "-" + item.mode + "-r10.scenario.json";
  const input = resolve(root, source, oldName);
  const output = resolve(root, pkg, "h1/scenarios", item.name + "-" + item.mode + "-n10-recheck-" + tag + ".scenario.json");
  assert.equal(existsSync(output), false, "Refusing to overwrite " + output);
  const scenario = JSON.parse(readFileSync(input, "utf8"));
  for (const operation of scenario) {
    for (let i = 0; i < operation.length; i++) {
      if (typeof operation[i] === "string") operation[i] = operation[i].replaceAll("8102", previewPort);
    }
  }
  if (item.mode === "green" && item.viewport === "desktop-1280x800") {
    const errorsAt = scenario.findIndex(operation => operation[0] === "errors");
    assert.ok(errorsAt >= 0, "Scenario has no final browser-error check.");
    const mvaOps = [
      ["eval", "default", inject],
      ["wait", "default", "(()=>{const f=document.querySelector('#__multi_view_audit iframe');const t=f?.contentDocument?.body?.innerText||'';return !!f&&f.contentDocument?.readyState==='complete'&&f.contentWindow?.innerWidth===390&&(!!f.contentDocument.querySelector('[data-electrical-telecom]')||t.includes('Read-Only Mode'))})()", "30000"],
      ["eval", "default", "(()=>{const f=document.querySelector('#__multi_view_audit iframe');const d=f?.contentDocument;if(!d)throw Error('MVA frame document is unavailable');const e=[...d.querySelectorAll('p,span,div')].find(x=>x.children.length===0&&x.textContent.includes('holds the session'));if(e)e.textContent='Editing tools stay closed in this window. Session reference redacted.';return {featureVisible:!!d.querySelector('[data-electrical-telecom]'),readOnly:d.body.innerText.includes('Read-Only Mode'),leaseReferenceRedacted:!!e}})()"],
      ["eval", "default", "window.__mva.moveTo(0,20);window.__mva.state()"],
      ["screenshot", "default", "06-mva-phone.png"],
      ["eval", "default", "window.__mva.tablet();window.__mva.state()"],
      ["wait", "default", "(()=>{const f=document.querySelector('#__multi_view_audit iframe');const t=f?.contentDocument?.body?.innerText||'';return window.__mva.state().device==='tablet'&&!!f&&f.contentWindow?.innerWidth===820&&(!!f.contentDocument.querySelector('[data-electrical-telecom]')||t.includes('Read-Only Mode'))})()", "30000"],
      ["screenshot", "default", "07-mva-tablet.png"],
      ["eval", "default", "window.__mva.close();!document.querySelector('#__multi_view_audit')"],
    ];
    scenario.splice(errorsAt, 0, ...mvaOps);
  }
  mkdirSync(dirname(output), { recursive: true });
  const asciiScenario = JSON.stringify(scenario, null, 2).replace(/[^\x00-\x7f]/g, char =>
    Array.from(char).map(unit => "\\u" + unit.charCodeAt(0).toString(16).padStart(4, "0")).join(""));
  writeFileSync(output, asciiScenario + "\n", "utf8");
}
console.log(JSON.stringify({ prepared: cases.length, previewPort, scenarioTag: tag, mvaScreenshots: "desktop green only: phone and tablet", package: pkg }, null, 2));
