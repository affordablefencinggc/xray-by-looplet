import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
const here=import.meta.dirname, pkg=resolve(here,".."), root=resolve(pkg,"../../..");
const base="http://127.0.0.1:8136/";
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1280,height:800}});
const page=await context.newPage();
const errors=[];
page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
page.on("pageerror",e=>errors.push(e.message));
await page.goto(base);
await page.locator('.workbench[data-hydration-status="ready"]').waitFor({timeout:30000});
await page.getByRole("button",{name:"Design",exact:true}).first().click();
await page.getByRole("button",{name:"Architectural workspace"}).click();
await page.locator("svg.architect-plan").waitFor({timeout:30000});
await page.getByRole("button",{name:"Load demonstration",exact:true}).click();
await page.waitForTimeout(500);
const injector=readFileSync(join(here,"multi-view-audit.inject.js"),"utf8");
const activated=await page.evaluate(injector);
await page.waitForTimeout(8000);
const state=await page.evaluate(()=>{
 const frame=document.querySelector("#__multi_view_audit iframe"), doc=frame?.contentDocument;
 return {href:location.href,frameSrc:frame?.src,frameReadyState:doc?.readyState,frameWidth:frame?.contentWindow?.innerWidth,
   mainHydration:document.querySelector(".workbench")?.getAttribute("data-hydration-status"),
   frameWorkbenches:[...(doc?.querySelectorAll(".workbench")??[])].map(el=>el.getAttribute("data-hydration-status")),
   frameBody:doc?.body?.innerText?.slice(0,1200),frameLocalStorageKeys:doc?Object.keys(doc.defaultView.localStorage):[],
   frameArchKey:doc?Object.keys(doc.defaultView.localStorage).find(k=>/^xray:architect:v1:[^:]+$/.test(k)):null};
});
await page.screenshot({path:join(pkg,"runs","mva-debug.png")});
writeFileSync(join(here,"mva-debug.json"),JSON.stringify({activated,state,errors},null,2)+"\n");
console.log(JSON.stringify({activated,state,errors},null,2));
await context.close(); await browser.close();