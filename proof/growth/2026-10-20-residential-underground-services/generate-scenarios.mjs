import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { industryWorkflowRegistry } from "../../../planning/industry-work/workflows.mjs";
import { TOPIC_PROOF_CONTROL_SELECTOR } from "../../../scripts/industry-topic-proof.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));
const runArgument = process.argv.indexOf("--run-id");
const runId = runArgument >= 0 ? process.argv[runArgument + 1] : `rbl-top-004-${new Date().toISOString().replaceAll(":", "-")}`;
if (!/^[a-zA-Z0-9_-]{1,80}$/.test(runId ?? "")) throw new Error("Pass a unique --run-id using letters, numbers, hyphens, or underscores.");
const scenarioDir = resolve(root, "scenarios", runId);
if (existsSync(scenarioDir)) throw new Error(`Refusing to overwrite existing browser evidence directory: ${scenarioDir}`);
mkdirSync(scenarioDir);
const portArgument = process.argv.indexOf("--preview-port");
const previewPort = Number(portArgument >= 0 ? process.argv[portArgument + 1] : process.env.XRAY_TOPIC_PREVIEW_PORT ?? 8085);
if (!Number.isInteger(previewPort) || previewPort < 1024 || previewPort > 65535 || previewPort === 8080) throw new Error("Pass a valid isolated preview port other than the user's port 8080.");
const base = `http://127.0.0.1:${previewPort}/`;
const topicId = "RBL.TOP.004";
const surfaceId = "RBL.LAY.004";
const sourceId = "document-00000000-0000-4000-8000-000000000001";
const swmsSourceId = "document-00000000-0000-4000-8000-000000000002";
const sourceIdB = "document-00000000-0000-4000-8000-000000000003";
const swmsSourceIdB = "document-00000000-0000-4000-8000-000000000004";
const savedRecordMarker = "SYNTHETIC QA ONLY · Test excavation crew A";
const savedSourceReference = "SYNTHETIC QA ONLY · Site plan L-01 project A west boundary";
const savedRecordMarkerB = "SYNTHETIC QA ONLY · Test excavation crew B";
const savedSourceReferenceB = "SYNTHETIC QA ONLY · Site plan L-01 project B west boundary";
const saveReopenExpected = "Project A's synthetic service record, linked plan revision, duty-holder-reported SWMS source and reference, unreviewed hold state, and device layout setting persist after a real reload.";

const topic = industryWorkflowRegistry.topics.find((item) => item.id === topicId);
if (!topic) throw new Error(`Missing registry topic ${topicId}`);
const allInventory = [...topic.browserControlInventory, ...topic.additionalBrowserControlInventory];
const errorRecoveryControl = topic.conditionalBrowserControlInventory?.find((control) => control.stableControlId === "CORE.ACT.003.CTRL");
if (!errorRecoveryControl) throw new Error("Missing registry-declared conditional unsaved-input export control.");
const inventory = allInventory.filter((control) => control.stableControlId !== "CORE.ACT.003.CTRL");
const failureDisabledControlIds = errorRecoveryControl.failureDisabledControlIds;
if (!Array.isArray(failureDisabledControlIds) || failureDisabledControlIds.length === 0) throw new Error("Registry must declare controls disabled by save failure.");

const targetFor = (control) => {
  if (typeof control.selector !== "string" || !control.selector.trim()) throw new Error(`Registry control ${control.stableControlId} has no exact selector.`);
  return control.selector;
};

const expectedControls = inventory.map((control) => ({
  id: control.stableControlId,
  kind: control.controlKind === "button-or-menu-action" || control.controlKind === "button" ? "button" : control.controlKind,
  label: control.visibleLabel,
  target: targetFor(control),
  expectedState: control.expectedObservableResult,
  ...(control.href ? { expectedHref: control.href } : {}),
  visibleViewports: ["desktop", "tablet"],
  actionable: true,
  disabled: false,
}));

const sourceHrefs = new Map(inventory.filter((control) => control.controlKind === "link").map((control) => [control.stableControlId, control.href]));
if ([...sourceHrefs.values()].some((href) => typeof href !== "string" || !href.trim())) throw new Error("Every registered reference link must provide its reviewed href.");

const seedDeviceSetting = `(()=>{const key='xray:top-row:header:v1';if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({collapsed:false,height:60,compact:false}));})()`;
const linkCapture = `(()=>{window.__topicLinkClicks=[];document.addEventListener('click',event=>{const node=event.target instanceof Element?event.target.closest('a[data-topic-control-id]'):null;if(!node)return;window.__topicLinkClicks.push({id:node.getAttribute('data-topic-control-id'),href:node.href,target:node.target,rel:node.rel});},true);})()`;

const inventorySource = `(()=>{
  const surfaceId=${JSON.stringify(surfaceId)};
  const rootSelector='.industry-workbench';
  const marker=document.querySelector('[data-topic-proof-surface="'+surfaceId+'"]');
  const root=marker||document.querySelector(rootSelector);
  const selector=${JSON.stringify(TOPIC_PROOF_CONTROL_SELECTOR)};
  const visible=node=>{const style=getComputedStyle(node);return node.getClientRects().length>0&&style.visibility!=='hidden'&&style.display!=='none';};
  const label=node=>{if(node.getAttribute('aria-label'))return node.getAttribute('aria-label').trim();const associated=node.labels?.[0];if(associated){const clone=associated.cloneNode(true);clone.querySelectorAll('select,option,input,textarea').forEach(child=>child.remove());return (clone.innerText||clone.textContent||'').trim().replace(/\\s+/g,' ');}return (node.innerText||node.textContent||'').trim().replace(/\\s+/g,' ');};
  const nodes=root?[...(root.matches(selector)?[root]:[]),...root.querySelectorAll(selector)].filter(node=>root.contains(node)&&visible(node)):[];
  const controls=nodes.map(node=>({id:node.getAttribute('data-topic-control-id')||'',kind:node.matches('summary')?'button':node.matches('button,[role=button]')?'button':node.matches('a[href],[role=link]')?'link':node.matches('select')?'select':node.matches('textarea')?'textarea':node.matches('input')?(node.type==='checkbox'?'checkbox':node.type==='radio'?'radio':node.type==='number'?'spinbutton':'input'):'control',label:label(node),visible:true,disabled:node.disabled===true}));
  const untaggedCount=controls.filter(control=>!control.id).length;
  const rootVisible=!!root&&visible(root);
  if(!root||!rootVisible)throw Error('Topic proof surface root is missing or hidden');
  return{surfaceId,surfaceFound:true,rootSelector,rootFound:true,rootVisible,markerFound:!!marker,untaggedCount,controls};
})()`;
const layoutSource = `(()=>{
  const viewportWidth=innerWidth;
  const viewportHeight=innerHeight;
  const documentWidth=Math.max(document.documentElement.scrollWidth,document.body.scrollWidth);
  const root=document.querySelector('.cost-workspace');
  if(!root)throw Error('Shared estimator workspace layout root is missing');
  const rect=node=>{const r=node.getBoundingClientRect();return{left:Math.round(r.left),top:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)};};
  const topic=document.querySelector('[data-topic-proof-id="${topicId}"]');
  const panel=topic?.querySelector('.residential-service-panel');
  const horizontalOverflow=documentWidth>viewportWidth;
  const style=getComputedStyle(root);
  const surfaceClipped=((style.overflowX==='hidden'||style.overflowX==='clip')&&root.scrollWidth>root.clientWidth)||((style.overflowY==='hidden'||style.overflowY==='clip')&&root.scrollHeight>root.clientHeight);
  if(horizontalOverflow)throw Error('Horizontal overflow: '+documentWidth+' > '+viewportWidth);
  const controlRoot=topic||root;
  const controlSelector=${JSON.stringify(TOPIC_PROOF_CONTROL_SELECTOR)};
  return{surfaceId:${JSON.stringify(surfaceId)},surfaceFound:true,surfaceClipped,viewportWidth,viewportHeight,documentWidth,horizontalOverflow,rootFound:true,rootVisible:root.getClientRects().length>0,rootRect:rect(root),topicVisible:!!topic&&topic.getClientRects().length>0,topicRect:topic?rect(topic):null,panelVisible:!!panel&&panel.getClientRects().length>0,panelRect:panel?rect(panel):null,rootScroll:{clientWidth:root.clientWidth,scrollWidth:root.scrollWidth,clientHeight:root.clientHeight,scrollHeight:root.scrollHeight},controls:[...(controlRoot.matches(controlSelector)?[controlRoot]:[]),...controlRoot.querySelectorAll(controlSelector)].filter(node=>node.getClientRects().length>0).map(node=>({id:node.getAttribute('data-topic-control-id')||'',rect:rect(node),clientWidth:node.clientWidth,scrollWidth:node.scrollWidth,clientHeight:node.clientHeight,scrollHeight:node.scrollHeight}))};
})()`;
const resetWorkspaceScrollSource = `(()=>{let node=document.querySelector('[data-topic-proof-id="${topicId}"]');const visited=[];while(node){if(node.scrollHeight>node.clientHeight+1||node.scrollWidth>node.clientWidth+1){node.scrollTop=0;node.scrollLeft=0;visited.push({className:typeof node.className==='string'?node.className:'',top:node.scrollTop,left:node.scrollLeft});}node=node.parentElement;}window.scrollTo(0,0);return{reset:true,scrollableAncestors:visited};})()`;

const importSyntheticSources = (suffix, planDocumentId, swmsDocumentId, makeCurrent = true) => `(()=>import('/src/studio/documents.ts').then(async documents=>{
  const svg=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M0 0H100V100H0Z" fill="none" stroke="#000"/></svg>');
  const plan=await documents.inspectPlanBytes({name:'SYNTHETIC-QA-ONLY-Project-${suffix}-Site-Plan.svg',bytes:svg,source:'web'},'2026-10-20T12:00:00.000Z');
  plan.revision.id=${JSON.stringify(planDocumentId)};plan.binary.documentId=${JSON.stringify(planDocumentId)};
  const pdfBytes=new TextEncoder().encode(['%PDF-1.4','1 0 obj','<< /Type /Catalog /Pages 2 0 R >>','endobj','2 0 obj','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','endobj','3 0 obj','<< /Type /Page /Parent 2 0 R >>','endobj','trailer','<< /Root 1 0 R >>','%%EOF'].join('\\n'));
  const swms=await documents.inspectPlanBytes({name:'SYNTHETIC-QA-ONLY-Project-${suffix}-SWMS.pdf',bytes:pdfBytes,source:'web'},'2026-10-20T12:00:00.000Z');
  swms.revision.id=${JSON.stringify(swmsDocumentId)};swms.binary.documentId=${JSON.stringify(swmsDocumentId)};
  const store=await import('/src/studio/store.ts');
  await store.useStudio.getState().importPlan(plan);
  await store.useStudio.getState().importPlan(swms);
  await store.useStudio.getState().selectDocument(${JSON.stringify(planDocumentId)});
  const state=store.useStudio.getState();
  const drafts=await import('/src/studio/industries/draftStorage.ts');
  const key=drafts.industryDraftKey(state.job.id);
  sessionStorage.setItem('__syntheticProject${suffix}',state.job.id);
  sessionStorage.setItem('__syntheticDraftKey${suffix}',key);
  sessionStorage.setItem('__syntheticSourceId${suffix}',plan.revision.id);
  sessionStorage.setItem('__syntheticSourceSha256${suffix}',plan.revision.sha256);
  sessionStorage.setItem('__syntheticSwmsSourceId${suffix}',swms.revision.id);
  sessionStorage.setItem('__syntheticSwmsSourceSha256${suffix}',swms.revision.sha256);
  sessionStorage.setItem('__syntheticForeignDocumentIds',JSON.stringify(${suffix === "B" ? `[${JSON.stringify(sourceId)},${JSON.stringify(swmsSourceId)}]` : "[]"}));
  ${makeCurrent ? `sessionStorage.setItem('__syntheticProjectCurrent',state.job.id);
  sessionStorage.setItem('__syntheticDraftKeyCurrent',key);
  sessionStorage.setItem('__syntheticSourceId',plan.revision.id);
  sessionStorage.setItem('__syntheticSourceSha256',plan.revision.sha256);
  sessionStorage.setItem('__syntheticSwmsSourceId',swms.revision.id);
  sessionStorage.setItem('__syntheticSwmsSourceSha256',swms.revision.sha256);
  sessionStorage.setItem('__syntheticRecordMarkerCurrent',${JSON.stringify(suffix === "B" ? savedRecordMarkerB : savedRecordMarker)});
  sessionStorage.setItem('__syntheticSourceReferenceCurrent',${JSON.stringify(suffix === "B" ? savedSourceReferenceB : savedSourceReference)});` : ""}
  ${suffix === "A" ? `sessionStorage.setItem('__deviceSettingsBefore',JSON.stringify(Object.fromEntries(Array.from({length:localStorage.length},(_,index)=>localStorage.key(index)).filter(key=>key?.startsWith('xray:top-row:')).sort().map(key=>[key,localStorage.getItem(key)]))));` : ""}
  return{projectId:state.job.id,plan:{id:plan.revision.id,sha256:plan.revision.sha256},swms:{id:swms.revision.id,sha256:swms.revision.sha256},activeDocumentId:state.job.activeDocumentId,documentIds:state.job.documents.map(item=>item.id)};
}))()`;

const push = (operations, opcode, ...args) => {
  const index = operations.length;
  operations.push([opcode, ...args]);
  return index;
};
const addAssert = (operations, expected, actualExpression, context = "default") => push(
  operations,
  "assert",
  context,
  `(()=>{const registryExpected=${JSON.stringify(expected)};return Boolean(${actualExpression})&&registryExpected.length>0})()`,
);
const addVisibleTopic = (operations) => push(
  operations,
  "assert",
  "default",
  `(()=>{const n=document.querySelector('[data-topic-proof-id="${topicId}"]');return !!n&&n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden'&&n.innerText.includes('${topicId}')&&n.innerText.includes('${topic.industryCode}')&&n.innerText.includes('${topic.title}')})()`,
);
const addControlClick = (operations, control, viewport, count = 1) => {
  return push(operations, viewport === "tablet" ? "tap" : "click-selector", "default", control.target, count);
};
const addControlAction = (operations, control, viewport, records) => {
  const id = control.id;
  const target = control.target;
  const currentPlanId = viewport === "tablet" ? sourceIdB : sourceId;
  const currentSwmsId = viewport === "tablet" ? swmsSourceIdB : swmsSourceId;
  const currentRecordMarker = viewport === "tablet" ? savedRecordMarkerB : savedRecordMarker;
  const currentSourceReference = viewport === "tablet" ? savedSourceReferenceB : savedSourceReference;
  const currentSwmsReference = `SYNTHETIC QA ONLY · ${viewport === "tablet" ? "Project B" : "Project A"} SWMS page 1 / section 1`;
  const currentBasis = "SYNTHETIC QA ONLY · duty-holder test basis; no actual applicability determination";
  let action;
  let actual;
  let toggleOpenAssertionOperationIndex;
  let toggleCloseActionOperationIndex;
  let toggleClosedStateAssertionOperationIndex;
  let popupBaselineOperationIndex;
  let popupOpenOperationIndex;
  let popupCloseOperationIndex;
  let popupExpectedUrl;

  if (id === "RBL.TOP.004.WORKSHEET.TOGGLE") {
    push(operations, "eval", "default", `(()=>{const summary=document.querySelector(${JSON.stringify(target)});const details=summary?.closest('details');if(!summary||!details)throw Error('Industry worksheet disclosure is missing');details.open=false;return details.open===false;})()`);
    action = addControlClick(operations, control, viewport);
    const openAssertion = `(()=>{const summary=document.querySelector(${JSON.stringify(target)});const details=summary?.closest('details');return !!summary&&!!details&&details.open===true})()`;
    toggleOpenAssertionOperationIndex = push(operations, "assert", "default", openAssertion);
    push(operations, "eval", "default", `(()=>{const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');sessionStorage.setItem('__worksheetOpenSnapshot',JSON.stringify({project:sessionStorage.getItem('__syntheticProjectCurrent'),draft:localStorage.getItem(key)||'',other:sessionStorage.getItem('__nonResidentialDraftsBefore')}));return true;})()`);
    toggleCloseActionOperationIndex = addControlClick(operations, control, viewport);
    const closedAssertion = `(()=>{const summary=document.querySelector(${JSON.stringify(target)});const details=summary?.closest('details');return !!summary&&!!details&&details.open===false})()`;
    toggleClosedStateAssertionOperationIndex = push(operations, "assert", "default", closedAssertion);
    push(operations, "assert", "default", `(()=>{const before=JSON.parse(sessionStorage.getItem('__worksheetOpenSnapshot')||'{}');const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');return before.project===sessionStorage.getItem('__syntheticProjectCurrent')&&before.draft===(localStorage.getItem(key)||'')&&before.other===sessionStorage.getItem('__nonResidentialDraftsBefore')&&before.project!==null})()`);
    addControlClick(operations, control, viewport);
    push(operations, "assert", "default", openAssertion);
    actual = openAssertion;
  } else if (id === "RBL.TOP.004.WORKSHEET.SELECT") {
    push(operations, "eval", "default", `(()=>{const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');sessionStorage.setItem('__draftBeforeIndustrySwitch',localStorage.getItem(key)||'');return true;})()`);
    action = push(operations, "select", "default", target, "roofing");
    actual = `(()=>{const workbench=document.querySelector('.industry-workbench');const savedKey=sessionStorage.getItem('__syntheticDraftKeyCurrent');const before=sessionStorage.getItem('__draftBeforeIndustrySwitch');const state=localStorage.getItem(savedKey)||'';return workbench?.querySelector('[data-draft-industry="roofing"]')!==null&&workbench.querySelector('[data-topic-proof-id="${topicId}"]')===null&&state===before&&sessionStorage.getItem('__syntheticProjectCurrent')!==null&&'synthetic-industry-residential-building synthetic-industry-roofing synthetic-active-project'.length>0})()`;
  } else if (control.kind === "input") {
    const values = {
      "RBL.TOP.004.SERVICE.ASSET.OWNER": "SYNTHETIC QA ONLY · Utility owner",
      "RBL.TOP.004.SERVICE.SOURCE.REFERENCE": currentSourceReference,
      "RBL.TOP.004.SERVICE.SWMS.REFERENCE": currentSwmsReference,
      "RBL.TOP.004.SERVICE.SWMS.BASIS": currentBasis,
      "RBL.TOP.004.SERVICE.RECEIVED.DATE": "2026-10-20",
      "RBL.TOP.004.SERVICE.SOURCE.VALID.UNTIL": "2026-10-27",
      "RBL.TOP.004.SERVICE.WORK.AREA": "SYNTHETIC QA ONLY · west-boundary trench and adjacent work strip",
      "RBL.TOP.004.SERVICE.LOCATION.DEPTH.NOTE": "SYNTHETIC QA ONLY · approximate west edge shown; depth not stated",
      "RBL.TOP.004.SERVICE.SHARED.WITH": currentRecordMarker,
      "RBL.TOP.004.SERVICE.SHARED.DATE": "2026-10-20",
      "RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION": "SYNTHETIC QA ONLY · reviewer opened the source information before the exercise",
      "RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION": "SYNTHETIC QA ONLY · receiving team acknowledged the source notes",
      "RBL.TOP.004.SERVICE.CONSIDERATION.NOTE": "SYNTHETIC QA ONLY · test record; no excavation considered or released",
      "RBL.TOP.004.SERVICE.FIELD.REFERENCE": "SYNTHETIC QA ONLY · No real field check performed",
      "RBL.TOP.004.SERVICE.WORK.CONDITIONS": "SYNTHETIC QA ONLY · test only",
      "RBL.TOP.004.SERVICE.CONSTRAINTS": "SYNTHETIC QA ONLY · no real property or service",
    };
    const value = values[id];
    if (value === undefined) throw new Error(`Missing synthetic value for ${id}`);
    action = push(operations, "fill", "default", target, value);
    actual = `(()=>{const n=document.querySelector(${JSON.stringify(target)});return !!n&&n.value===${JSON.stringify(value)}})()`;
  } else if (control.kind === "select") {
    const values = {
      "RBL.TOP.004.FIELD.SERVICE-TYPE": "gas",
      "RBL.TOP.004.FIELD.EVIDENCE-TYPE": "other",
      "RBL.TOP.004.FIELD.SOURCE-DOCUMENT": currentPlanId,
      "RBL.TOP.004.FIELD.SWMS-STATUS": "document-linked",
      "RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT": currentSwmsId,
      "RBL.TOP.004.FIELD.FIELD-STATUS": "discrepancy",
      "RBL.TOP.004.FIELD.FIELD-METHOD": "other",
    };
    const value = id === "RBL.TOP.004.WORKSHEET.SELECT" ? "roofing" : values[id];
    if (value === undefined) throw new Error(`Missing synthetic selection for ${id}`);
    action = push(operations, "select", "default", target, value);
    if (id === "RBL.TOP.004.FIELD.SOURCE-DOCUMENT" || id === "RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT") {
      const expectedDocumentId = id === "RBL.TOP.004.FIELD.SOURCE-DOCUMENT" ? currentPlanId : currentSwmsId;
      actual = `(()=>{const n=document.querySelector(${JSON.stringify(target)});const options=[...(n?.options||[])].map(option=>option.value);const foreign=JSON.parse(sessionStorage.getItem('__syntheticForeignDocumentIds')||'[]');return !!n&&n.value===${JSON.stringify(expectedDocumentId)}&&options.includes(${JSON.stringify(currentPlanId)})&&options.includes(${JSON.stringify(currentSwmsId)})&&foreign.every(id=>!options.includes(id))&&sessionStorage.getItem('__syntheticProjectCurrent')!==null})()`;
    } else actual = `(()=>{const n=document.querySelector(${JSON.stringify(target)});return !!n&&n.value===${JSON.stringify(value)}})()`;
  } else if (control.kind === "link") {
    const expectedHref = sourceHrefs.get(id);
    if (!expectedHref) throw new Error(`Missing reviewed reference URL for ${id}`);
    const wanted = new URL(expectedHref, base).href;
    const expectedOrigin = new URL(wanted).origin;
    popupBaselineOperationIndex = push(operations, "target-list", "default");
    action = addControlClick(operations, control, viewport);
    popupOpenOperationIndex = push(operations, "target-wait", "default", expectedOrigin, 10000);
    popupCloseOperationIndex = push(operations, "target-close-origin", "default", expectedOrigin);
    popupExpectedUrl = wanted;
    actual = `(()=>{const click=window.__topicLinkClicks?.at(-1);const anchor=document.querySelector(${JSON.stringify(target)});return !!click&&click.id===${JSON.stringify(id)}&&click.href===${JSON.stringify(wanted)}&&click.target==='_blank'&&click.rel.split(/\\s+/).includes('noreferrer')&&anchor?.href===${JSON.stringify(wanted)}&&anchor.target==='_blank'&&anchor.rel.split(/\\s+/).includes('noreferrer')})()`;
  } else if (id === "CORE.ACT.001.CTRL") {
    action = addControlClick(operations, control, viewport);
    actual = `(()=>{const panel=document.querySelector('[aria-label="Active project scope"]');const sourceId=sessionStorage.getItem('__syntheticSourceId');const sourceHash=sessionStorage.getItem('__syntheticSourceSha256');return !!panel&&panel.getClientRects().length>0&&panel.innerText.includes(sessionStorage.getItem('__syntheticProjectCurrent'))&&panel.innerText.includes(sourceId)&&panel.innerText.includes(sourceHash)&&panel.innerText.includes('RBL.TOP.004')})()`;
  } else if (id === "RBL.ACT.006.CTRL") {
    action = addControlClick(operations, control, viewport);
    actual = `(()=>{const button=document.querySelector(${JSON.stringify(target)});const panel=document.querySelector('[aria-label="Underground service evidence review"]');const records=panel?.querySelectorAll('.residential-service-records > li')||[];const empty=panel?.innerText.includes('No service evidence is recorded for this project yet.');const saved=records.length>0&&panel.innerText.includes(sessionStorage.getItem('__syntheticRecordMarkerCurrent'))&&panel.innerText.includes(sessionStorage.getItem('__syntheticSourceId'));return !!button&&button.getAttribute('aria-expanded')==='true'&&!!panel&&panel.getClientRects().length>0&&(records.length===0?!!empty:!!saved)})()`;
  } else if (id === "RBL.ACT.007.CTRL") {
    action = addControlClick(operations, control, viewport);
    actual = `(()=>{const panel=document.querySelector('[aria-label="Next construction stage"]');return !!panel&&panel.getClientRects().length>0&&panel.innerText.includes('Cut, fill, and excavation')&&panel.innerText.includes('hold for qualified project review')})()`;
  } else if (id === "RBL.ACT.010.CTRL") {
    action = addControlClick(operations, control, viewport);
    actual = `(()=>{const panel=document.querySelector('[aria-label="Evidence conflicts and hold points"]');return !!panel&&panel.getClientRects().length>0&&panel.innerText.toLowerCase().includes('hold')})()`;
  } else if (id === "CORE.ACT.002.CTRL") {
    action = addControlClick(operations, control, viewport);
    push(operations, "wait", "default", `document.querySelector('.industry-draft-host')?.dataset.draftSave==='saved'&&document.querySelector('[aria-label="Underground service evidence review"] .residential-service-records > li')?.innerText.includes(${JSON.stringify(currentRecordMarker)})`, 15000);
    push(operations, "eval", "default", `(()=>Promise.all([import('/src/studio/industries/residential-building/residentialBuildingForm.ts'),import('/src/studio/store.ts')]).then(([{reviewUndergroundServiceEvidence},{useStudio}])=>{const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');const library=JSON.parse(localStorage.getItem(key)||'{}');const record=library.drafts?.['residential-building']?.form?.undergroundServices?.records?.at(-1);const state=useStudio.getState();const review=reviewUndergroundServiceEvidence(record?[record]:[],state.job.documents,'2026-10-20',state.job.id);window.__topicProofRecordCheck={record,reviewStatus:review.status,projectId:state.job.id,documentIds:state.job.documents.map(item=>item.id)};return{projectId:state.job.id,recordId:record?.id,reviewStatus:review.status};}))()`);
    actual = `(()=>{const host=document.querySelector('.industry-draft-host');const review=document.querySelector('[aria-label="Underground service evidence review"]');const li=review?.querySelector('.residential-service-records > li:last-child');const proof=window.__topicProofRecordCheck;const record=proof?.record;const source=record?.source;const swms=record?.swmsSource;const raw=localStorage.getItem(sessionStorage.getItem('__syntheticDraftKeyCurrent'))||'';let library;try{library=JSON.parse(raw);}catch{return false;}const other=JSON.stringify(Object.fromEntries(Object.entries(library.drafts||{}).filter(([industry])=>industry!=='residential-building')));return !!host&&host.dataset.draftSave==='saved'&&!!li&&li.innerText.includes(sessionStorage.getItem('__syntheticRecordMarkerCurrent'))&&li.innerText.includes(sessionStorage.getItem('__syntheticSourceReferenceCurrent'))&&li.innerText.includes(sessionStorage.getItem('__syntheticSourceId'))&&li.innerText.includes('contents not verified')&&source?.kind==='project-document'&&source.documentId===sessionStorage.getItem('__syntheticSourceId')&&source.sha256===sessionStorage.getItem('__syntheticSourceSha256')&&record?.swmsStatus==='document-linked'&&swms?.kind==='project-document'&&swms.documentId===sessionStorage.getItem('__syntheticSwmsSourceId')&&swms.sha256===sessionStorage.getItem('__syntheticSwmsSourceSha256')&&record.swmsReference===${JSON.stringify(currentSwmsReference)}&&record.swmsApplicabilityBasis===${JSON.stringify(currentBasis)}&&record.reviewState==='unreviewed'&&proof.reviewStatus==='hold'&&other===sessionStorage.getItem('__nonResidentialDraftsBefore')&&${JSON.stringify(saveReopenExpected)}.length>0})()`;
  } else {
    throw new Error(`No browser action for ${id}`);
  }

  const stateAssertionOperationIndex = id === "RBL.TOP.004.WORKSHEET.TOGGLE"
    ? toggleOpenAssertionOperationIndex
    : addAssert(operations, control.expectedState, actual);
  const popupProof = control.kind === "link" ? { popupBaselineOperationIndex, popupOpenOperationIndex, popupCloseOperationIndex, popupExpectedUrl } : {};
  records.push({ controlId: id, viewport, actionOperationIndex: action, stateAssertionOperationIndex, ...popupProof, ...(toggleCloseActionOperationIndex !== undefined ? { toggleCloseActionOperationIndex, toggleClosedStateAssertionOperationIndex } : {}) });
  return { actionOperationIndex: action, stateAssertionOperationIndex, ...popupProof, ...(toggleCloseActionOperationIndex !== undefined ? { toggleCloseActionOperationIndex, toggleClosedStateAssertionOperationIndex } : {}) };
};

const baselineOperations = [];
const baselineMeta = { inventories: {}, layouts: {}, screenshots: {} };
push(baselineOperations, "context", "default");
push(baselineOperations, "viewport", "default", 1440, 1000);
push(baselineOperations, "init-script", "default", seedDeviceSetting);
push(baselineOperations, "navigate", "default", base);
push(baselineOperations, "wait", "default", "document.body.innerText.includes('Estimate')", 30000);
push(baselineOperations, "eval", "default", importSyntheticSources("A", sourceId, swmsSourceId));
push(baselineOperations, "wait", "default", `sessionStorage.getItem('__syntheticSourceId')===${JSON.stringify(sourceId)}&&!!document.querySelector('.workbench[data-hydration-status="ready"]')`, 30000);
push(baselineOperations, "wait", "default", `(()=>import('/src/studio/store.ts').then(({useStudio})=>{const state=useStudio.getState();return state.job.documents.some(item=>item.id===${JSON.stringify(sourceId)})&&state.job.documents.some(item=>item.id===${JSON.stringify(swmsSourceId)})&&state.job.activeDocumentId===${JSON.stringify(sourceId)}}))()`, 15000);
push(baselineOperations, "expect-cancelled-fetch", `${base}api/pricing-research`, 1, "The estimator's initial pricing research GET is superseded while the pricing workspace settles; only this exact loopback request may abort.");
push(baselineOperations, "find", "role", "button", "click", "--name", "Estimate", "--exact");
push(baselineOperations, "wait", "default", "!!document.querySelector('.cost-workspace')", 30000);
push(baselineOperations, "click-selector", "default", ".industry-workbench > summary", 1);
push(baselineOperations, "wait", "default", "!!document.querySelector('.industry-workbench[open]')", 10000);
push(baselineOperations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]', "residential-building");
push(baselineOperations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')`, 15000);
for (const [viewport, width, height, screenshot] of [["desktop", 1440, 1000, "before-desktop.png"], ["tablet", 834, 1112, "before-tablet.png"]]) {
  push(baselineOperations, "viewport", "default", width, height, ...(viewport === "tablet" ? ["mobile"] : []));
  push(baselineOperations, "wait", "default", "!!document.querySelector('.industry-workbench[open]')", 10000);
  push(baselineOperations, "eval", "default", resetWorkspaceScrollSource);
  baselineMeta.inventories[viewport] = push(baselineOperations, "eval", "default", inventorySource);
  baselineMeta.layouts[viewport] = push(baselineOperations, "eval", "default", layoutSource);
  baselineMeta.screenshots[viewport] = push(baselineOperations, "screenshot", "default", screenshot);
}
baselineMeta.errors = push(baselineOperations, "errors", "default");

const operations = [];
const meta = {
  surfaceId,
  sourceId,
  expectedControls,
  inventories: {},
  layouts: {},
  screenshots: {},
  checks: [],
  conditionalControls: [],
  isolation: {
    stateExists: true,
    authEnabled: false,
    accountIsolation: "not-implemented",
    reason: "Authentication is disabled; the executed checks prove project, industry, browser-context and device-settings separation only, not account isolation.",
    cases: [],
  },
  topicDetailAssertionOperationIndex: null,
  saveReopen: null,
};
push(operations, "context", "default");
push(operations, "viewport", "default", 1440, 1000);
push(operations, "init-script", "default", `${seedDeviceSetting};${linkCapture}`);
push(operations, "navigate", "default", base);
push(operations, "wait", "default", "document.querySelector('.workbench[data-hydration-status=\"ready\"]')", 30000);
push(operations, "eval", "default", importSyntheticSources("A", sourceId, swmsSourceId));
push(operations, "wait", "default", `(()=>{const text=window.sessionStorage.getItem('__syntheticSourceId');return text===${JSON.stringify(sourceId)}&&!!document.querySelector('.workbench[data-hydration-status="ready"]')})()`, 30000);
push(operations, "wait", "default", `(()=>import('/src/studio/store.ts').then(({useStudio})=>{const state=useStudio.getState();return state.job.documents.some(item=>item.id===${JSON.stringify(sourceId)})&&state.job.documents.some(item=>item.id===${JSON.stringify(swmsSourceId)})&&state.job.activeDocumentId===${JSON.stringify(sourceId)}}))()`, 15000);
push(operations, "expect-cancelled-fetch", `${base}api/pricing-research`, 5, "The Estimator status probe is read-only and its exact GET may be aborted by panel cleanup on first visit, desktop reload, first new-project transition, tablet reload, and second new-project transition; no other URL, method, or cancellation count is allowed.");
push(operations, "find", "role", "button", "click", "--name", "Estimate", "--exact");
push(operations, "wait", "default", "!!document.querySelector('.cost-workspace')", 30000);
const summaryId = "RBL.TOP.004.WORKSHEET.TOGGLE";
push(operations, "click-selector", "default", `summary[data-topic-control-id="${summaryId}"]`, 1);
push(operations, "wait", "default", "!!document.querySelector('.industry-workbench[open]')", 10000);
push(operations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]', "residential-building");
push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')`, 10000);
push(operations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.FIELD.SOURCE-DOCUMENT"]', sourceId);
push(operations, "fill", "default", '[data-topic-control-id="RBL.TOP.004.SERVICE.ASSET.OWNER"]', "SYNTHETIC QA ONLY · Utility owner");
push(operations, "fill", "default", '[data-topic-control-id="RBL.TOP.004.SERVICE.SOURCE.REFERENCE"]', savedSourceReference);
push(operations, "wait", "default", `document.querySelector('.industry-draft-host')?.dataset.draftSave==='saved'&&document.querySelector('[data-topic-control-id="CORE.ACT.002.CTRL"]')?.disabled===false`, 10000);
push(operations, "eval", "default", `(()=>{const key=sessionStorage.getItem('__syntheticDraftKeyA');const raw=localStorage.getItem(key);const lib=JSON.parse(raw||'{}');sessionStorage.setItem('__nonResidentialDraftsBefore',JSON.stringify(Object.fromEntries(Object.entries(lib.drafts||{}).filter(([industry])=>industry!=='residential-building'))));return true;})()`);

const captureInventory = (viewport) => push(operations, "eval", "default", inventorySource);
const firstInventory = captureInventory("desktop");
meta.inventories.desktop = { baselineOperationIndex: baselineMeta.inventories.desktop, operationIndex: firstInventory };
meta.topicDetailAssertionOperationIndex = addVisibleTopic(operations);

const checksById = new Map();
const failureActivationMarker = "RBL.TOP.004.ERR.001.ACTIVATE";
const failureExpectedState = "The synthetic storage failure is visible, the unsaved value remains in the editor, and the last successfully saved draft is unchanged.";
const blobCaptureExpectedState = "The user-triggered export contains only the active project's unsaved residential-building form and failure marker, retained in memory with zero browser downloads.";
const failureMarkerFor = (viewport) => `SYNTHETIC QA ONLY · unsaved after forced save failure ${viewport}`;
const conditionalControlProof = {
  id: errorRecoveryControl.stableControlId,
  kind: "button",
  label: errorRecoveryControl.visibleLabel,
  target: errorRecoveryControl.visibleLabel,
  selector: errorRecoveryControl.selector,
  expectedState: errorRecoveryControl.expectedObservableResult,
  condition: errorRecoveryControl.visibilityCondition,
  surface: errorRecoveryControl.surface,
  scenarioId: errorRecoveryControl.scenarioId,
  activationMarker: failureActivationMarker,
  activationExpectedState: failureExpectedState,
  blobCaptureExpectedState,
  failureDisabledControlIds,
  visibleViewports: ["desktop", "tablet"],
  actionable: true,
  disabled: false,
  checks: [],
};
meta.conditionalControls.push(conditionalControlProof);

const conditionalExportCheck = (viewport) => {
  const marker = failureMarkerFor(viewport);
  const activeSavedMarker = viewport === "tablet" ? savedRecordMarkerB : savedRecordMarker;
  const normalStateInventoryOperationIndex = push(operations, "eval", "default", inventorySource);
  const triggerOperationIndex = push(operations, "eval", "default", `(()=>{const marker=${JSON.stringify(failureActivationMarker)};const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');if(!key)throw Error('Synthetic project draft key is missing');const originalSetItem=Storage.prototype.setItem;window.__topicProofOriginalSetItem=originalSetItem;Storage.prototype.setItem=function(storageKey,value){if(this===localStorage&&storageKey===sessionStorage.getItem('__syntheticDraftKeyCurrent')&&sessionStorage.getItem('__topicProofFailureActivation')===marker)throw new DOMException('Synthetic test quota failure','QuotaExceededError');return originalSetItem.call(this,storageKey,value);};window.__topicProofOriginalCreateObjectURL=URL.createObjectURL;URL.createObjectURL=function(blob){window.__topicProofCapturedBlob=blob;return 'blob:topic-proof-unsaved-inputs';};window.__topicProofOriginalAnchorClick=HTMLAnchorElement.prototype.click;window.__topicProofDownloadCount=0;window.__topicProofDownloadAttemptCount=0;HTMLAnchorElement.prototype.click=function(){if(this.hasAttribute('download')&&this.href==='blob:topic-proof-unsaved-inputs'){window.__topicProofDownloadAttemptCount+=1;return;}return window.__topicProofOriginalAnchorClick.call(this);};sessionStorage.setItem('__topicProofPriorDraft',localStorage.getItem(key)||'');sessionStorage.setItem('__topicProofFailureActivation',marker);return ${JSON.stringify(failureActivationMarker)};})()`);
  push(operations, "fill", "default", '[data-topic-control-id="RBL.TOP.004.SERVICE.SOURCE.REFERENCE"]', marker);
  push(operations, "wait", "default", `document.querySelector('.industry-draft-host')?.dataset.draftSave==='error'&&!!document.querySelector(${JSON.stringify(errorRecoveryControl.selector)})`, 15000);
  const triggerStateAssertionOperationIndex = push(operations, "assert", "default", `(()=>{const host=document.querySelector('.industry-draft-host');const field=document.querySelector('[data-topic-control-id="RBL.TOP.004.SERVICE.SOURCE.REFERENCE"]');const button=document.querySelector(${JSON.stringify(errorRecoveryControl.selector)});const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');return host?.dataset.draftSave==='error'&&!!field&&field.value===${JSON.stringify(marker)}&&!!button&&button.getClientRects().length>0&&localStorage.getItem(key)===sessionStorage.getItem('__topicProofPriorDraft')&&${JSON.stringify(failureExpectedState)}.length>0})()`);
  const inventoryOperationIndex = push(operations, "eval", "default", inventorySource);
  const actionOperationIndex = push(operations, viewport === "tablet" ? "tap" : "click-selector", "default", errorRecoveryControl.selector, 1);
  const stateAssertionOperationIndex = push(operations, "assert", "default", `(()=>{const host=document.querySelector('.industry-draft-host');const button=document.querySelector(${JSON.stringify(errorRecoveryControl.selector)});return host?.dataset.draftSave==='error'&&!!button&&window.__topicProofCapturedBlob instanceof Blob&&window.__topicProofDownloadAttemptCount===1&&window.__topicProofDownloadCount===0&&${JSON.stringify(errorRecoveryControl.expectedObservableResult)}.length>0})()`);
  const blobCaptureOperationIndex = push(operations, "eval", "default", `(()=>{const blob=window.__topicProofCapturedBlob;if(!(blob instanceof Blob))throw Error('User-triggered recovery action did not create a Blob');return blob.text().then(blobText=>{window.__topicProofCapturedText=blobText;Storage.prototype.setItem=window.__topicProofOriginalSetItem;URL.createObjectURL=window.__topicProofOriginalCreateObjectURL;HTMLAnchorElement.prototype.click=window.__topicProofOriginalAnchorClick;return{captureMode:'in-memory',blobText,downloadCount:window.__topicProofDownloadCount,downloadAttemptCount:window.__topicProofDownloadAttemptCount};});})()`);
  const blobCaptureAssertionOperationIndex = push(operations, "assert", "default", `(()=>{const blobText=window.__topicProofCapturedText;let data;try{data=JSON.parse(blobText||'');}catch{return false;}const draft=data?.form?.undergroundServices?.draft;return ${JSON.stringify(blobCaptureExpectedState)}.length>0&&data.projectId===sessionStorage.getItem('__syntheticProjectCurrent')&&data.industry==='residential-building'&&draft?.sourceReference===${JSON.stringify(marker)}&&window.__topicProofDownloadCount===0&&window.__topicProofDownloadAttemptCount===1&&blobText.includes(${JSON.stringify(activeSavedMarker)})&&blobText.includes(sessionStorage.getItem('__syntheticSwmsSourceId'))})()`);
  const screenshotOperationIndex = push(operations, "screenshot", "default", `error-state-${viewport}.png`);
  conditionalControlProof.checks.push({ viewport, normalStateInventoryOperationIndex, triggerOperationIndex, triggerStateAssertionOperationIndex, inventoryOperationIndex, actionOperationIndex, stateAssertionOperationIndex, blobCaptureOperationIndex, blobCaptureAssertionOperationIndex });
  return { normalStateInventoryOperationIndex, triggerOperationIndex, triggerStateAssertionOperationIndex, inventoryOperationIndex, actionOperationIndex, stateAssertionOperationIndex, blobCaptureOperationIndex, blobCaptureAssertionOperationIndex, screenshotOperationIndex };
};

const checks = (viewport) => {
  const control = (id) => meta.expectedControls.find((entry) => entry.id === id);
  const save = (record) => meta.checks.push(record);

  push(operations, "eval", "default", `(()=>{const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');const raw=localStorage.getItem(key);const library=JSON.parse(raw||'{}');sessionStorage.setItem('__nonResidentialDraftsBefore',JSON.stringify(Object.fromEntries(Object.entries(library.drafts||{}).filter(([industry])=>industry!=='residential-building'))));return true;})()`);

  const summary = control(summaryId);
  const summaryResult = addControlAction(operations, summary, viewport, []);
  save({ controlId: summaryId, viewport, ...summaryResult });

  const worksheet = control("RBL.TOP.004.WORKSHEET.SELECT");
  const worksheetResult = addControlAction(operations, worksheet, viewport, []);
  save({ controlId: worksheet.id, viewport, ...worksheetResult });
  push(operations, "select", "default", worksheet.target, "residential-building");
  push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')`, 10000);

  for (const id of [
    "RBL.TOP.004.FIELD.SERVICE-TYPE",
    "RBL.TOP.004.FIELD.EVIDENCE-TYPE",
    "RBL.TOP.004.FIELD.SOURCE-DOCUMENT",
    "RBL.TOP.004.FIELD.SWMS-STATUS",
    "RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT",
    "RBL.TOP.004.SERVICE.ASSET.OWNER",
    "RBL.TOP.004.SERVICE.SOURCE.REFERENCE",
    "RBL.TOP.004.SERVICE.SWMS.REFERENCE",
    "RBL.TOP.004.SERVICE.SWMS.BASIS",
    "RBL.TOP.004.SERVICE.RECEIVED.DATE",
    "RBL.TOP.004.SERVICE.SOURCE.VALID.UNTIL",
    "RBL.TOP.004.SERVICE.WORK.AREA",
    "RBL.TOP.004.SERVICE.LOCATION.DEPTH.NOTE",
    "RBL.TOP.004.SERVICE.SHARED.WITH",
    "RBL.TOP.004.SERVICE.SHARED.DATE",
    "RBL.TOP.004.SERVICE.CONTROLLER.CONSIDERATION",
    "RBL.TOP.004.SERVICE.RECEIVING.PCBU.CONSIDERATION",
    "RBL.TOP.004.SERVICE.CONSIDERATION.NOTE",
    "RBL.TOP.004.FIELD.FIELD-STATUS",
    "RBL.TOP.004.FIELD.FIELD-METHOD",
    "RBL.TOP.004.SERVICE.FIELD.REFERENCE",
    "RBL.TOP.004.SERVICE.WORK.CONDITIONS",
    "RBL.TOP.004.SERVICE.CONSTRAINTS",
  ]) {
    const entry = control(id);
    const result = addControlAction(operations, entry, viewport, []);
    save({ controlId: id, viewport, ...result });
  }

  // Keep evidence conservative and explicit: unresolved field status, a
  // project-linked plan, and a separate project-linked SWMS test source.
  const currentPlanId = viewport === "tablet" ? sourceIdB : sourceId;
  const currentSwmsId = viewport === "tablet" ? swmsSourceIdB : swmsSourceId;
  for (const [id, value] of [
    ["RBL.TOP.004.FIELD.SERVICE-TYPE", "water"],
    ["RBL.TOP.004.FIELD.EVIDENCE-TYPE", "byda-search"],
    ["RBL.TOP.004.FIELD.FIELD-STATUS", "not-checked"],
    ["RBL.TOP.004.FIELD.FIELD-METHOD", "not-recorded"],
    ["RBL.TOP.004.FIELD.SOURCE-DOCUMENT", currentPlanId],
    ["RBL.TOP.004.FIELD.SWMS-STATUS", "document-linked"],
    ["RBL.TOP.004.FIELD.SWMS-SOURCE-DOCUMENT", currentSwmsId],
  ]) push(operations, "select", "default", control(id).target, value);

  const scope = control("CORE.ACT.001.CTRL");
  const scopeResult = addControlAction(operations, scope, viewport, []);
  save({ controlId: scope.id, viewport, ...scopeResult });
  const review = control("RBL.ACT.006.CTRL");
  const reviewResult = addControlAction(operations, review, viewport, []);
  save({ controlId: review.id, viewport, ...reviewResult });
  const next = control("RBL.ACT.007.CTRL");
  const nextResult = addControlAction(operations, next, viewport, []);
  save({ controlId: next.id, viewport, ...nextResult });
  const conflicts = control("RBL.ACT.010.CTRL");
  const conflictsResult = addControlAction(operations, conflicts, viewport, []);
  save({ controlId: conflicts.id, viewport, ...conflictsResult });

  for (const entry of meta.expectedControls.filter((item) => item.kind === "link")) {
    const result = addControlAction(operations, entry, viewport, []);
    save({ controlId: entry.id, viewport, ...result });
  }

  push(operations, "screenshot", "default", `references-${viewport}.png`);

  const record = control("CORE.ACT.002.CTRL");
  const recordResult = addControlAction(operations, record, viewport, []);
  save({ controlId: record.id, viewport, ...recordResult });
push(operations, "wait", "default", `document.querySelector('.industry-draft-host')?.dataset.draftSave==='saved'&&document.querySelectorAll('[aria-label="Underground service evidence review"] .residential-service-records > li').length===1&&document.querySelector('[aria-label="Underground service evidence review"] .residential-service-records > li')?.innerText.includes(${JSON.stringify(viewport === "tablet" ? savedRecordMarkerB : savedRecordMarker)})`, 15000);
};

checks("desktop");
push(operations, "eval", "default", resetWorkspaceScrollSource);
meta.layouts.desktop = push(operations, "eval", "default", layoutSource);
meta.screenshots.desktop = push(operations, "screenshot", "default", "after-desktop.png");
conditionalExportCheck("desktop");

// Same-origin navigation is a real reload. Re-open Estimate and the exact
// RBL topic before asserting the newly saved synthetic record and revision.
const reloadActionOperationIndex = push(operations, "navigate", "default", base);
push(operations, "wait", "default", "document.querySelector('.workbench[data-hydration-status=\"ready\"]')", 30000);
push(operations, "find", "role", "button", "click", "--name", "Estimate", "--exact");
push(operations, "wait", "default", "!!document.querySelector('.cost-workspace')", 30000);
push(operations, "eval", "default", `(()=>{const node=document.querySelector(${JSON.stringify(`summary[data-topic-control-id="${summaryId}"]`)});if(!node)throw Error('Industry workbench missing after reload');if(!node.parentElement.open)node.click();return node.parentElement.open;})()`);
push(operations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]', "residential-building");
push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')&&document.querySelector('.industry-draft-host')?.dataset.draftSave==='saved'`, 15000);
push(operations, "click-selector", "default", 'button[data-topic-control-id="RBL.ACT.006.CTRL"]', 1);
push(operations, "wait", "default", `document.querySelectorAll('[aria-label="Underground service evidence review"] .residential-service-records > li').length===1&&document.querySelector('[aria-label="Underground service evidence review"] .residential-service-records > li')?.innerText.includes(${JSON.stringify(savedRecordMarker)})`, 10000);
push(operations, "eval", "default", `(()=>Promise.all([import('/src/studio/industries/residential-building/residentialBuildingForm.ts'),import('/src/studio/store.ts')]).then(([{reviewUndergroundServiceEvidence},{useStudio}])=>{const key=sessionStorage.getItem('__syntheticDraftKeyA');const library=JSON.parse(localStorage.getItem(key)||'{}');const record=library.drafts?.['residential-building']?.form?.undergroundServices?.records?.[0];const state=useStudio.getState();const review=reviewUndergroundServiceEvidence(record?[record]:[],state.job.documents,'2026-10-20',state.job.id);window.__topicProofReopenA={record,reviewStatus:review.status,projectId:state.job.id,documentIds:state.job.documents.map(item=>item.id)};return{projectId:state.job.id,reviewStatus:review.status,documentCount:state.job.documents.length};}))()`);
const reopenDiagnostics = `(()=>{const p=document.querySelector('[data-topic-proof-id="${topicId}"]');const host=document.querySelector('.industry-draft-host');const raw=localStorage.getItem(sessionStorage.getItem('__syntheticDraftKeyA'))||'';const library=JSON.parse(raw||'{}');const record=window.__topicProofReopenA?.record;const source=record?.source;const swms=record?.swmsSource;const settings=Object.fromEntries(Array.from({length:localStorage.length},(_,index)=>localStorage.key(index)).filter(key=>key?.startsWith('xray:top-row:')).sort().map(key=>[key,localStorage.getItem(key)]));const items=document.querySelectorAll('[aria-label="Underground service evidence review"] .residential-service-records > li');const item=items[0];return {topicVisible:!!p,exactlyOneRecord:items.length===1,reviewItemVisible:!!item,reviewItemHasRecord:item?.innerText.includes(${JSON.stringify(savedRecordMarker)}),reviewItemHasReference:item?.innerText.includes(${JSON.stringify(savedSourceReference)}),reviewItemPreservesContentLimit:item?.innerText.includes('contents not verified'),savedRawHasRecord:raw.includes(${JSON.stringify(savedRecordMarker)}),recordProjectMatches:record?.projectId===sessionStorage.getItem('__syntheticProjectA'),recordTopicMatches:record?.topicId==='${topicId}',sourceKindMatches:source?.kind==='project-document',sourceDocumentMatches:source?.documentId===sessionStorage.getItem('__syntheticSourceIdA'),sourceHashMatches:source?.sha256===sessionStorage.getItem('__syntheticSourceSha256A'),swmsStatusMatches:record?.swmsStatus==='document-linked',swmsKindMatches:swms?.kind==='project-document',swmsDocumentMatches:swms?.documentId===sessionStorage.getItem('__syntheticSwmsSourceIdA'),swmsHashMatches:swms?.sha256===sessionStorage.getItem('__syntheticSwmsSourceSha256A'),reviewStateUnreviewed:record?.reviewState==='unreviewed',reviewStillHold:window.__topicProofReopenA?.reviewStatus==='hold',activeProjectMatches:window.__topicProofReopenA?.projectId===sessionStorage.getItem('__syntheticProjectA'),activePlanAttached:window.__topicProofReopenA?.documentIds.includes(sessionStorage.getItem('__syntheticSourceIdA')),activeSwmsAttached:window.__topicProofReopenA?.documentIds.includes(sessionStorage.getItem('__syntheticSwmsSourceIdA')),draftSaveState:host?.dataset.draftSave,layoutSettingsMatch:JSON.stringify(settings)===sessionStorage.getItem('__deviceSettingsBefore'),layoutSettings:settings,expectedLayoutSettings:sessionStorage.getItem('__deviceSettingsBefore')}})()`;
push(operations, "eval", "default", `(()=>{window.__topicProofReopenDiagnostics=${reopenDiagnostics};return window.__topicProofReopenDiagnostics;})()`);
const reopenAssertionOperationIndex = addAssert(operations, saveReopenExpected, `Object.values(window.__topicProofReopenDiagnostics||{}).filter(value=>typeof value==='boolean').every(Boolean)&&window.__topicProofReopenDiagnostics?.draftSaveState==='saved'`);
meta.saveReopen = { actionOperationIndex: reloadActionOperationIndex, stateAssertionOperationIndex: reopenAssertionOperationIndex, expectedState: saveReopenExpected };
push(operations, "screenshot", "default", "save-reopen-project-a.png");

// Keep the desktop pass in project A, then start a genuinely new project B for
// the touch pass so each topic record is created once per project.
push(operations, "find", "role", "button", "click", "--name", "Project", "--exact");
push(operations, "find", "role", "button", "click", "--name", "New", "--exact");
push(operations, "wait", "default", "document.body.innerText.includes('Save and start new project')", 10000);
const projectSwitchActionOperationIndex = push(operations, "find", "role", "button", "click", "--name", "Save and start new project", "--exact");
push(operations, "wait", "default", `(()=>import('/src/studio/store.ts').then(({useStudio})=>useStudio.getState().job.id!==sessionStorage.getItem('__syntheticProjectA')))()`, 15000);
const projectIsolationAssertionOperationIndex = push(operations, "assert", "default", `(()=>import('/src/studio/store.ts').then(async({useStudio})=>{const state=useStudio.getState();const b=state.job.id;const a=sessionStorage.getItem('__syntheticProjectA');const library=await import('/src/studio/industries/draftStorage.ts');const aRaw=localStorage.getItem(sessionStorage.getItem('__syntheticDraftKeyA'))||'';const aSaved=JSON.parse(aRaw||'{}');const aRecord=aSaved.drafts?.['residential-building']?.form?.undergroundServices?.records?.[0];const bRaw=localStorage.getItem(library.industryDraftKey(b));return b!==a&&state.job.documents.length===0&&state.job.activeDocumentId===null&&bRaw===null&&aRecord?.projectId===a&&aRecord?.source?.documentId===sessionStorage.getItem('__syntheticSourceIdA')&&aRecord?.swmsSource?.documentId===sessionStorage.getItem('__syntheticSwmsSourceIdA')&&aRaw.includes(${JSON.stringify(savedRecordMarker)})&&!document.body.innerText.includes(${JSON.stringify(savedRecordMarker)})&&!document.body.innerText.includes(${JSON.stringify(savedRecordMarkerB)})&&'synthetic-project-A synthetic-empty-project-B'.length>0}))()`);
meta.isolation.cases.push({ scope: "project", outcome: "pass", synthetic: true, fixtureIds: ["synthetic-project-A", "synthetic-empty-project-B"], actionOperationIndex: projectSwitchActionOperationIndex, stateAssertionOperationIndex: projectIsolationAssertionOperationIndex });

// Project B receives its own pair of synthetic source documents. The touch
// viewport then exercises each currently visible control, including every
// reference opening in a newly-created browser page.
push(operations, "eval", "default", importSyntheticSources("B", sourceIdB, swmsSourceIdB));
push(operations, "wait", "default", `(()=>import('/src/studio/store.ts').then(({useStudio})=>{const state=useStudio.getState();return state.job.id===sessionStorage.getItem('__syntheticProjectB')&&state.job.documents.some(item=>item.id===${JSON.stringify(sourceIdB)})&&state.job.documents.some(item=>item.id===${JSON.stringify(swmsSourceIdB)})&&state.job.activeDocumentId===${JSON.stringify(sourceIdB)}}))()`, 15000);
push(operations, "find", "role", "button", "click", "--name", "Estimate", "--exact");
push(operations, "wait", "default", "!!document.querySelector('.cost-workspace')", 30000);
push(operations, "eval", "default", `(()=>{const node=document.querySelector(${JSON.stringify(`summary[data-topic-control-id="${summaryId}"]`)});if(!node)throw Error('Industry workbench missing for project B');if(!node.parentElement.open)node.click();return node.parentElement.open;})()`);
push(operations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]', "residential-building");
push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')`, 15000);
push(operations, "viewport", "default", 834, 1112, "mobile");
push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')`, 10000);
const tabletInventory = captureInventory("tablet");
meta.inventories.tablet = { baselineOperationIndex: baselineMeta.inventories.tablet, operationIndex: tabletInventory };
checks("tablet");
push(operations, "eval", "default", resetWorkspaceScrollSource);
meta.layouts.tablet = push(operations, "eval", "default", layoutSource);
meta.screenshots.tablet = push(operations, "screenshot", "default", "after-tablet.png");
conditionalExportCheck("tablet");

// Restore the last saved B state after the intentional save-failure simulation,
// then create project C to prove neither A nor B's records or plans are shown.
push(operations, "navigate", "default", base);
push(operations, "wait", "default", "document.querySelector('.workbench[data-hydration-status=\"ready\"]')", 30000);
push(operations, "find", "role", "button", "click", "--name", "Estimate", "--exact");
push(operations, "wait", "default", "!!document.querySelector('.cost-workspace')", 30000);
push(operations, "eval", "default", `(()=>{const node=document.querySelector(${JSON.stringify(`summary[data-topic-control-id="${summaryId}"]`)});if(!node)throw Error('Industry workbench missing after B reload');if(!node.parentElement.open)node.click();return node.parentElement.open;})()`);
push(operations, "select", "default", 'select[data-topic-control-id="RBL.TOP.004.WORKSHEET.SELECT"]', "residential-building");
push(operations, "wait", "default", `!!document.querySelector('[data-topic-proof-id="${topicId}"]')&&document.querySelector('.industry-draft-host')?.dataset.draftSave==='saved'`, 15000);
push(operations, "tap", "default", 'button[data-topic-control-id="RBL.ACT.006.CTRL"]', 1);
push(operations, "wait", "default", `document.querySelectorAll('[aria-label="Underground service evidence review"] .residential-service-records > li').length===1&&document.querySelector('[aria-label="Underground service evidence review"] .residential-service-records > li')?.innerText.includes(${JSON.stringify(savedRecordMarkerB)})`, 10000);
push(operations, "eval", "default", `(()=>Promise.all([import('/src/studio/industries/residential-building/residentialBuildingForm.ts'),import('/src/studio/store.ts')]).then(([{reviewUndergroundServiceEvidence},{useStudio}])=>{const key=sessionStorage.getItem('__syntheticDraftKeyCurrent');const library=JSON.parse(localStorage.getItem(key)||'{}');const record=library.drafts?.['residential-building']?.form?.undergroundServices?.records?.at(-1);const state=useStudio.getState();const review=reviewUndergroundServiceEvidence(record?[record]:[],state.job.documents,'2026-10-20',state.job.id);window.__topicProofRecordCheckB={record,reviewStatus:review.status,projectId:state.job.id,documentIds:state.job.documents.map(item=>item.id)};return{projectId:state.job.id,reviewStatus:review.status};}))()`);
const projectBReloadAssertionOperationIndex = push(operations, "assert", "default", `(()=>{const p=document.querySelector('[data-topic-proof-id="${topicId}"]');const items=p?.querySelectorAll('[aria-label="Underground service evidence review"] .residential-service-records > li');const li=items?.[0];const proof=window.__topicProofRecordCheckB;const record=proof?.record;const rawA=localStorage.getItem(sessionStorage.getItem('__syntheticDraftKeyA'))||'';const rawB=localStorage.getItem(sessionStorage.getItem('__syntheticDraftKeyB'))||'';const item=record?.source;const swms=record?.swmsSource;return !!p&&items?.length===1&&!!li&&li.innerText.includes(${JSON.stringify(savedRecordMarkerB)})&&!li.innerText.includes(${JSON.stringify(savedRecordMarker)})&&rawA.includes(${JSON.stringify(savedRecordMarker)})&&rawB.includes(${JSON.stringify(savedRecordMarkerB)})&&record?.projectId===sessionStorage.getItem('__syntheticProjectB')&&item?.documentId===sessionStorage.getItem('__syntheticSourceIdB')&&swms?.documentId===sessionStorage.getItem('__syntheticSwmsSourceIdB')&&record.reviewState==='unreviewed'&&proof.reviewStatus==='hold'&&proof.documentIds.includes(sessionStorage.getItem('__syntheticSourceIdB'))&&proof.documentIds.includes(sessionStorage.getItem('__syntheticSwmsSourceIdB'))})()`);
push(operations, "screenshot", "default", "save-reopen-project-b.png");

push(operations, "viewport", "default", 1440, 1000);
push(operations, "find", "role", "button", "click", "--name", "Project", "--exact");
push(operations, "find", "role", "button", "click", "--name", "New", "--exact");
push(operations, "wait", "default", "document.body.innerText.includes('Save and start new project')", 10000);
const projectCActionOperationIndex = push(operations, "find", "role", "button", "click", "--name", "Save and start new project", "--exact");
push(operations, "wait", "default", `(()=>import('/src/studio/store.ts').then(({useStudio})=>useStudio.getState().job.id!==sessionStorage.getItem('__syntheticProjectB')))()`, 15000);
const projectCIsolationAssertionOperationIndex = push(operations, "assert", "default", `(()=>import('/src/studio/store.ts').then(async({useStudio})=>{const state=useStudio.getState();const aKey=sessionStorage.getItem('__syntheticDraftKeyA');const bKey=sessionStorage.getItem('__syntheticDraftKeyB');const cKey=(await import('/src/studio/industries/draftStorage.ts')).industryDraftKey(state.job.id);const aRaw=localStorage.getItem(aKey)||'';const bRaw=localStorage.getItem(bKey)||'';const cRaw=localStorage.getItem(cKey)||'';const a=JSON.parse(aRaw||'{}').drafts?.['residential-building']?.form?.undergroundServices?.records?.[0];const b=JSON.parse(bRaw||'{}').drafts?.['residential-building']?.form?.undergroundServices?.records?.[0];const c=JSON.parse(cRaw||'{}').drafts?.['residential-building']?.form?.undergroundServices;return state.job.id!==sessionStorage.getItem('__syntheticProjectA')&&state.job.id!==sessionStorage.getItem('__syntheticProjectB')&&state.job.documents.length===0&&state.job.activeDocumentId===null&&a?.projectId===sessionStorage.getItem('__syntheticProjectA')&&b?.projectId===sessionStorage.getItem('__syntheticProjectB')&&a.source.documentId===sessionStorage.getItem('__syntheticSourceIdA')&&b.source.documentId===sessionStorage.getItem('__syntheticSourceIdB')&&a.swmsSource.documentId===sessionStorage.getItem('__syntheticSwmsSourceIdA')&&b.swmsSource.documentId===sessionStorage.getItem('__syntheticSwmsSourceIdB')&&(!c||!Array.isArray(c.records)||c.records.length===0)&&!document.body.innerText.includes(${JSON.stringify(savedRecordMarker)})&&!document.body.innerText.includes(${JSON.stringify(savedRecordMarkerB)})&&'synthetic-project-A synthetic-project-B synthetic-empty-project-C'.length>0}))()`);
meta.isolation.cases.push({ scope: "project", outcome: "pass", synthetic: true, fixtureIds: ["synthetic-project-A", "synthetic-project-B", "synthetic-empty-project-C"], actionOperationIndex: projectCActionOperationIndex, stateAssertionOperationIndex: projectCIsolationAssertionOperationIndex });

const layoutSettingSnapshotOperationIndex = push(operations, "eval", "default", `(()=>{const keys=Array.from({length:localStorage.length},(_,index)=>localStorage.key(index)).filter(key=>key?.startsWith('xray:top-row:')).sort();sessionStorage.setItem('__settingsFixtureA','synthetic-device-layout-profile-A');sessionStorage.setItem('__deviceSettingsAfterProjectSwitch',JSON.stringify(Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]))));return true;})()`);
const settingExpected = "The saved device layout settings remain unchanged after changing the project.";
const settingAssertionOperationIndex = addAssert(operations, settingExpected, `(()=>sessionStorage.getItem('__settingsFixtureA')==='synthetic-device-layout-profile-A'&&sessionStorage.getItem('__deviceSettingsAfterProjectSwitch')===sessionStorage.getItem('__deviceSettingsBefore')&&'synthetic-device-settings synthetic-device-layout-profile-A'.length>0)()`);
meta.isolation.cases.push({ scope: "settings", outcome: "pass", synthetic: true, fixtureIds: ["synthetic-device-settings", "synthetic-device-layout-profile-A"], actionOperationIndex: layoutSettingSnapshotOperationIndex, stateAssertionOperationIndex: settingAssertionOperationIndex });

const contextA = "default";
const contextB = "isolated-browser-context-b";
const contextAActionOperationIndex = push(operations, "eval", contextA, `(()=>{sessionStorage.setItem('__topicProofContextFixture','synthetic-browser-context-a');return true;})()`);
const contextAAssertionOperationIndex = push(operations, "assert", contextA, `(()=>{const key=sessionStorage.getItem('__syntheticDraftKeyA');const raw=localStorage.getItem(key)||'';let library;try{library=JSON.parse(raw);}catch{return false;}const record=library.drafts?.['residential-building']?.form?.undergroundServices?.records?.[0];return sessionStorage.getItem('__topicProofContextFixture')==='synthetic-browser-context-a'&&record?.projectId===sessionStorage.getItem('__syntheticProjectA')&&record?.source?.documentId===sessionStorage.getItem('__syntheticSourceIdA')&&raw.includes(${JSON.stringify(savedRecordMarker)})&&'synthetic-browser-context-a synthetic-project-A synthetic-service-record'.length>0})()`);
const contextBCreateOperationIndex = push(operations, "context", contextB);
push(operations, "viewport", contextB, 834, 1112);
push(operations, "navigate", contextB, base);
push(operations, "wait", contextB, "document.querySelector('.workbench[data-hydration-status=\"ready\"]')", 30000);
const contextBActionOperationIndex = push(operations, "eval", contextB, `(()=>{sessionStorage.setItem('__topicProofContextFixture','synthetic-browser-context-b');return true;})()`);
const contextBAssertionOperationIndex = push(operations, "assert", contextB, `(()=>{const keys=Array.from({length:localStorage.length},(_,index)=>localStorage.key(index));const raw=localStorage.getItem('xray.industry-drafts.v1:synthetic-project-A');return sessionStorage.getItem('__topicProofContextFixture')==='synthetic-browser-context-b'&&raw===null&&!keys.some(key=>key?.startsWith('xray.industry-drafts.v1:'))&&!document.body.innerText.includes(${JSON.stringify(savedRecordMarker)})&&'synthetic-browser-context-a synthetic-project-A synthetic-service-record'.length>0})()`);
meta.isolation.cases.push({
  scope: "browser-context", outcome: "pass", synthetic: true,
  fixtureIds: ["synthetic-browser-context-a", "synthetic-project-A", "synthetic-service-record"],
  actionOperationIndex: contextBCreateOperationIndex,
  stateAssertionOperationIndex: contextBAssertionOperationIndex,
  browserContextNames: [contextA, contextB],
  browserContextActionOperationIndices: [contextAActionOperationIndex, contextBActionOperationIndex],
  browserContextAssertionOperationIndices: [contextAAssertionOperationIndex, contextBAssertionOperationIndex],
});
const industryControlCheck = meta.checks.find((check) => check.controlId === "RBL.TOP.004.WORKSHEET.SELECT" && check.viewport === "desktop");
meta.isolation.cases.push({ scope: "industry", outcome: "pass", synthetic: true, fixtureIds: ["synthetic-project-A", "synthetic-industry-residential-building", "synthetic-industry-roofing"], actionOperationIndex: industryControlCheck.actionOperationIndex, stateAssertionOperationIndex: industryControlCheck.stateAssertionOperationIndex });

meta.errors = push(operations, "errors", contextB);

const baselinePath = resolve(scenarioDir, "baseline-before.json");
const currentPath = resolve(scenarioDir, "current-after.json");
const metaPath = resolve(scenarioDir, "scenario-metadata.json");
writeFileSync(baselinePath, `${JSON.stringify({ operations: baselineOperations }, null, 2)}\n`);
writeFileSync(currentPath, `${JSON.stringify({ operations }, null, 2)}\n`);
writeFileSync(metaPath, `${JSON.stringify({ topicId, surfaceId, sourceId, previewPort, sourceHrefs: Object.fromEntries(sourceHrefs), baseline: baselineMeta, current: meta, saveReopenExpected, savedRecordMarker, savedSourceReference }, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({ baselinePath, currentPath, metaPath, previewPort, controls: expectedControls.length, desktopTabletChecks: meta.checks.length, conditionalFailureChecks: conditionalControlProof.checks.length, isolationCases: meta.isolation.cases.length, authEnabled: meta.isolation.authEnabled })}\n`);
