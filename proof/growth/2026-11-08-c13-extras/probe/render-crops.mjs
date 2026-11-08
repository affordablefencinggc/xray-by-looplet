// C-13 extras, the crop step. Draws a 40 x 25 mm WINDOW OF PAPER from the PDFs the browser journey downloaded, the way a PDF viewer draws it (pdf.js in headless Chromium, a canvas at the given pixels per point),
// with the default weights on the left and the declared table (cut outlines 0.5 mm, hatching 0.09 mm, dimensions 0.18 mm) on the right, so what a reader sees at 100 percent can be looked at by eye.
// Derived from proof/growth/2026-11-06-c13-alteration-pdf/browser/render-pdf-pages.mjs (same node http server on port 0 serving the PDF and node_modules/pdfjs-dist; nothing leaves the machine);
// the new part is the crop: pdf.js is given a viewport offset so that the canvas is exactly the window.
//
//   node render-crops.mjs            reads ../runs/<viewport>/crop-geometry.json and the PDFs beside it, writes ../crops/<viewport>/<view>-1to<scale>-<mag>pct.png and ../crops/crops.json
//
// 100 percent is what a viewer shows at "100 %" on a normal screen: 96 pixels per inch, 4/3 pixels per point. 600 percent is 8 pixels per point.
// A window of paper (not of model) is drawn so that the three scales show the SAME piece of paper: at 1:50 it holds 2 x 1.25 m of building, at 1:200 it holds 8 x 5 m.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const packageDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const pdfjsRoot = join(repoRoot, "node_modules", "pdfjs-dist");
const MAGS = [{ pct: 100, k: 96 / 72 }, { pct: 600, k: 8 }];
const VIEWS = ["plan", "section", "east"], SCALES = [50, 100, 200];
const types = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".pfb": "application/octet-stream", ".ttf": "font/ttf", ".bcmap": "application/octet-stream", ".wasm": "application/wasm" };

// The runs to draw and the PDF each panel comes from.
const runsDir = join(packageDir, "runs"), pdfs = new Map(), jobs = [];
for (const name of readdirSync(runsDir).filter((n) => existsSync(join(runsDir, n, "crop-geometry.json")))) {
  const geometry = JSON.parse(readFileSync(join(runsDir, name, "crop-geometry.json"), "utf8"));
  for (const scale of SCALES) for (const kind of ["default", "declared"]) {
    const id = `${name}|${kind}|${scale}`, file = join(runsDir, name, `export-${kind}-1to${scale}.pdf`);
    if (!existsSync(file)) throw new Error("missing " + file);
    pdfs.set(id, file);
  }
  for (const view of VIEWS) for (const scale of SCALES) for (const mag of MAGS) {
    const crop = geometry.crops[scale].find((c) => c.view === view);
    jobs.push({ run: name, view, scale, mag, crop });
  }
}
if (!jobs.length) throw new Error("no runs with crop-geometry.json under " + runsDir);
const ids = [...pdfs.keys()];

const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">
<script type="module">
import * as pdfjsLib from "/pdfjs/build/pdf.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.mjs";
const docs = new Map();
const load = (n) => { if (!docs.has(n)) docs.set(n, pdfjsLib.getDocument({ url: "/pdf/" + n + ".pdf", standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise); return docs.get(n); };
window.version = pdfjsLib.version;
window.montage = async ({ panels, k, title }) => {
  const rendered = [];
  for (const p of panels) {
    const doc = await load(p.n), page = await doc.getPage(1), H = page.view[3] - page.view[1], w = Math.ceil((p.win.right - p.win.left) * k), h = Math.ceil((p.win.top - p.win.bottom) * k);
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    const viewport = page.getViewport({ scale: k, offsetX: -p.win.left * k, offsetY: -(H - p.win.top) * k });
    await page.render({ canvasContext: ctx, viewport }).promise;
    rendered.push({ canvas, label: p.label, w, h });
  }
  const gap = 14, head = 20, cap = 20, W = Math.max(480, rendered.reduce((a, r) => a + r.w, 0) + gap * (rendered.length - 1)), Hh = head + cap + Math.max(...rendered.map((r) => r.h));
  const out = document.createElement("canvas"); out.width = W; out.height = Hh;
  const o = out.getContext("2d"); o.fillStyle = "#fff"; o.fillRect(0, 0, W, Hh);
  o.fillStyle = "#222"; o.font = "13px Arial, sans-serif"; o.textBaseline = "middle"; o.fillText(title, 4, head / 2);
  let x = 0;
  for (const r of rendered) {
    o.fillStyle = "#222"; o.fillText(r.label, x + 4, head + cap / 2);
    o.drawImage(r.canvas, x, head + cap);
    o.strokeStyle = "#999"; o.lineWidth = 1; o.strokeRect(x + 0.5, head + cap + 0.5, r.w - 1, r.h - 1);
    x += r.w + gap;
  }
  return { dataUrl: out.toDataURL("image/png"), width: W, height: Hh };
};
window.ready = true;
</script>`;
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (url === "/" || url === "/page.html") { res.writeHead(200, { "Content-Type": "text/html" }); res.end(html); return; }
  if (url.startsWith("/pdf/") && url.endsWith(".pdf")) {
    const file = pdfs.get(url.slice(5, -4));
    if (file) { res.writeHead(200, { "Content-Type": "application/pdf" }); res.end(readFileSync(file)); return; }
  }
  if (url.startsWith("/pdfjs/")) {
    const file = resolve(pdfjsRoot, "." + url.slice("/pdfjs".length));
    if (file.startsWith(pdfjsRoot) && existsSync(file) && statSync(file).isFile()) { res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }); createReadStream(file).pipe(res); return; }
  }
  res.writeHead(404); res.end("not found");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
const written = [];
try {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}/page.html`);
  await page.waitForFunction(() => window.ready === true);
  const version = await page.evaluate(() => window.version);
  console.log("pdf.js " + version);
  for (const job of jobs) {
    const win = job.crop.windowPt, wMm = Math.round(((win.right - win.left) * 25.4) / 72), hMm = Math.round(((win.top - win.bottom) * 25.4) / 72);
    const result = await page.evaluate((a) => window.montage(a), {
      k: job.mag.k,
      title: `${job.view} 1:${job.scale}, the same ${wMm} x ${hMm} mm of paper, at ${job.mag.pct} % (${Math.round(job.mag.k * 1000) / 1000} px per pt)`,
      panels: [
        { n: `${job.run}|default|${job.scale}`, label: "default weights", win },
        { n: `${job.run}|declared|${job.scale}`, label: "declared table", win },
      ],
    });
    const dir = join(packageDir, "crops", job.run); mkdirSync(dir, { recursive: true });
    const file = join(dir, `${job.view}-1to${job.scale}-${job.mag.pct}pct.png`), bytes = Buffer.from(result.dataUrl.split(",")[1], "base64");
    writeFileSync(file, bytes);
    written.push({ file: `crops/${job.run}/${job.view}-1to${job.scale}-${job.mag.pct}pct.png`, viewport: job.run, view: job.view, scale: job.scale, magnificationPercent: job.mag.pct, pxPerPt: job.mag.k, width: result.width, height: result.height, windowPt: win, anchorModelMm: job.crop.anchorModelMm, anchorIsWallCorner: job.crop.anchorIsWallCorner, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  writeFileSync(join(packageDir, "crops", "crops.json"), JSON.stringify({ renderer: "pdf.js " + version + " in headless Chromium", hundredPercent: "96 px per inch = 4/3 px per pt", crops: written }, null, 2) + "\n");
  console.log(`${written.length} crops written`);
  // Do the two browser runs' PDFs draw the same crops? (They hold the same marks, so the pictures should be byte-identical.)
  const byName = new Map();
  for (const w of written) { const key = w.file.split("/").slice(2).join("/"); (byName.get(key) ?? byName.set(key, []).get(key)).push(w); }
  const same = [...byName.values()].filter((v) => v.length > 1 && v.every((x) => x.sha256 === v[0].sha256)).length, total = [...byName.values()].filter((v) => v.length > 1).length;
  console.log(`crops drawn from both viewports' PDFs that are byte-identical: ${same} of ${total}`);
  if (errors.length) console.log("page errors:", errors.join(" | "));
} finally {
  await browser.close();
  server.close();
}
