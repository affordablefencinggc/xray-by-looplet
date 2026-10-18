import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = resolve(root, "fixtures/rotation-calibration-two-sheet-synthetic.pdf");
const outputPath = resolve(dirname(fileURLToPath(import.meta.url)), "sc-04e-rotation-live-r2.json");
const fixtureBase64 = (await readFile(fixturePath)).toString("base64");

const operations = [
  ["open", "{{ORIGIN}}"],
  ["set", "viewport", "1440", "1000"],
  ["wait", "--fn", "document.querySelector('.workbench')?.dataset.hydrationStatus === 'ready'"],
  ["eval", `(async()=>{const bytes=Uint8Array.from(atob(${JSON.stringify(fixtureBase64)}),c=>c.charCodeAt(0));const {importPlanFile}=await import('/src/studio/engine.ts');const {useStudio}=await import('/src/studio/store.ts');const imported=await importPlanFile(new File([bytes],'synthetic-two-sheet-rotation.pdf',{type:'application/pdf'}));await useStudio.getState().importPlan(imported);useStudio.getState().setPane('measure');window.__sc04e={documentId:imported.binary.documentId,sha256:imported.binary.sha256,name:imported.binary.name};sessionStorage.setItem('sc04e-document-id',window.__sc04e.documentId);return {...window.__sc04e,pageCount:imported.revision.pageCount,source:imported.revision.source};})()`],
  ["wait", "--fn", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();return s.hydrationStatus==='ready'&&s.activePlanBinary?.documentId===sessionStorage.getItem('sc04e-document-id')&&s.activePlanProjectId===s.job.id})()"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '0'"],
  ["screenshot", "00-synthetic-sheet-before-rotation.png"],
  ["find", "role", "button", "click", "--name", "Rotate source page clockwise", "--exact"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '90' && document.querySelector('.measure-document-preview .document-page-rotation-label')?.textContent.includes('90°')"],
  ["screenshot", "01-synthetic-sheet-rotated-clockwise.png"],
  ["eval", "(()=>{const set=(el,value)=>{const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');d.set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};const input=document.querySelector('.calibration-distance-field input');if(!input)throw Error('Known-distance input is missing');set(input,'4');const unit=document.querySelector('.calibration-unit-field select');if(!unit)throw Error('Calibration unit selector is missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(unit,'m');unit.dispatchEvent(new Event('change',{bubbles:true}));return {distance:input.value,unit:unit.value};})()"],
  ["find", "role", "button", "click", "--name", "Pick two points", "--exact"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const {sourceViewport,sourceToCanvas}=await import('/src/studio/documentViewport.ts');const canvas=document.querySelector('canvas[aria-label=\"Select calibration points on plan\"]');if(!canvas)throw Error('Calibration overlay canvas is missing');const state=useStudio.getState();const frame=sourceViewport({x:0,y:0,width:800,height:600},canvas.clientWidth,canvas.clientHeight,state.zoom2d,state.pan2d);if(!frame)throw Error('Rotated source viewport is unavailable');const rect=canvas.getBoundingClientRect();const points=[{x:400,y:100},{x:400,y:500}].map(p=>{const q=sourceToCanvas(p,frame);return {x:rect.left+q.x,y:rect.top+q.y};});window.__sc04ePoints=points;return {points,canvas:{width:canvas.clientWidth,height:canvas.clientHeight},pageBounds:frame.bounds};})()"],
  ["screenshot", "02-calibration-targets-visible.png"],
  ["drag", "--from", "()=>window.__sc04ePoints[0]", "--to", "()=>window.__sc04ePoints[0]", "--steps", "1", "--button", "left"],
  ["drag", "--from", "()=>window.__sc04ePoints[1]", "--to", "()=>window.__sc04ePoints[1]", "--steps", "1", "--button", "left"],
  ["wait", "--fn", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();const c=s.currentCalibration;return !s.calibrationCapture&&c.candidates.length===1&&c.candidates[0].knownDistanceM===4&&c.candidates[0].pageRotationDeg===90})()"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const c=useStudio.getState().currentCalibration;const p=c.candidates[0].points;const delta=Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y);if(Math.abs(delta-400)>1)throw Error('The picked endpoints did not match the 400 point known dimension: '+delta);return {knownDistanceM:c.candidates[0].knownDistanceM,pageRotationDeg:c.candidates[0].pageRotationDeg,pointDelta:delta,metresPerUnit:c.candidates[0].metresPerUnit};})()"],
  ["screenshot", "03-calibration-evidence-ready-to-lock.png"],
  ["find", "role", "button", "click", "--name", "Lock scale", "--exact"],
  ["wait", "--fn", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');return useStudio.getState().currentCalibration.locked&&document.querySelector('.calibration-panel.is-locked')})()"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();if(!document.querySelector('button[aria-label=\"Rotate source page clockwise\"]')?.disabled)throw Error('Rotation stayed enabled after calibration was captured');return {locked:s.currentCalibration.locked,rotation:s.currentCalibration.pageRotationDeg,canRotate:false};})()"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');useStudio.getState().setSheet(1);return true;})()"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '0'"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();if(s.currentCalibration.pageRotationDeg!==0||s.currentCalibration.locked||s.currentCalibration.candidates.length)throw Error('Sheet 2 inherited sheet 1 calibration');const first=s.job.calibrations.find(x=>x.sheet===0);if(first?.pageRotationDeg!==90||!first.locked)throw Error('Sheet 1 calibration was not retained while switching sheets');return {sheet:2,rotation:s.currentCalibration.pageRotationDeg,locked:s.currentCalibration.locked,sheet1Rotation:first.pageRotationDeg,sheet1Locked:first.locked};})()"],
  ["screenshot", "04-second-sheet-keeps-its-own-orientation.png"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');useStudio.getState().setSheet(0);return true;})()"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '90'"],
  ["open", "{{ORIGIN}}"],
  ["wait", "--fn", "document.querySelector('.workbench')?.dataset.hydrationStatus === 'ready'"],
  ["wait", "--fn", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();return s.job.activeDocumentId===sessionStorage.getItem('sc04e-document-id')&&s.activePlanBinary?.documentId===sessionStorage.getItem('sc04e-document-id')&&s.activePlanProjectId===s.job.id})()"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();s.setPane('measure');s.setSheet(0);return {projectId:s.job.id,documentId:s.job.activeDocumentId};})()"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '90'"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();const c=s.currentCalibration;const sourceDocument=s.job.documents.find(d=>d.id===s.job.activeDocumentId);if(!c.locked||c.pageRotationDeg!==90||c.candidates[0]?.knownDistanceM!==4)throw Error('The locked scale or rotated orientation did not survive reload');if(!sourceDocument||sourceDocument.sha256!==s.activePlanBinary?.sha256||sourceDocument.id!==sessionStorage.getItem('sc04e-document-id'))throw Error('The active source identity changed after reload');const {sourceViewport,sourceToCanvas}=await import('/src/studio/documentViewport.ts');const canvas=window.document.querySelector('canvas[aria-label=\"Plan drawing canvas\"]');if(!canvas)throw Error('Measurement overlay canvas is missing after reload');const frame=sourceViewport({x:0,y:0,width:800,height:600},canvas.clientWidth,canvas.clientHeight,s.zoom2d,s.pan2d);const rect=canvas.getBoundingClientRect();window.__sc04ePoints=[{x:400,y:100},{x:400,y:500}].map(p=>{const q=sourceToCanvas(p,frame);return {x:rect.left+q.x,y:rect.top+q.y};});return {documentId:s.job.activeDocumentId,sha256:s.activePlanBinary.sha256,rotation:c.pageRotationDeg,locked:c.locked,points:window.__sc04ePoints};})()"],
  ["screenshot", "05-locked-calibration-restored-after-reload.png"],
  ["find", "role", "button", "click", "--name", "Run"],
  ["drag", "--from", "()=>window.__sc04ePoints[0]", "--to", "()=>window.__sc04ePoints[0]", "--steps", "1", "--button", "left"],
  ["drag", "--from", "()=>window.__sc04ePoints[1]", "--to", "()=>window.__sc04ePoints[1]", "--steps", "1", "--button", "left"],
  ["find", "role", "button", "click", "--name", "Finish trace", "--exact"],
  ["wait", "--fn", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');return useStudio.getState().job.runs.length===1})()"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();const run=s.job.runs[0];if(Math.abs(run.lengthM-4)>0.01)throw Error('The known 4.00 m dimension measured '+run.lengthM+' m');if(run.sheet!==0||run.sourceRef?.documentId!==s.job.activeDocumentId||run.sourceRef?.sourceSha256!==s.activePlanBinary?.sha256)throw Error('The measurement is not bound to the active source sheet and hash');return {measuredLengthM:run.lengthM,expectedLengthM:4,sheet:run.sheet+1,documentId:run.sourceRef.documentId,sourceSha256:run.sourceRef.sourceSha256};})()"],
  ["screenshot", "06-known-dimension-measured-after-reload.png"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');useStudio.getState().setSheet(1);return true;})()"],
  ["wait", "--fn", "document.querySelector('.measure-document-preview img.document-source-page')?.dataset.sourceRotation === '0'"],
  ["eval", "(async()=>{const {useStudio}=await import('/src/studio/store.ts');const s=useStudio.getState();if(s.currentCalibration.pageRotationDeg!==0||s.job.runs.length!==1||s.job.runs[0].sheet!==0)throw Error('The source measurement or the other sheet changed');return {sheet2Rotation:s.currentCalibration.pageRotationDeg,retainedSheet1Runs:s.job.runs.length};})()"],
  ["errors"]
];

await writeFile(outputPath, `${JSON.stringify(operations, null, 2)}\n`, { flag: "wx" });
console.log(JSON.stringify({ fixturePath, outputPath, fixtureBytes: Buffer.byteLength(fixtureBase64, "base64"), operations: operations.length }, null, 2));
