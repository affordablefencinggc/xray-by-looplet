import {chromium} from "playwright";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
const file=readFileSync("test-results/Hillside-Light/Compare.html");
const browser=await chromium.launch({headless:true});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  // The full document including all four images is supplied from memory.
  await page.route("**/*",route=>route.request().isNavigationRequest()
    ?route.fulfill({contentType:"text/html",body:file}):route.fulfill({status:204}));
  await page.goto("https://review.invalid/");
  const cdp=await page.context().newCDPSession(page);
  const inject=readFileSync(process.env.USERPROFILE+"/.agents/skills/multi-view-audit/inject.js","utf8");
  const r=await cdp.send("Runtime.evaluate",{expression:inject+"\n;window.__mva.topLevel(false);"});
  assert.ok(!r.exceptionDetails);
  await page.waitForSelector('iframe[title="Multi-view audit device frame"]');
  const device = page.frames().find(f=>f.parentFrame()===page.mainFrame());
  const proof=async(label,frame,width)=>{
    await frame.waitForFunction(w=>innerWidth===w,width);
    const s=await frame.evaluate(async()=>{
      await Promise.all([...document.images].map(i=>i.decode()));
      return [innerWidth,innerHeight,document.documentElement.scrollWidth-innerWidth,document.querySelector("#split").value];
    });
    assert.equal(s[2],0);
    await page.screenshot({path:join(import.meta.dirname,"compare-"+label+".png")});
    console.log(label,s);
  };
  await device.locator("#split").press("ArrowLeft");
  await device.getByText("Golden",{exact:true}).click();
  await proof("phone",device,390);
  await page.evaluate(()=>window.__mva.tablet());
  await device.getByText("Dusk",{exact:true}).click();
  await device.locator("#split").press("Home");
  await proof("tablet",device,820);
  await page.evaluate(()=>window.__mva.close());
  const rect=await page.locator("figure").boundingBox();
  await page.mouse.move(rect.x+.34*rect.width,rect.y+rect.height/2);
  await page.mouse.down();
  await page.mouse.move(rect.x+.50*rect.width,rect.y+rect.height/2,{steps:4});
  await page.mouse.up();
  assert.equal(await page.locator("#split").inputValue(),"50");
  await proof("desktop",page,1440);
  assert.deepEqual(errors,[]);
  console.log("No console or page errors");
}finally{await browser.close()}
