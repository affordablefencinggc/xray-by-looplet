import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const [group="before", url="http://127.0.0.1:8080/studio.html"] = process.argv.slice(2);
const view = "study";
const dir = process.env.PROOF_DIR || import.meta.dirname;
const inject = readFileSync(process.env.USERPROFILE+'/.agents/skills/multi-view-audit/inject.js','utf8');
const browser = await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
const result = {group,view,url,errors:[], failed:[],samples:{}};
const tag=group+'-'+view;
mkdirSync(dir,{recursive:true});
const context = await browser.newContext({viewport: {width:1440,height:900},serviceWorkers:'block',hasTouch:true});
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
  await f.getByTestId('open-study').click({timeout:60000});
  await f.locator('input[data-testid="study-file"]').first().setInputFiles(process.env.STUDY_FILE);
  await f.locator('canvas[data-mesh-count][data-frame-count]').first().waitFor();
  await f.evaluate(()=>document.fonts.ready.then(()=>true));await raf(f);
}
const write=(label)=>page.screenshot({path:join(dir,tag+'-'+label+'.png'),animations:'disabled',timeout:65000});
const capture=async (label,f)=>{
  await raf(page);await raf(f);
  result.samples[label]={desktop:await page.evaluate(getStats),device:await f.evaluate(getStats)};
  await write(label);
};
try {
  await page.goto(url+'?pane=model',{waitUntil:'domcontentloaded',timeout:60000});
  await page.locator('.workflow-nav').waitFor({state:'attached'});
  const cdp=await context.newCDPSession(page);
  const batch=[['Runtime.evaluate',{expression:inject+"\n;window.__mva.topLevel(false);",returnByValue:true}]];
  for (const [op,payload] of batch) {const response=await cdp.send(op,payload); if(response.exceptionDetails) throw Error(response.exceptionDetails.text)}
  await page.waitForSelector('iframe[title="Multi-view audit device frame"]');
  const phone = page.frames().find(f=>f.parentFrame()===page.mainFrame());
  await page.evaluate(()=>window.__mva.moveTo(5,6));
  await ready(page); await ready(phone);
  await capture('phone',phone);
  await page.evaluate(()=>window.__mva.tablet());
  await phone.waitForFunction(()=>innerWidth===820);
  await capture('tablet',phone);
  await page.evaluate(()=>window.__mva.close());
  await write("desktop");
  await page.setViewportSize({width:1920,height:1080});
  await page.keyboard.press("h");
  await page.getByTestId("study-show-hud").waitFor();
  await page.waitForFunction(()=>document.querySelector("canvas[data-mesh-count]")?.clientHeight===1080);
  await raf(page);
  await write("facade");
  await page.setViewportSize({width:3840,height:2160});
  await page.waitForFunction(()=>document.querySelector("canvas[data-mesh-count]")?.clientHeight===2160);
  await raf(page);
  await page.screenshot({path:join(dir,tag+"-detail.png"),clip:{x:104,y:1100,width:900,height:728}, timeout:65000});
} catch(e) {
  console.log(e.message,await page.evaluate(()=>document.body.innerText.slice(0,1250)).catch(()=>''));process.exitCode=1;
} finally {
  writeFileSync(join(dir,tag+'.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({errors:result.errors,failed:result.failed.slice(0,5),samples:Object.fromEntries(Object.entries(result.samples).map(([k,{desktop:d,device:m}])=>[k,[d.canvas,d.dock,d.overflow,m.canvas,m.dock,m.overflow]]))}));
  await browser.close();
  if (result.errors.length || result.failed.some(([,reason])=>reason!=="net::ERR_ABORTED") ||
    Object.values(result.samples).some(({desktop,device})=>desktop.overflow || device.overflow)) process.exitCode=1;
}
