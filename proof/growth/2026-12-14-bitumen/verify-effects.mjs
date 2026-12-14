import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {loadImage, createCanvas} from "@napi-rs/canvas";
import {bitumenMap} from "../../../src/studio/studyGround.ts";

function mapHash() {
  const map=bitumenMap();
  assert.equal(map.image.width,1024);
  assert.equal(map.image.height,1024);
  assert.ok(map.generateMipmaps);
  const hash=createHash("sha256").update(map.image.data).digest("hex");
  map.dispose();
  return hash;
}
const hash=mapHash();
assert.equal(mapHash(),hash);
console.log("Repeated aggregate map SHA-256",hash);

async function pixels(file) {
  const image=await loadImage(join(import.meta.dirname,file));
  assert.equal(image.width,1920);
  assert.equal(image.height,1080);
  const ctx=createCanvas(1920,1080).getContext("2d");
  ctx.drawImage(image,0,0);
  return ctx.getImageData(0,0,1920,1080).data;
}
const before=await pixels("../2026-12-14-hillside-light/after-study-facade.png");
const after=await pixels("after-study-facade.png");
// Leave a generous margin above the ground. The image comparison must
// retain the building and sky in the top half of the two full-size shots.
let mismatch=0;
for(let i=0;i<1920*540*4;i++)if(before[i]!==after[i])mismatch++;
console.log("Upper half changed channels", mismatch);
assert.equal(mismatch,0);
for (const [name,contains] of [
  ["Verge",(x,y)=>x>1100&&x<1780&&y+.154*x>944&&y+.154*x<998],
  ["Bitumen",(x,y)=>x>760&&x<1790&&y+.115*x>1080&&y>954]
]) {
  const measure = data=>{
    const values=[];
    for(let y=540;y<1080;y++)for(let x=0;x<1920;x++)if(contains(x,y)){
      const i=4*(y*1920+x);
      values.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
    }
    values.sort((a,b)=>a-b);
    const quantile=p=>Number(values[Math.floor(p*values.length)].toFixed(2));
    return {pixels:values.length,p10:quantile(.10),p50:quantile(.5),p90:quantile(.90),p95:quantile(.95)};
  };
  const a=measure(before),b=measure(after);
  console.log(name,"before",JSON.stringify(a),"after",JSON.stringify(b));
  assert.notDeepEqual(a,b);
}
