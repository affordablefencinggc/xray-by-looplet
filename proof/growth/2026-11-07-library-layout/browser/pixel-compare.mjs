// Before / after pixel comparison of the Project library captures at the two GATED sizes (wk-b12, 2026-11-07). Each PNG is decoded by the browser (canvas) and compared pixel by pixel;
// the result lists, per capture, the size, the number of differing pixels, the largest channel difference and the bounding box of the differences. The captures were made by
// library-layout.mjs with the ids replaced by a fixed text, so two runs of the same layout are identical.   node pixel-compare.mjs <labelA> <labelB>   (default before after)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const packageDir = join(import.meta.dirname, "..");
const [a, b] = [process.argv[2] ?? "before", process.argv[3] ?? "after"];
const SIZES = ["desktop-1280x800", "tablet-834x1112"], VIEWS = ["active", "bin"];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const results = [];
try {
  for (const size of SIZES) for (const view of VIEWS) {
    const pa = join(packageDir, "captures", a, size, view + ".png"), pb = join(packageDir, "captures", b, size, view + ".png");
    const r = await page.evaluate(async ({ x, y }) => {
      const load = (b64) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = "data:image/png;base64," + b64; });
      const [ia, ib] = await Promise.all([load(x), load(y)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { sameSize: false, a: [ia.width, ia.height], b: [ib.width, ib.height] };
      const draw = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height).data; };
      const da = draw(ia), db = draw(ib);
      let diff = 0, max = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let p = 0; p < da.length; p += 4) {
        const d = Math.max(Math.abs(da[p] - db[p]), Math.abs(da[p + 1] - db[p + 1]), Math.abs(da[p + 2] - db[p + 2]), Math.abs(da[p + 3] - db[p + 3]));
        if (d > 0) { diff++; if (d > max) max = d; const px = (p / 4) % ia.width, py = Math.floor(p / 4 / ia.width); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
      }
      return { sameSize: true, width: ia.width, height: ia.height, pixels: ia.width * ia.height, differingPixels: diff, maxChannelDifference: max, box: diff ? [x0, y0, x1, y1] : null };
    }, { x: readFileSync(pa).toString("base64"), y: readFileSync(pb).toString("base64") });
    results.push({ size, view, before: a, after: b, ...r });
    console.log(size, view, JSON.stringify(r));
  }
} finally { await browser.close(); }
const identical = results.every((r) => r.sameSize && r.differingPixels === 0);
writeFileSync(join(import.meta.dirname, `pixel-compare-${a}-${b}.json`), JSON.stringify({ schema: "xray.library-layout.pixel-compare/v1", compared: [a, b], identical, results }, null, 2) + "\n");
console.log(identical ? "IDENTICAL at both gated sizes, both views" : "DIFFERENT: see the JSON");
process.exit(identical ? 0 : 1);
