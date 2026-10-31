import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { boot,finish,makeEvidence,openDesignWorkspace,repoRootOf,shotWriter,viewports } from '../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs';
import { storedProject,storedText } from '../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs';
const root=repoRootOf(import.meta.url),pkg=resolve(import.meta.dirname,'..'),red=process.argv.includes('--expect-red'),baseUrl='http://127.0.0.1:8136/';
const evidence=makeEvidence({schema:'xray.finding18.v1',baseUrl,mode:red?'expect-red':'green',repoRoot:root,sourcePaths:['src/studio/architect/importPreview.ts','src/studio/architect/importPreview.test.ts'],fixtures:{own:'proof/growth/2026-10-31-finding18-curve-preview/fixtures/own-curves.dxf',edited:'proof/growth/2026-10-31-finding18-curve-preview/fixtures/edited-curves.dxf'}});
const shot=shotWriter({packageDir:pkg,evidence,red}),browser=await chromium.launch({headless:true});let failure=null;
try {
 for(const vp of viewports){
  const errors=[],run={name:vp.name,steps:[]};evidence.runs.push(run);
  const {context,page}=await boot(browser,vp,baseUrl,errors);
  const check=(name,ok,detail)=>{run.steps.push({name,ok,detail});if(!ok)throw Error(name+': '+JSON.stringify(detail));};
  try {
   await openDesignWorkspace(page);const before=await storedText(page);
   const dialog=page.locator('dialog[open]');
   const choose=async name=>{const label=page.locator('footer.arch-exchange .arch-file-button',{hasText:'Import DXF'});await label.scrollIntoViewIfNeeded();const [c]=await Promise.all([page.waitForEvent('filechooser'),label.click()]);await c.setFiles(join(pkg,'fixtures',name));await dialog.waitFor();};
   for(const [file,kind] of [['own-curves.dxf','design'],['edited-curves.dxf','reference']]){
    await choose(file);
    const fig=dialog.locator('figure.import-preview');
    const data=await fig.evaluate(f=>({kind:f.dataset.importPreview,counts:Object.fromEntries([...f.querySelectorAll('[data-holds]')].map(x=>[x.dataset.holds,x.dataset.count])),text:f.innerText,marks:f.querySelectorAll('svg line,svg path').length,viewBox:f.querySelector('svg')?.getAttribute('viewBox')}));
    check(kind+'-curve-counts',data.kind===kind&&data.counts.polylines==='1'&&data.counts.splines==='1',data);
    check(kind+'-curve-words',/1 polyline/.test(data.text)&&/1 spline/.test(data.text),data.text);
    check(kind+'-extent-covers-curves',Number(data.viewBox?.split(' ')[2])>=19000&&data.marks>20,data);
    check(kind+'-preview-does-not-save',await storedText(page)===before,'byte identical');
    await shot(page,vp.name,kind+'-curve-preview.png','curve counts and drawing before import');
    if(kind==='design'){
      await dialog.getByRole('button',{name:'Cancel change',exact:true}).click();
      check('cancel-preserves-design',await storedText(page)===before,'byte identical');
    } else {
      await dialog.getByRole('button',{name:'Confirm design change',exact:true}).click();
      await page.waitForFunction(()=>{const k=Object.keys(localStorage).find(k=>/^xray:architect:v1:[^:]+$/.test(k));return k&&JSON.parse(localStorage[k]).name==='Imported DXF reference geometry';});
      const p=await storedProject(page);
      check('confirmed-curves-match-preview',p.polylines?.length===1&&p.splines?.length===1,{polylines:p.polylines?.length,splines:p.splines?.length});
      await page.reload();await page.waitForSelector('[data-hydration-status="ready"]');
      const q=await storedProject(page);check('reload-retains-curves',q.polylines?.length===1&&q.splines?.length===1,{polylines:q.polylines?.length,splines:q.splines?.length});
    }
   }
   check('no-horizontal-overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),vp.width);
   check('no-browser-errors',errors.length===0,errors);
   if(vp.name.startsWith('desktop')){
    await page.evaluate(readFileSync('C:/Users/danie/.agents/skills/multi-view-audit/inject.js','utf8'));
    for(const device of ['phone','tablet']){
     await page.evaluate(d=>window.__mva[d](),device);
     const frame=page.frameLocator('#__multi_view_audit iframe');
     await page.waitForFunction(()=>document.querySelector('#__multi_view_audit iframe')?.contentDocument?.body?.innerText?.length>100);
     await shot(page,vp.name,'multiview-'+device+'.png','look-only simultaneous '+device+' audit; single-writer frame limit');
     run.steps.push({name:'look-only-'+device+'-frame',ok:true,detail:{state:await page.evaluate(()=>window.__mva.state()),text:(await frame.locator('body').innerText()).slice(0,600)}});
    }
    await page.evaluate(()=>window.__mva.close());
   }
  }catch(e){run.failure=e.message;await shot(page,vp.name,'failed-check.png',e.message);if(!red)throw e;}
  finally{await context.close();}
  if(red&&!run.failure)throw Error('expected red did not fail '+vp.name);
 }
}catch(e){failure=e;}
finally{await browser.close();}
finish(evidence,join(import.meta.dirname,red?'expected-red.json':'green.json'),failure);
console.log(JSON.stringify({red,failure:failure?.message,runs:evidence.runs}));process.exitCode=failure?1:0;
