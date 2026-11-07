// Draws pages of a PDF the way a viewer draws them (pdf.js in headless Chromium, canvas at 1 pixel per point) and writes one PNG per page, so that what an exported PDF looks like can be read by eye.
// A node http server on port 0 serves the PDF and node_modules/pdfjs-dist; nothing leaves the machine.
//   node render-pdf-pages.mjs <pdf> <out dir> <label> <pages, comma separated> [scale]
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join, resolve } from "node:path";
import { chromium } from "playwright";

const [pdfPath, outDir, label, pageList, scaleText = "1"] = process.argv.slice(2);
const pages = pageList.split(",").map(Number), scale = Number(scaleText);
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const pdfjsRoot = join(repoRoot, "node_modules", "pdfjs-dist");
mkdirSync(outDir, { recursive: true });
const types = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".pfb": "application/octet-stream", ".ttf": "font/ttf", ".bcmap": "application/octet-stream", ".wasm": "application/wasm" };
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff"><canvas id="c"></canvas>
<script type="module">
import * as pdfjsLib from "/pdfjs/build/pdf.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.mjs";
window.renderPage = async (n, scale) => {
  window.__doc ??= await pdfjsLib.getDocument({ url: "/pdf.pdf", standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise;
  const page = await window.__doc.getPage(n), viewport = page.getViewport({ scale }), c = document.getElementById("c");
  c.width = Math.ceil(viewport.width); c.height = Math.ceil(viewport.height);
  await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
  return { width: c.width, height: c.height, pages: window.__doc.numPages };
};
window.ready = true;
</script>`;
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (url === "/" || url === "/page.html") { res.writeHead(200, { "Content-Type": "text/html" }); res.end(html); return; }
  if (url === "/pdf.pdf") { res.writeHead(200, { "Content-Type": "application/pdf" }); res.end(readFileSync(pdfPath)); return; }
  if (url.startsWith("/pdfjs/")) {
    const file = resolve(pdfjsRoot, "." + url.slice("/pdfjs".length));
    if (file.startsWith(pdfjsRoot) && existsSync(file) && statSync(file).isFile()) { res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }); createReadStream(file).pipe(res); return; }
  }
  res.writeHead(404); res.end("not found");
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}/page.html`);
  await page.waitForFunction(() => window.ready === true);
  for (const n of pages) {
    const info = await page.evaluate(([n, s]) => window.renderPage(n, s), [n, scale]);
    await page.waitForTimeout(300);
    const file = join(outDir, `${label}-page-${String(n).padStart(2, "0")}.png`);
    await page.locator("#c").screenshot({ path: file });
    console.log(`page ${n} of ${info.pages}: ${info.width}x${info.height} px -> ${file}`);
  }
  if (errors.length) console.log("page errors:", errors.join(" | "));
} finally {
  await browser.close();
  server.close();
}
