import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const [group="before",url="http://127.0.0.1:8080/", view="model"] = process.argv.slice(2);
const dir = process.env.PROOF_DIR || import.meta.dirname;
const inject = readFileSync(process.env.USERPROFILE+'/.agents/skills/multi-view-audit/inject.js','utf8');
const fixture = view==='model'? JSON.parse(readFileSync(process.env.STUDIO_FIXTURE,'utf8')) : null;
const browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const result = {group,view,url,errors:[], failed:[],samples:{}};
const tag=group+'-'+view;
mkdirSync(dir,{recursive:true});
const context = await browser.newContext({viewport: {width:1440,height:900},serviceWorkers:'block',hasTouch:true});
if (fixture) await context.addInitScript(project=>{
  // Isolated fixture provider. Never restore or replace an actual project.
  const get=Storage.prototype.getItem;
  Storage.prototype.getItem=function(k) {
    const prefix="xray:architect:v1:";
    return k.startsWith(prefix)? JSON.stringify({...project,id:decodeURIComponent(k.slice(prefix.length))}):get.call(this,k);
  };
},fixture);
const page=await context.newPage();
page.setDefaultTimeout(60000);
page.on('pageerror',e=>result.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||/hydration failed/i.test(m.text()))result.errors.push(m.text().slice(0,280))});
page.on('requestfailed',r=>result.failed.push([r.url().split('?')[0].slice(0,100),r.failure().errorText]));
const getStats=()=> {
  const rect=e=>{if(!e)return null;const {x,y,width,height}=e.getBoundingClientRect(); return [x,y,width,height].map(x=>Math.round(x*10)/10)};
  const q=s=>document.querySelector(s);
  const canvas=q('canvas[data-mesh-count]');
  const small=[...document.querySelectorAll('.workflow-nav button,.workflow-context button,.present-mode-dock button,.present-mode-dock select,.study-controls button,.building-heading button,.building-header-pill,.building-present-btn,.model-switcher button,.model-switcher summary,.study-controls select,.study-panel button')].filter(e=>{const r=rect(e);return r[2]&&r[3]&&(r[2]<44||r[3]<44)}).map(e=>[(e.title||e.textContent).slice(0,24),...rect(e)]);
  return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth-innerWidth,canvas:rect(canvas),dock:rect(q('.present-mode-dock')),frame:canvas?.dataset.frameCount,small,rows:[...document.querySelectorAll('[data-top-row],.building-heading,.building-status-bar,.building-comparison,.building-stage,.building-control-dock,.building-toolbar,.source-building,[data-tour-id=model-viewer],.studio-main')].map(e=>[e.getAttribute('data-top-row')||e.className.slice(0,45),...rect(e)])};
};
const raf=f=>f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
async function ready(f){
  await f.locator('.workflow-nav').waitFor({state:'attached'});
  if(view==='model') {
    await f.getByTestId('show-design-in-viewer').click({force:f!==page});
    await f.locator('canvas[data-mesh-count][data-frame-count]').first().waitFor();
  }
  if(view==='study') {
    await f.getByTestId('open-study').click({timeout:60000});
    await f.locator('input[data-testid="study-file"]').first().setInputFiles(process.env.STUDY_FILE);
    await f.locator('canvas[data-mesh-count][data-frame-count]').first().waitFor();
  }
  if(view==='render') await f.locator('.render-workspace [data-testid="geometry-lock-passes-panel"]').waitFor({state:'attached'});
  if(view==='design') await f.locator('.architect-workspace').waitFor();
  await f.evaluate(()=>document.fonts.ready.then(()=>true));await raf(f);
}
const write=(label)=>page.screenshot({path:join(dir,tag+'-'+label+'.png'),animations:'disabled',timeout:65000});
const capture=async (label,f)=>{
  await raf(page);await raf(f);
  result.samples[label]={desktop:await page.evaluate(getStats),device:await f.evaluate(getStats)};
  await write(label);
};
const openPresent=async f=>{
  await f.getByTestId('present-mode-toggle').click({force:f!==page});
  await f.getByTestId('present-mode-dock').waitFor();
  await f.locator('canvas[data-present-mode="morning"]').first().waitFor();
  await raf(f);
};
try {
  await page.goto(url+(view==='design'?'?design=architect':'?pane='+(view==='study'?'model':view)),{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('.workflow-nav').waitFor({state:'attached'});
  const cdp=await context.newCDPSession(page);
  const batch=[['Runtime.evaluate',{expression:inject+"\n;window.__mva.topLevel(false);",returnByValue:true}]];
  for (const [op,payload] of batch) {const response=await cdp.send(op,payload); if(response.exceptionDetails) throw Error(response.exceptionDetails.text)}
  await page.waitForSelector('iframe[title="Multi-view audit device frame"]');
  const phone = page.frames().find(f=>f.parentFrame()===page.mainFrame());
  if(view==='study')await page.evaluate(()=>window.__mva.moveTo(5,6));
  await ready(page); await ready(phone);
  await capture('phone',phone);
  await page.evaluate(()=>window.__mva.tablet());
  await phone.waitForFunction(()=>innerWidth===820);
  await capture('tablet',phone);
  if(view==='model'){
    await openPresent(page);await openPresent(phone);
    await capture('present-tablet',phone);
    await page.evaluate(()=>window.__mva.phone());
    await phone.waitForFunction(()=>innerWidth===390);
    await page.evaluate(()=>window.__mva.moveTo(1004,8));
    await capture('present-phone',phone);
    if(group==='after') {
      await page.evaluate(()=>window.__mva.moveTo(1004,8));
      result.controls=[];
      for (const [key,target] of Object.entries({lighting:'present-time-golden',materials:'present-glass-style',scenes:'present-scene-name-input',export:'present-export-passes'})) {
        for (const f of [page,phone]) {
          await f.getByTestId('present-drawer-'+key).click({timeout:7000});
          await f.getByTestId(target).waitFor();
          const size=await f.locator('.present-drawer').evaluate(e=>{
            const {top,bottom,left,right}=e.getBoundingClientRect();
            return {width:innerWidth,inside:top>=0&&left>=0&&right<=innerWidth&&bottom<=innerHeight,overflow:e.scrollWidth-e.clientWidth,
              small:[...e.querySelectorAll('input,button,select')].filter(x=>x.offsetHeight<44||x.offsetWidth<44).map(x=>[x.title,x.offsetWidth,x.offsetHeight])};
          });
          result.controls.push({key,...size});
          if (key==='scenes' && await f.getByTestId(target).isEnabled()) {
            await f.getByTestId(target).focus();
            await f.getByTestId(target).press('h');
            await f.getByTestId(target).waitFor();
          }
        }
        if(key==='export'||key==='lighting') await write(key);
        await phone.locator('.present-drawer-heading button').click();
        await page.locator('.present-drawer-heading button').press('Escape');
        await page.locator('.present-drawer').waitFor({state:'hidden'});
      }
      await page.getByTestId('present-hide-hud').focus();
      await page.keyboard.press('h');
      await page.getByTestId('present-show-hud').waitFor();
      if(!await page.getByTestId('present-evidence').isVisible())throw Error('Evidence hidden');
      await page.keyboard.press('h');await page.getByTestId('present-mode-dock').waitFor();
      await phone.getByTestId('present-hide-hud').click();
      await phone.getByTestId('present-show-hud').click();
      await phone.getByTestId('present-exit-btn').click();
      await phone.getByTestId('model-view-menu-toggle').click();
      await phone.locator('#model-view-options').waitFor();
      await phone.getByTestId('model-view-menu-toggle').press('Escape');
      await page.evaluate(()=>window.__mva.tablet());
      await phone.waitForFunction(()=>innerWidth===820);
      await openPresent(phone);
      await phone.getByTestId('present-drawer-materials').click();
      await phone.getByTestId('present-glass-style').waitFor();
      await write('materials-tablet');
    }
  }
  if(view==='render') {
    for (const f of [page,phone]) await f.getByTestId('geometry-lock-passes-panel').evaluate(e=>e.scrollIntoView({block:'center'}));
    await raf(page);await write('passes');
    for (const f of [page,phone]) await f.locator('.render-workspace').evaluate(e=>e.scrollTop=0);
  }
  await page.evaluate(()=>window.__mva.close());
  await write('desktop');
  if(view==='study' && group==='corner') {
    await page.keyboard.press('h');
    await page.getByTestId('study-show-hud').waitFor();
    await page.setViewportSize({width:640,height:360});await raf(page);
    await page.mouse.move(310,162);await page.mouse.down();
    await page.mouse.move(320,169);await page.mouse.up();
    result.position=await page.evaluate(async ()=>{
      for(let i=0;i<33;i++) await new Promise(r=>requestAnimationFrame(r));
      return document.querySelector('canvas[data-mesh-count]').dataset.cameraPosition;
    });
    await page.setViewportSize({width:1920,height:1080});await raf(page);
    await write('balcony');
  } else if(view==='study' && group==='variants') {
    const root = process.env.STUDY_FILE.replace(/[^\\/]+$/, '');
    result.views={};
    for (const name of ['Hillside-House','Hillside-Street','Hillside-Garden','Courtyard']) {
      if (name !== 'Hillside-House') {
        process.env.STUDY_FILE=join(root,name+'.json');
        await ready(page);
      }
      await page.keyboard.press('h');
      await page.getByTestId('study-show-hud').waitFor();
      await page.setViewportSize({width:640,height:360});await raf(page);
      await page.mouse.move(310,162);await page.mouse.down();
      await page.mouse.move(343,179,{steps:2});await page.mouse.up();
      await page.mouse.wheel(0,200);
      const pose=await page.evaluate(async ()=>{
        const target=document.querySelector('canvas[data-mesh-count]');
        for(let i=0;i<40;i++) await new Promise(r=>requestAnimationFrame(r));
        return {position:target.dataset.cameraPosition,meshes:target.dataset.meshCount};
      });
      result.views[name]=pose;
      await page.setViewportSize({width:1920,height:1080});await raf(page);
      await write(name);
      await page.keyboard.press('h');
      await page.getByTestId('study-exit').click({timeout:60000});await page.getByTestId('open-study').waitFor();
      await page.setViewportSize({width:1440,height:900});
    }
  } else if(view==='study'){
    await page.setViewportSize({width:1920,height:1080});
    await page.keyboard.press('h');await page.getByTestId('study-show-hud').waitFor();await raf(page);
    await page.waitForFunction(()=>document.querySelector('canvas[data-mesh-count]')?.clientHeight===1080);await raf(page);
    await write('facade');
    if (group !== 'dev') {
    await page.keyboard.press('h');await page.getByTestId('study-time-golden').click();
    await page.locator('canvas[data-present-mode="golden"]').first().waitFor();await page.keyboard.press('h');await page.getByTestId('study-show-hud').waitFor();await raf(page);await write('golden');
    await page.keyboard.press('h');await page.getByTestId('study-fit').waitFor();
    await page.getByTestId('study-time-dusk').click();
    await page.locator('canvas[data-present-mode="dusk"]').first().waitFor();await page.keyboard.press('h');await page.getByTestId('study-show-hud').waitFor();await raf(page);await write('dusk');
    await page.keyboard.press('h');await page.getByTestId('study-fit').waitFor();
    await page.setViewportSize({width:960,height:600});await raf(page);
    const canvas=page.locator('canvas[data-mesh-count]').first();
    const camera=await canvas.getAttribute('data-camera-position');
    await page.mouse.move(480,265);await page.mouse.down();await page.mouse.move(545,295,{steps:2});await page.mouse.up();
    await page.waitForFunction(prev=>document.querySelector('canvas[data-mesh-count]')?.dataset.cameraPosition!==prev,camera);
    result.orbitChanged=true;
    await page.getByTestId('study-fit').click({timeout:60000});
    await page.getByTestId('study-exit').click();
    await page.getByTestId('open-study').waitFor();
    result.studyClosed=await page.getByTestId('study-viewer').count()===0;
    }
  } else if(view==='model'&&group==='after'){
    await page.getByTestId('present-exit-btn').click();
    await page.getByTestId('model-view-menu-toggle').click();
    await page.locator('#model-view-options').waitFor();
    await write('viewer');
  }
} catch(e) {
  console.log(e.message,await page.evaluate(()=>document.body.innerText.slice(0,1250)).catch(()=>''));process.exitCode=1;
} finally {
  writeFileSync(join(dir,tag+'.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({errors:result.errors,failed:result.failed.slice(0,5),samples:Object.fromEntries(Object.entries(result.samples).map(([k,{desktop:d,device:m}])=>[k,[d.canvas,d.dock,d.overflow,m.canvas,m.dock,m.overflow]]))}));
  await browser.close();
  if (result.errors.length || result.failed.some(([,reason])=>reason!=="net::ERR_ABORTED") ||
    Object.values(result.samples).some(({desktop,device})=>desktop.overflow || device.overflow)) process.exitCode=1;
}
