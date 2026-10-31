import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {boot,openDesignWorkspace,viewports} from '../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs';
const pkg=resolve(import.meta.dirname,'..'),results=[];const browser=await chromium.launch({headless:true});
try {for(const vp of viewports){const errors=[],{context,page}=await boot(browser,vp,'http://127.0.0.1:8136/',errors);try{
 await page.route('**/src/studio/architect/landXmlExchange.ts*',async route=>{const response=await route.fetch();const body=await response.text();const broken=body.replace('alignmentsImported: alignments.length','alignmentsImported: 0');if(broken===body)throw Error('Fault injection target missing');await route.fulfill({response,body:broken});});
 await page.reload({waitUntil:'domcontentloaded'});
 await openDesignWorkspace(page);const panel=page.locator('.arch-landxml-exchange');await panel.scrollIntoViewIfNeeded();if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('.arch-landxml-import').click()]);await chooser.setFiles(join(pkg,'fixtures/straight-alignment-and-tin.landxml'));
 const dialog=page.getByRole('dialog',{name:'Review design change'});await dialog.waitFor();const text=await dialog.innerText();
 const caught=!text.includes('Add 1 straight alignment(s) and 1 TIN surface(s)');if(!caught)throw Error('Deliberate count break was not caught');
 const folder=join(pkg,'runs-red',vp.name);mkdirSync(folder,{recursive:true});await page.screenshot({path:join(folder,'wrong-import-count.png')});results.push({viewport:vp.name,caught,failedCheck:'review-import-counts',text,errors});
}finally{await context.close();}}}finally{await browser.close();}
writeFileSync(join(import.meta.dirname,'expected-red.json'),JSON.stringify({result:'PASS',runs:results},null,2));console.log('caught',results.length,'viewport count failures');
