// Walk 46 tablet replay: independent re-check of the visible electrical circuit-row workflow.
// Pointer lock is refused in this fresh context before page.goto. Run: node replay-tablet.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const viewport = { width: 834, height: 1112 };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
page.setDefaultTimeout(30000);
const log = [], steps = [];
page.on("pageerror", e => log.push("pageerror: " + e.message.slice(0, 200)));
page.on("console", m => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); });
const screen = () => page.evaluate(() => {
  const onScreen = e => { const r=e.getBoundingClientRect(); if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)return false; const s=getComputedStyle(e); if(s.display==="none"||s.visibility==="hidden")return false; const t=document.elementFromPoint(Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),Math.min(innerHeight-1,Math.max(0,r.top+r.height/2))); return !!t&&(t===e||e.contains(t)||t.contains(e)); };
  const controls=[...document.querySelectorAll("button,[role=tab],a[href],select,summary")].filter(onScreen);
  const txt=document.body.innerText;
  return { controlsOnScreen:controls.length, headings:[...document.querySelectorAll("h1,h2,h3,h4,legend")].filter(onScreen).map(e=>e.textContent.replace(/\s+/g," ").trim().slice(0,80)), messages:[...document.querySelectorAll('[role="alert"],[role="status"]')].filter(onScreen).map(e=>e.textContent.replace(/\s+/g," ").trim().slice(0,200)).filter(Boolean), pageOverflowPx:document.documentElement.scrollWidth-innerWidth, horizontalTableOverflow:[...document.querySelectorAll("table")].map(t=>{let p=t;while(p&&p!==document.body&&p.scrollWidth<=p.clientWidth+4)p=p.parentElement;return p&&p!==document.body?Math.max(0,p.scrollWidth-p.clientWidth):0;}), pointerLockGuard:/automated runs/.test(Element.prototype.requestPointerLock.toString()), visibleClue:txt.includes("Scroll sideways in this table")?"Scroll sideways in this table":null };
});
let i=0;
async function step(name, clicks, typedFields, choices, fn) {
  i++;const t0=Date.now();let error=null,data=null;
  try{data=(await fn())??null;await page.waitForTimeout(700);}catch(e){error=e.message.slice(0,300);}
  const s=await screen().catch(()=>null);const shot=`w46-tablet-${String(i).padStart(2,"0")}-${name}.png`;await page.screenshot({path:join(outDir,shot)}).catch(()=>{});
  steps.push({step:i,name,clicks,typedFields,choices,ms:Date.now()-t0,error,data,...s,shot});console.log(i,name,error?"ERROR "+error.slice(0,160):"ok");if(error)throw new Error(`Step ${name} failed: ${error}`);
}
const scrollToText = async (text) => {
  const target=page.getByText(text,{exact:true});
  for(let n=0;n<10;n++){
    const b=await target.first().boundingBox().catch(()=>null);
    if(b&&b.y>=0&&b.y<viewport.height-30)return {reached:true,scrolls:n,y:Math.round(b.y)};
    await page.mouse.move(Math.floor(viewport.width/2),Math.floor(viewport.height/2));
    await page.mouse.wheel(0,650);await page.waitForTimeout(180);
  }
  const b=await target.first().boundingBox().catch(()=>null);return {reached:!!b,scrolls:10,y:b?Math.round(b.y):null};
};
try {
  await step("open-app",0,0,0,async()=>{await page.goto(baseUrl,{waitUntil:"domcontentloaded",timeout:120000});await page.waitForSelector("[data-hydration-status=ready]",{timeout:120000});await page.waitForTimeout(1200);return {url:page.url()};});
  await step("estimate",1,0,0,async()=>{await page.getByLabel("Main workflow").getByRole("button",{name:"Estimate",exact:true}).click();return {worksheetSectionAvailable:(await page.locator("summary").filter({hasText:"Industry worksheets"}).count())===1};});
  await step("industry-worksheets",1,0,0,async()=>{await page.locator("summary").filter({hasText:"Industry worksheets"}).click();const opts=await page.getByLabel("Industry worksheet",{exact:true}).evaluate(e=>Array.from(e.options,o=>o.textContent.trim()));return {choiceCount:opts.length,electricalVisible:opts.some(x=>x.startsWith("Electrical"))};});
  await step("electrical",0,0,1,async()=>{const select=page.getByLabel("Industry worksheet",{exact:true});const options=await select.evaluate(e=>Array.from(e.options,o=>o.textContent.trim()));const label=options.find(x=>x.startsWith("Electrical"));if(!label)throw new Error("Electrical option was not visible");await select.selectOption({label});return {electricalSelected:true,intro:await page.locator("body").innerText().then(t=>t.includes("Nothing here selects a cable, sizes protection or certifies a design."))};});
  await step("one-row-table",0,0,0,async()=>{const where=await scrollToText("One row per circuit");const text=await page.locator("body").innerText();return {where,emptyRowMessage:text.includes("No circuit rows yet."),horizontalScrollNote:text.includes("Scroll sideways in this table to see every circuit column.")};});
  await step("add-row",1,0,0,async()=>{await page.getByRole("button",{name:"Add circuit row",exact:true}).click();return {form:await page.getByLabel("Circuit id new row",{exact:true}).isVisible()};});
  await step("enter-row",0,4,0,async()=>{await page.getByLabel("Circuit id new row",{exact:true}).fill("TST-1");await page.getByLabel("Board new row",{exact:true}).fill("MB-1");await page.getByLabel("Load kW new row",{exact:true}).fill("1.25");await page.getByLabel("Load source new row",{exact:true}).fill("Synthetic load schedule");return {visibleValues:[await page.getByLabel("Circuit id new row").inputValue(),await page.getByLabel("Board new row").inputValue(),await page.getByLabel("Load kW new row").inputValue(),await page.getByLabel("Load source new row").inputValue()]};});
  await step("show-right-columns",0,0,0,async()=>{const loc=page.getByLabel("Circuit id new row",{exact:true});const box=await loc.boundingBox();const area=await loc.evaluate(el=>{let p=el;while(p&&p!==document.body&&p.scrollWidth<=p.clientWidth+4)p=p.parentElement;if(!p||p===document.body)return null;const r=p.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),left:p.scrollLeft,scrollWidth:p.scrollWidth,clientWidth:p.clientWidth};});if(!box||!area)throw new Error("Could not locate the visible horizontally scrollable table");await page.mouse.move(area.x+Math.min(area.w-8,area.w/2),area.y+Math.min(area.h-8,Math.max(8,area.h/2)));await page.mouse.wheel(600,0);await page.waitForTimeout(250);return {areaBefore:area,scrollLeft:await loc.evaluate(el=>{let p=el;while(p&&p!==document.body&&p.scrollWidth<=p.clientWidth+4)p=p.parentElement;return p&&p!==document.body?p.scrollLeft:null;}),wayVisible:await page.getByLabel("Way number new row",{exact:true}).isVisible()};});
  await step("save-way-and-phase",1,1,1,async()=>{await page.getByLabel("Way number new row",{exact:true}).fill("3");await page.getByLabel("Circuit phase new row",{exact:true}).selectOption({label:"L1"});await page.getByRole("button",{name:"Save circuit row",exact:true}).click();const values=await page.locator("input").evaluateAll(es=>es.map(e=>({label:e.getAttribute("aria-label")||e.id,value:e.value})).filter(x=>x.value));const phaseL1=await page.locator("select").evaluateAll(es=>es.some(e=>e.value==="L1"));return {savedCircuitVisibleInInputs:values.some(x=>x.value==="TST-1"),waySaved:values.some(x=>x.value==="3"),phaseL1,values};});
  await step("reload-persisted-row",0,0,0,async()=>{await page.reload({waitUntil:"domcontentloaded"});await page.waitForSelector("[data-hydration-status=ready]",{timeout:120000});await page.waitForFunction(()=>!document.body.innerText.includes("Checking saved work..."),null,{timeout:60000});const values=await page.locator("input").evaluateAll(es=>es.map(e=>({label:e.getAttribute("aria-label")||e.id,value:e.value})).filter(x=>x.value));const phaseL1=await page.locator("select").evaluateAll(es=>es.some(e=>e.value==="L1"));return {savedCircuitVisibleInInputs:values.some(x=>x.value==="TST-1"),waySaved:values.some(x=>x.value==="3"),phaseL1,values};});
  await step("load-schedule",0,0,0,async()=>{const where=await scrollToText("Load schedule");const scheduleValues=await page.locator("input").evaluateAll(es=>es.filter(e=>e.id.includes("-load-0-")).map(e=>e.value).filter(Boolean));const phaseL1=await page.locator("select").evaluateAll(es=>es.some(e=>e.value==="L1"));return {where,scheduleValues,includesCircuit:scheduleValues.includes("TST-1"),includesLoad:scheduleValues.includes("1.25"),includesSource:scheduleValues.includes("Synthetic load schedule"),phaseL1};});
}finally{
  writeFileSync(join(outDir,"replay-tablet.json"),JSON.stringify({baseUrl,viewport,steps,browserLog:log},null,2)+"\n");
  await browser.close();
}
