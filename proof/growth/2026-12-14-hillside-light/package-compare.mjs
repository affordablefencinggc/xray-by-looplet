import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { join } from "node:path";
const dir=import.meta.dirname;
const out=join(dir,"../../../test-results/Hillside-Light");
mkdirSync(out,{recursive:true});
const html=readFileSync(join(dir,"compare.html"),"utf8").replace(/"([.a-z0-9/-]+\.png)"/g,(_,path)=>
  '"data:image/png;base64,'+readFileSync(join(dir,path)).toString("base64")+'"');
writeFileSync(join(out,"Compare.html"),html);
