import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../../..');
const expectRed = process.argv.includes('--expect-red');
const originArg = process.argv.indexOf('--origin');
const origin = originArg >= 0 ? process.argv[originArg + 1] : '';
if (!origin || !/^http:\/\/127\.0\.0\.1:\d+\/$/.test(origin)) throw Error('Use --origin http://127.0.0.1:<port>/');
const host = hostname().trim().split('.')[0].toLowerCase();
if (!['dans1', 'daniel', 'daniels'].includes(host)) throw Error(`No authorized local raw-CDP host for ${host}`);
const mode = expectRed ? 'expect-red' : 'green';
const runner = join(repoRoot, 'scripts', 'fast-cdp.mjs');
const cdpEndpoint = join(repoRoot, '.temp', 'w39-c-cdp-endpoint.txt');
const h0 = '1d2f3f206c19804a03dfc793bb7f88b2cff4be60';
const baseline = '26b8dbfc88196b463cce81ee26c2c6589577c8c1';
const pointerGuard = "Element.prototype.requestPointerLock=function(){return Promise.reject(new DOMException('Pointer lock disabled for automated proof','NotSupportedError'));};";
const circuits = [
  { id: 'RANGE', phase: '3-phase', kw: '7.2', description: 'Electric range' },
  { id: 'LIGHTS-1', phase: 'L1', kw: '1.8', description: 'Lighting north' },
  { id: 'LIGHTS-2', phase: 'L2', kw: '1.2', description: 'Lighting south' },
  { id: 'OUTLETS-1', phase: 'L3', kw: '2.4', description: 'General outlets' },
  { id: 'PUMP-1', phase: 'L1', kw: '1.1', description: 'Water pump' },
  { id: 'SIGN-1', phase: 'L2', kw: '0.8', description: 'Entry sign' },
];
const seedExpression = `(()=>{
  const job=JSON.parse(localStorage.getItem('xray:fencing-job:v2')||'null');
  if(!job?.id) throw Error('Synthetic project is not saved yet');
  if(job.name!=='Synthetic Electrical Demo') throw Error('Synthetic project rename was not saved');
  const op=(value,sourceReference)=>({value:String(value),sourceReference});
  const blank=()=>op('','');
  const circuits=${JSON.stringify(circuits)};
  const form={
    voltageRuns:[{circuitId:'RANGE',nominalVoltageV:op('400','synthetic supply note'),loadCurrentA:op('10','synthetic current calc'),routeLengthM:op('20','synthetic route measurement'),cableMvPerAmpM:op('1.2','synthetic cable data'),maxDropPercent:op('4','synthetic project limit'),powerFactor:blank()}],
    loads:circuits.map((c,i)=>({circuitId:c.id,boardId:'SB-2',phase:c.phase,connectedKw:op(c.kw,'synthetic load schedule, row '+(i+1)),diversityFactor:op(i===0?'0.9':'0.8','synthetic demand note, row '+(i+1))})),
    boards:[
      {boardId:'MB-1',totalWays:'12',sourceReference:'synthetic board schedule',phaseBalanceThreshold:blank(),feedType:'supply',feedFromBoardId:'',feedDiversityFactor:blank(),incomingSubmainDropV:blank()},
      {boardId:'SB-2',totalWays:'6',sourceReference:'synthetic sub-board schedule',phaseBalanceThreshold:blank(),feedType:'board',feedFromBoardId:'MB-1',feedDiversityFactor:op('0.8','synthetic demand note'),incomingSubmainDropV:op('1.25','synthetic submain calc')}
    ],
    assignments:circuits.map((c,i)=>({boardId:'SB-2',circuitId:c.id,wayNumber:String(i+1),phase:i===0?'L1':c.phase,deviceId:'CB-'+(i+1),equipmentRatingA:op(i===0?'32':'20','synthetic equipment list'),equipmentRevision:'A',sourceReference:'synthetic board schedule, way '+(i+1)})),
    fixtureTypes:[],rooms:[],protectionCircuits:[],protectionDevices:[],earthingCircuits:[],electrodes:[],requiredBonds:[],recordedBonds:[],testRequirements:[],testResults:[],testInstruments:[],energyInverters:[],energyStrings:[],energyBatteries:[],energyChargers:[],
    identityCircuits:circuits.map((c,i)=>({circuitId:c.id,boardId:'SB-2',description:c.description,sourceReference:'synthetic single-line record, row '+(i+1)})),
    identityDocuments:[],identityReferences:[],containmentRoutes:[],containmentSegments:[],chargerSupplyKw:blank(),chargerSimultaneity:blank(),calculated:false
  };
  const key='xray.industry-drafts.v1:'+job.id;
  localStorage.setItem(key,JSON.stringify({format:'xray.industry-drafts/1',projectId:job.id,revision:1,drafts:{electrical:{revision:1,form}}}));
  localStorage.setItem('xray:industry-worksheet:v1',JSON.stringify({industry:'electrical',open:true}));
  window.__walk39ElectricalProjectId=job.id;
  return {projectId:job.id,projectName:job.name,draftRevision:1,boardCount:form.boards.length,circuitCount:form.loads.length,calculated:form.calculated};
})()`;
const instrumentation = `(()=>{
  window.__electricalProofDownloads=[];
  const nativeCreate=URL.createObjectURL.bind(URL);
  URL.createObjectURL=function(blob){const url=nativeCreate(blob);const item={url,filename:'',mime:blob.type,bytes:blob.size,text:null,intercepted:false};window.__electricalProofDownloads.push(item);void blob.text().then(text=>item.text=text);return url;};
  const nativeAnchorClick=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){const item=window.__electricalProofDownloads.find(entry=>entry.url===this.href);if(item){item.filename=this.download;item.intercepted=true;return;}return nativeAnchorClick.call(this);};
  window.__electricalProofPrintCount=0;
  window.print=()=>{window.__electricalProofPrintCount+=1;};
  return true;
})()`;
function appendSetup(ops, name, width, height, targetOrigin) {
  ops.push(['expect-cancelled-fetch',origin+'api/pricing-research',2,'Supplier availability is a read-only GET; component cleanup aborts its status probe. Allow at most two exact GET cancellations in this viewport. No search POST is invoked and no price or project data changes.']);
  ops.push(['context', name]);
  ops.push(['viewport', name, String(width), String(height)]);
  ops.push(['init-script', name, pointerGuard]);
  ops.push(['navigate', name, targetOrigin]);
  ops.push(['wait', name, `!!document.querySelector('[data-hydration-status="ready"]')`, 120000]);
ops.push(['click-selector',name,"[aria-label=\"Project name: Untitled project. Click to rename.\"]"]);
  ops.push(['wait', name, `!!document.querySelector('section.project-details input')`, 30000]);
  ops.push(['fill', name, 'section.project-details input', 'Synthetic Electrical Demo']);
ops.push(['click-selector',name,"section.project-details form button:first-of-type"]);
  ops.push(['wait', name, `[...document.querySelectorAll('.project-details [role="status"]')].some(node=>node.textContent.includes('Project name saved on this device'))`, 30000]);
ops.push(['click-selector',name,"dialog[aria-label=\"Project\"] button[aria-label=\"Close Project\"]"]);
  ops.push(['wait', name, `!document.querySelector('dialog[open]')`, 30000]);
  ops.push(['eval', name, seedExpression]);

ops.push(['click-selector',name,"nav[aria-label=\"Main workflow\"] .workflow-main-tabs button:nth-of-type(5)"]);
  ops.push(['wait', name, `document.querySelector('[data-draft-industry="electrical"]')?.dataset.draftSave==='saved' && document.querySelector('select[aria-label="Industry worksheet"]')?.value==='electrical'`, 60000]);
ops.push(['click-selector',name,"form[data-electrical-worksheet] button[type=\"submit\"]"]);
  ops.push(['wait', name, `document.querySelector('[data-draft-industry="electrical"]')?.dataset.draftSave==='saved' && !!document.querySelector('[data-electrical-result="true"]')`, 60000]);
}
function greenOperations() {
  const ops=[];
  const views=[['desktop-1280x800',1280,800],['tablet-834x1112',834,1112]];
  for(const [name,width,height] of views){
    appendSetup(ops,name,width,height,origin);
    ops.push(['assert',name,`document.querySelector('[data-electrical-summary-export]')!==null`,'Calculated worksheet exposes its electrical summary and export controls']);
    ops.push(['eval',name,`(()=>{const s=document.querySelector('[data-electrical-summary-export]');s.scrollIntoView({block:'start'});const box=s.getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight},summary:{top:Math.round(box.top),left:Math.round(box.left),width:Math.round(box.width)},horizontalOverflow:document.documentElement.scrollWidth>innerWidth,jobText:s.innerText.slice(0,2600)}})()`]);
    ops.push(['screenshot',name,`${name}/summary-overview.png`]);
    ops.push(['eval',name,`document.querySelector('[data-electrical-summary-export] [aria-label="Voltage-drop runs and sources"]').scrollIntoView({block:'start'});true`]);
    ops.push(['screenshot',name,`${name}/summary-voltage-sources.png`]);
  }
  const desktop='desktop-1280x800';
  ops.push(['eval',desktop,instrumentation]);
ops.push(['click-selector',desktop,"[data-electrical-summary-export] .electrical-summary-actions button:nth-of-type(1)"]);
  ops.push(['assert',desktop,`window.__electricalProofPrintCount===1 && !document.body.dataset.electricalSummaryPrinting`,'Print control calls the browser print path and releases its print-only body state']);
ops.push(['click-selector',desktop,"[data-electrical-summary-export] .electrical-summary-actions button:nth-of-type(2)"]);
  ops.push(['wait',desktop,`window.__electricalProofDownloads.some(x=>x.filename==='electrical-summary.html' && x.text!==null)`,30000]);
ops.push(['click-selector',desktop,"[data-electrical-summary-export] .electrical-summary-actions button:nth-of-type(3)"]);
  ops.push(['wait',desktop,`window.__electricalProofDownloads.some(x=>x.filename==='electrical-summary.csv' && x.text!==null)`,30000]);
ops.push(['click-selector',desktop,"[data-electrical-summary-export] .electrical-summary-actions button:nth-of-type(4)"]);
  ops.push(['wait',desktop,`window.__electricalProofDownloads.some(x=>x.filename==='electrical-summary.json' && x.text!==null)`,30000]);
  ops.push(['wait',desktop,`(()=>{const k='xray:export-log:v1:'+encodeURIComponent(window.__walk39ElectricalProjectId);const x=JSON.parse(localStorage.getItem(k)||'{"entries":[]}');return x.entries.filter(e=>e.kind.startsWith('electrical-summary-') && e.kind!=='electrical-summary-manifest').length===3})()`,30000]);
  ops.push(['eval',desktop,`(async()=>{const p=window.__electricalProofDownloads;const html=p.find(x=>x.filename==='electrical-summary.html');const csv=p.find(x=>x.filename==='electrical-summary.csv');const json=p.find(x=>x.filename==='electrical-summary.json');const summary=JSON.parse(json.text);const log=JSON.parse(localStorage.getItem('xray:export-log:v1:'+encodeURIComponent(window.__walk39ElectricalProjectId)));const digest=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');const byKind=Object.fromEntries(log.entries.map(e=>[e.kind,e]));const checks={htmlType:html.mime.startsWith('text/html'),csvType:csv.mime.startsWith('text/csv'),jsonType:json.mime.startsWith('application/json'),htmlA4Landscape:/@page\\s*\\{[^}]*size:\\s*A4 landscape/.test(html.text),htmlHasLimits:html.text.includes('a record of the figures typed on this worksheet, not a design or a compliance check'),csvAndJsonRowsMatch:csv.text.trim().split('\\r\\n').length-1===summary.csvRecords.length,csvHasDiagram:csv.text.includes('diagram-svg')&&csv.text.includes('<svg'),summaryHasSixCircuits:summary.circuits.length===6,summaryHasTwoBoards:summary.boards.length===2,summaryIncludesSource:csv.text.includes('synthetic load schedule, row 1'),summaryIncludesSubmain:csv.text.includes('synthetic submain calc'),summaryHasThreePhase:summary.phaseTotals.L1!==null&&summary.phaseTotals.L2!==null&&summary.phaseTotals.L3!==null,limitsExact:summary.limitsStatement==='a record of the figures typed on this worksheet, not a design or a compliance check',logHashesMatch:(await digest(html.text))===byKind['electrical-summary-html']?.sha256&&(await digest(csv.text))===byKind['electrical-summary-csv']?.sha256&&(await digest(json.text))===byKind['electrical-summary-json']?.sha256,logRevisionMatches:byKind['electrical-summary-html']?.revision===summary.draftRevision&&byKind['electrical-summary-csv']?.revision===summary.draftRevision&&byKind['electrical-summary-json']?.revision===summary.draftRevision};return {files:p.filter(x=>x.filename.startsWith('electrical-summary')).map(x=>({filename:x.filename,mime:x.mime,bytes:x.bytes,intercepted:x.intercepted})),checks,summary:{jobName:summary.jobName,draftRevision:summary.draftRevision,circuitCount:summary.circuits.length,boardCount:summary.boards.length,phaseTotals:summary.phaseTotals,voltageDropRun:summary.voltageDropRuns[0],diagram:summary.diagram.status,limitsStatement:summary.limitsStatement},exportLog:log.entries.filter(e=>e.kind.startsWith('electrical-summary-'))}})()`]);
  ops.push(['assert',desktop,`(()=>{const p=window.__electricalProofDownloads;const h=p.find(x=>x.filename==='electrical-summary.html');const c=p.find(x=>x.filename==='electrical-summary.csv');const j=p.find(x=>x.filename==='electrical-summary.json');return !!h&&!!c&&!!j&&h.text.includes('@page')&&h.text.includes('A4 landscape')&&c.text.includes('diagram-svg')&&j.text.includes('"circuits"')})()`,'HTML, CSV and JSON payloads are captured from the real export controls']);
ops.push(['click-selector',desktop,"nav[aria-label=\"Main workflow\"] button.workflow-checks"]);
  ops.push(['wait',desktop,`!![...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Evidence & exports')`,30000]);
ops.push(['click-selector',desktop,"nav[aria-label=\"Workspace tools\"] button:nth-of-type(2)"]);
  ops.push(['wait',desktop,`!!document.querySelector('[aria-label="Exports from this project"]')`,30000]);
  ops.push(['eval',desktop,`document.querySelector('.export-log').scrollIntoView({block:'start'});true`]);
  ops.push(['screenshot',desktop,'desktop-1280x800/export-log-current.png']);
ops.push(['click-selector',desktop,".proof-heading button"]);
  ops.push(['wait',desktop,`window.__electricalProofDownloads.some(x=>x.filename==='xray-evidence.json' && x.text!==null)`,30000]);
  ops.push(['assert',desktop,`(()=>{const p=window.__electricalProofDownloads.findLast(x=>x.filename==='xray-evidence.json');if(!p)return false;const m=JSON.parse(p.text);return m.handover?.electrical?.status==='draft-unverified'&&m.handover.electrical.summary?.jobName==='Synthetic Electrical Demo'&&m.handover.electrical.summary?.circuits?.length===6&&m.handover.electrical.draftRevision===m.handover.electrical.summary.draftRevision})()`,'Evidence manifest carries the saved electrical summary with its draft revision and unverified status']);
  ops.push(['wait',desktop,`(()=>{const k='xray:export-log:v1:'+encodeURIComponent(window.__walk39ElectricalProjectId);const x=JSON.parse(localStorage.getItem(k)||'{"entries":[]}');return x.entries.some(e=>e.kind==='electrical-summary-manifest')})()`,30000]);
ops.push(['click-selector',desktop,"nav[aria-label=\"Main workflow\"] .workflow-main-tabs button:nth-of-type(5)"]);
  ops.push(['wait',desktop,`!!document.querySelector('[data-electrical-worksheet] input[id$="-vd-0-length-value"]')`,30000]);
  ops.push(['fill',desktop,'[data-electrical-worksheet] input[id$="-vd-0-length-value"]','25']);
  ops.push(['wait',desktop,`document.querySelector('[data-draft-industry="electrical"]')?.dataset.draftSave==='saved' && JSON.parse(localStorage.getItem('xray.industry-drafts.v1:'+window.__walk39ElectricalProjectId)).drafts.electrical.revision===3`,30000]);
ops.push(['click-selector',desktop,"nav[aria-label=\"Main workflow\"] button.workflow-checks"]);
ops.push(['click-selector',desktop,"nav[aria-label=\"Workspace tools\"] button:nth-of-type(2)"]);
  ops.push(['wait',desktop,`document.querySelectorAll('[aria-label="Exports from this project"] li[data-export-state="out-of-date"]').length===4`,30000]);
  ops.push(['eval',desktop,`document.querySelector('.export-log').scrollIntoView({block:'start'});([...document.querySelectorAll('[aria-label="Exports from this project"] li')].map(x=>({text:x.innerText,state:x.dataset.exportState})))`]);
  ops.push(['screenshot',desktop,'desktop-1280x800/export-log-out-of-date.png']);
  ops.push(['assert',desktop,`[...document.querySelectorAll('[aria-label="Exports from this project"] li[data-export-state="out-of-date"]')].length===4`,'Electrical exports are marked out of date after the worksheet revision changes']);
  ops.push(['errors']);
  return ops;
}
function redOperations(name,width,height) {
  const ops=[];
  appendSetup(ops,name,width,height,origin);
  ops.push(['assert',name,`document.querySelector('[data-electrical-result="true"]')!==null`,'Baseline fixture calculates the electrical worksheet before the export check']);
  ops.push(['assert',name,`document.querySelector('[data-electrical-summary-export]')!==null`,'Electrical summary export exists in the baseline']);
  return ops;
}
async function runScenario(name, operations, commit, sourceClean = false) {
  const scenarioFile=join(scriptDir,`${name}.scenario.json`);
  const outputDir=join(scriptDir,name);
  await mkdir(outputDir,{recursive:true});
  await writeFile(scenarioFile,JSON.stringify({operations},null,2)+'\n');
  const args=[runner,'--endpoint-file',cdpEndpoint,'--scenario',scenarioFile,'--output',outputDir,'--origin',origin,'--execution-host',host,'--source-commit-sha',commit,'--source-tree-clean',String(sourceClean)];
  const result=spawnSync(process.execPath,args,{cwd:repoRoot,encoding:'utf8',windowsHide:true,timeout:180000,maxBuffer:12e6});
  await writeFile(join(scriptDir,`${name}.runner.stdout.log`),result.stdout??'');
  await writeFile(join(scriptDir,`${name}.runner.stderr.log`),result.stderr??'');
  if(result.error) throw result.error;
  const raw=JSON.parse(await readFile(join(outputDir,'browser-results.json'),'utf8'));
  return {result,raw,scenarioFile,outputDir,args};
}
if(!expectRed){
  const run=await runScenario('green',greenOperations(),h0,false);
  assert.equal(run.result.status,0,`green raw-CDP runner failed: ${run.result.stderr||run.result.stdout}`);
  assert.equal(run.raw.verdict,'PASS');
  assert.equal(run.raw.browserErrors.length,0);
  assert.equal(run.raw.completedOperations,run.raw.plannedOperations);
  assert.ok(run.raw.screenshots.length>=6,'expected summary and export-log captures at desktop and tablet');
  const report={mode:'green',host,origin,sourceCommitSha:h0,verdict:'PASS',runnerExitCode:run.result.status,plannedOperations:run.raw.plannedOperations,completedOperations:run.raw.completedOperations,screenshots:run.raw.screenshots,limitations:run.raw.limitations,scenarioSha256:run.raw.scenarioSha256};
  await writeFile(join(scriptDir,'green-harness.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}else{
  const results=[];
  for(const [name,width,height] of [['red-desktop-1280x800',1280,800],['red-tablet-834x1112',834,1112]]){
    const run=await runScenario(name,redOperations(name,width,height),baseline,false);
    assert.equal(run.raw.verdict,'FAIL',`${name}: expected a product failure on the pre-change baseline`);
    assert.equal(run.raw.error?.name,'ProductFailure');
    assert.match(run.raw.error?.message ?? '', /electrical summary export/i);
    assert.equal(run.raw.browserErrors.length,0,`${name}: baseline should have no browser errors before the expected product assertion`);
    assert.ok(run.raw.screenshots.some(s=>s.file.endsWith(`failure-op-${run.raw.completedOperations}-${name}.png`)),`${name}: expected failure screenshot`);
    results.push({name,baselineCommit:baseline,verdict:'EXPECTED_RED',rawVerdict:run.raw.verdict,error:run.raw.error,plannedOperations:run.raw.plannedOperations,completedOperations:run.raw.completedOperations,screenshots:run.raw.screenshots,scenarioSha256:run.raw.scenarioSha256});
  }
  const report={mode:'expect-red',host,baselineOrigin:origin,verdict:'PASS_EXPECTED_RED',runs:results};
  await writeFile(join(scriptDir,'red-harness-verification.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
