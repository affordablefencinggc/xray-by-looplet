import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {boot,finish,makeEvidence,openDesignWorkspace,repoRootOf,shotWriter,viewports} from '../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs';
import {downloadOf,storedProject,storedText,typeInto} from '../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs';
const root=repoRootOf(import.meta.url),pkg=resolve(import.meta.dirname,'..'),red=process.argv.includes('--expect-red'),baseUrl='http://127.0.0.1:8136/';
const tag=(process.argv.find(v=>v.startsWith('--tag='))??'').slice(6),redDir=tag?'runs-red-'+tag:'runs-red';
const fixture=JSON.parse(readFileSync(join(pkg,'fixtures/curve-target.json'),'utf8'));
const ids=[1,2,3,4].map(n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'));
const evidence=makeEvidence({schema:'xray.geojson-curve-ids.v1',baseUrl,mode:red?'expect-red':'green',repoRoot:root,sourcePaths:['src/studio/architect/geoJsonExchange.ts','src/studio/architect/geoJsonExchange.test.ts','src/studio/architect/GeoJsonExchangeControls.tsx'],fixtures:{target:'proof/growth/2026-10-31-geojson-curve-ids/fixtures/curve-target.json'}});
const browser=await chromium.launch({headless:true}),shot=shotWriter({packageDir:pkg,evidence,red,redDir});let failure=null;
try {for(const vp of viewports){
 const errors=[],run={name:vp.name,steps:[]};evidence.runs.push(run);const {context,page}=await boot(browser,vp,baseUrl,errors);
 const check=(name,ok,detail)=>{run.steps.push({name,ok,detail});if(!ok)throw Error(name+': '+JSON.stringify(detail));};
 try {
  await openDesignWorkspace(page);
  const [restore]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Restore',exact:true}).click()]);await restore.setFiles(join(pkg,'fixtures/curve-target.json'));
  const dialog=page.locator('dialog[open]');await dialog.waitFor();await dialog.getByRole('button',{name:'Confirm design change',exact:true}).click();
  await page.waitForFunction(()=>{const k=Object.keys(localStorage).find(k=>/^xray:architect:v1:[^:]+$/.test(k));return k&&JSON.parse(localStorage[k]).name==='Synthetic GeoJSON curves';});
  const before=await storedText(page),p=JSON.parse(before);
  check('fixture-restored-through-file-picker',p.lines.length===2&&p.polylines?.length===1&&p.splines?.length===1,{lines:p.lines.length,poly:p.polylines?.length,spline:p.splines?.length});
  const panel=page.locator('.arch-geojson-exchange');await panel.scrollIntoViewIfNeeded();if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
  check('panel-discloses-curve-export-omissions',/Polylines and splines are not exported\./.test(await panel.innerText()),await panel.innerText());
  await typeInto(page,panel.getByLabel('Anchor longitude (WGS84 degrees)',{exact:true}),'151.2');await typeInto(page,panel.getByLabel('Anchor latitude (WGS84 degrees)',{exact:true}),'-33.86');
  await shot(page,vp.name,'01-export-scope.png','scope note before GeoJSON export');
  const exported=await downloadOf(page,panel.getByRole('button',{name:'Export GeoJSON',exact:true}));
  const collection=JSON.parse(exported.text);const folder=join(pkg,red?redDir:'runs',vp.name);mkdirSync(folder,{recursive:true});writeFileSync(join(folder,'actual-export.geojson'),exported.text);
  check('download-contains-only-two-reference-lines',collection.features.length===2&&collection.features.every(f=>f.geometry.type==='LineString')&&JSON.stringify(collection.features.map(f=>f.id))===JSON.stringify(fixture.lines.map(l=>l.id)),{count:collection.features.length,ids:collection.features.map(f=>f.id)});
  check('download-retains-explicit-anchor',collection.xrayAnchor.longitude===151.2&&collection.xrayAnchor.latitude===-33.86,collection.xrayAnchor);
  await page.evaluate(values=>{const original=crypto.randomUUID.bind(crypto);window.__geoIds=[...values];window.__geoIdCalls=[];crypto.randomUUID=()=>{if(window.__geoIds.length&&new Error().stack.includes('importReferenceGeoJson')){const value=window.__geoIds.shift();window.__geoIdCalls.push(value);return value;}return original();};},ids);
  // Only UUID allocation is fault-injected. Project state changes exclusively through the real restore/import controls.
  const label=panel.locator('label.arch-file-button',{hasText:'Import X-Ray GeoJSON'});await label.scrollIntoViewIfNeeded();const [chooser]=await Promise.all([page.waitForEvent('filechooser'),label.click()]);await chooser.setFiles({name:'actual-export.geojson',mimeType:'application/geo+json',buffer:Buffer.from(exported.text)});
  await page.waitForFunction(()=>!!document.querySelector('dialog[open]')||!!document.querySelector('.arch-error[role="alert"]'));
  if(red){
   const text=await page.locator('.arch-error[role="alert"]').innerText();check('broken-used-id-list-caught',/Duplicate physical identity/.test(text),text);check('refused-import-preserves-design',await storedText(page)===before,'byte identical');
   await page.locator('.arch-error[role="alert"]').scrollIntoViewIfNeeded();
   await shot(page,vp.name,'detected-id-collision.png','deliberate old used-id list fails before confirmation');
  }else{
   check('collision-safe-import-is-previewed',await dialog.count()===1&&/Add 2 GeoJSON reference lines/.test(await dialog.innerText()),await dialog.innerText());
   check('preview-does-not-save',await storedText(page)===before,'byte identical');
   await shot(page,vp.name,'02-collision-safe-review.png','two new lines reviewed after skipping occupied curve ids');
   await dialog.getByRole('button',{name:'Confirm design change',exact:true}).click();
   await page.waitForFunction(()=>{const k=Object.keys(localStorage).find(k=>/^xray:architect:v1:[^:]+$/.test(k));return k&&JSON.parse(localStorage[k]).lines.length===4;});
   const q=await storedProject(page),newIds=q.lines.slice(2).map(l=>l.id);
   check('skips-both-occupied-curve-ids',JSON.stringify(newIds)===JSON.stringify(ids.slice(2).map(id=>'geojson-'+id)),newIds);
   check('existing-curves-unchanged',JSON.stringify(q.polylines)===JSON.stringify(p.polylines)&&JSON.stringify(q.splines)===JSON.stringify(p.splines),{poly:q.polylines,spline:q.splines});
   check('two-plus-two-lines-and-unique-ids',q.lines.length===4&&new Set([...q.lines,...q.polylines,...q.splines].map(x=>x.id)).size===6,{lines:q.lines.length,allocationCalls:await page.evaluate(()=>window.__geoIdCalls)});
   await page.reload();await page.waitForSelector('[data-hydration-status="ready"]');const reloaded=await storedProject(page);
   check('reload-retains-import-and-curves',reloaded.lines.length===4&&reloaded.polylines.length===1&&reloaded.splines.length===1,reloaded.lines.map(l=>l.id));
   await shot(page,vp.name,'03-after-reload.png','import and both curve objects retained');
  }
  check('no-page-overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),vp.width);check('no-browser-errors',errors.length===0,errors);
  if(!red&&vp.name.startsWith('desktop')){
   await page.evaluate(readFileSync('C:/Users/danie/.agents/skills/multi-view-audit/inject.js','utf8'));
   for(const device of ['phone','tablet']){await page.evaluate(d=>window.__mva[d](),device);await page.waitForFunction(()=>document.querySelector('#__multi_view_audit iframe')?.contentDocument?.body?.innerText?.length>100);await shot(page,vp.name,'multiview-'+device+'.png','look-only '+device+' frame; read-only session limit');run.steps.push({name:'look-only-'+device,ok:true,detail:await page.locator('#__multi_view_audit iframe').evaluate(f=>f.contentDocument.body.innerText)});}
   await page.evaluate(()=>window.__mva.close());
  }
 }catch(e){run.failure=e.message;await shot(page,vp.name,'failed-check.png',e.message);throw e;}finally{await context.close();}
}}catch(e){failure=e;}finally{await browser.close();}
finish(evidence,join(import.meta.dirname,red?'expected-red'+(tag?'-'+tag:'')+'.json':'green.json'),failure);console.log(JSON.stringify({result:evidence.result,mode:red?'red':'green',runs:evidence.runs.map(r=>({name:r.name,checks:r.steps.length,failure:r.failure})),failure:failure?.message}));process.exitCode=failure?1:0;
