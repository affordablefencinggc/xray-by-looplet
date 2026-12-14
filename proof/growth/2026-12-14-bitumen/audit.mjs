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
  const checkPanel = async (target) => {
    await target.getByTestId('street-effects').click({timeout:60000});
    const panel = target.locator('#street-panel');
    await panel.waitFor();
    const bounds = await panel.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return {width:innerWidth,inside:b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight,
        overflow:el.scrollWidth-el.clientWidth, undersized:[...el.querySelectorAll('button,input')].filter(e=>e.offsetHeight<44||e.offsetWidth<44).length};
    });
    if(!bounds.inside||bounds.overflow||bounds.undersized) throw Error(JSON.stringify(bounds));
    result.controls.push(bounds);
  };
  if (group==="after") {
    result.controls=[];
    await page.evaluate(()=>window.__mva.moveTo(4,4));
    await checkPanel(page);await checkPanel(phone);
    await write('effects-tablet');
    await page.evaluate(()=>window.__mva.phone());
    await phone.waitForFunction(()=>innerWidth===390);
    await write('effects-phone');
    await phone.getByTestId("street-close").click();
    await phone.getByTestId("street-compare").click();
    await phone.locator(".street-division").waitFor();
    await page.getByTestId("street-close").click();
    await page.getByTestId("street-compare").click();
    await raf(page);await raf(phone);
    await write('split-phone');
    await page.evaluate(()=>window.__mva.tablet());
    await phone.waitForFunction(()=>innerWidth===820);
    await raf(phone);await write("split-tablet");
  }
  await page.evaluate(()=>window.__mva.close());
  if(group==="after") {
    await write('split-desktop');
    await page.getByTestId('street-compare').click();
    await checkPanel(page);
    await write("effects-desktop");
    const pixelHash = async()=>{
      await raf(page);
      // Compare freshly rendered canvas frames without reading any app state.
      return page.locator("canvas[data-mesh-count]").first().evaluate(async c=>{
        const data=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
        const digest=await crypto.subtle.digest("SHA-256",await data.arrayBuffer());
        return Array.from(new Uint8Array(digest)).map(v=>v.toString(16).padStart(2,'0')).join('');
      });
    };
    result.pixels={initial:await pixelHash()};
    for (const id of ["shade","gaps","aggregate","wear"]) {
      await page.getByTestId("street-"+id).press(id==="gaps"?"End":"Home");
      result.pixels[id]=await pixelHash();
      if(result.pixels[id]===result.pixels.initial) throw Error("No visible difference from "+id);
      await page.getByTestId("street-reset").click();
    }
    result.pixels.reset=await pixelHash();
    if(result.pixels.reset!==result.pixels.initial) throw Error("Unstable reset");
    await page.getByTestId("street-close").press("Escape");
    await page.locator("#street-panel").waitFor({state:"hidden"});
  }
  await write('desktop');
  if(view==='study'){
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
