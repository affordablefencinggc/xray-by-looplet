// D-12 end to end: a PDF reader window follows the link of the issue-set PDF that the app exported when R2 was issued (d12-end-to-end.mjs, runs/<viewport>/issue-set-R2.pdf: A-101 carries two callouts to S-002, Detail 1 pinned to R1,
// which R2 supersedes, so it is printed SUPERSEDED and is not a link, and Detail 2 to the live S-002, which is a link). The PDF is opened in the pdf.js viewer (pdfjs-dist PDFViewer and PDFLinkService) in headless Chromium and in
// Chrome's own PDF viewer (the installed Chrome, headless), and read the way a person reads it:
//   - each viewer puts exactly one link over A-101's page, where the PDF says, with the bubble the reader drew on its canvas under it; a real mouse click on it takes the reader to the page of S-002 (its sheet number read from the page)
//   - a click on Detail 1's bubble (printed SUPERSEDED, not a link) goes nowhere
//   - the check can fail: the same run on a copy of the PDF whose link is pointed at the register page lands on that page and the run stops at the destination check (the --tampered run)
// The reader is a plain page that the harness serves itself from node's http module (pdfjs-dist's own files, no install, no app).
//
//   node reader-links.mjs                 follow the link of the PDFs the app journey exported (both sizes)
//   node reader-links.mjs --tampered      the same on a copy whose link goes to the register page: must stop at the destination check
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PDFArray, PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const tampered = process.argv.includes("--tampered");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, tampered ? "reader-links.red.json" : "reader-links.json");
const runsDir = tampered ? "runs-reader-red" : "runs-reader";
const pdfjsRoot = join(repoRoot, "node_modules", "pdfjs-dist");
const pdfjsVersion = JSON.parse(readFileSync(join(pdfjsRoot, "package.json"), "utf8")).version;
const MM = 72 / 25.4, A3 = [420, 297];

// ---- the PDF ---------------------------------------------------------------------------------------------------------------------------------
async function linksPerPage(bytes) {
  const doc = await PDFDocument.load(bytes);
  const refs = doc.getPages().map((page) => page.ref.toString());
  return doc.getPages().map((page) => {
    const found = [], annots = page.node.Annots();
    if (annots) for (let i = 0; i < annots.size(); i++) {
      const a = annots.lookup(i, PDFDict);
      if (a.get(PDFName.of("Subtype"))?.toString() !== "/Link") continue;
      found.push({ rect: a.lookup(PDFName.of("Rect"), PDFArray).asArray().map((n) => Number(n.toString())), goesToPage: refs.indexOf(a.lookup(PDFName.of("Dest"), PDFArray).get(0).toString()) });
    }
    return found;
  });
}
/** A copy of the PDF whose first link of the first sheet's page is pointed at page 1 (the register), by rewriting its destination with pdf-lib. */
async function pointFirstLinkAtRegister(bytes) {
  const doc = await PDFDocument.load(bytes), page = doc.getPage(1), annots = page.node.Annots();
  const a = annots.lookup(0, PDFDict), dest = a.lookup(PDFName.of("Dest"), PDFArray);
  dest.set(0, doc.getPage(0).ref);
  return new Uint8Array(await doc.save());
}

// ---- the reader page -------------------------------------------------------------------------------------------------------------------------
const READER = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>pdf.js viewer (D-12 reader check)</title>
<link rel="stylesheet" href="/pdfjs/web/pdf_viewer.css">
<style>
  html, body { margin: 0; height: 100%; background: #444; }
  #viewerContainer { position: absolute; inset: 0; overflow: auto; }
  /* The harness outlines the link elements the viewer makes, so a capture shows where they are. It is not in the PDF. */
  .annotationLayer .linkAnnotation > a { outline: 2px solid rgba(220, 38, 38, 0.95); outline-offset: -1px; }
</style></head>
<body><div id="viewerContainer"><div id="viewer" class="pdfViewer"></div></div>
<script type="module">
  import * as pdfjsLib from "/pdfjs/build/pdf.mjs";
  globalThis.pdfjsLib = pdfjsLib;
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/build/pdf.worker.mjs";
  const { PDFViewer, PDFLinkService, EventBus } = await import("/pdfjs/web/pdf_viewer.mjs");
  const log = (window.__log = []);
  for (const level of ["warn", "error"]) { const original = console[level].bind(console); console[level] = (...args) => { log.push(level + ": " + args.map(String).join(" ")); original(...args); }; }
  window.addEventListener("error", (e) => log.push("error: " + e.message));
  const eventBus = new EventBus(), linkService = new PDFLinkService({ eventBus });
  const viewer = new PDFViewer({ container: document.getElementById("viewerContainer"), viewer: document.getElementById("viewer"), eventBus, linkService, annotationMode: pdfjsLib.AnnotationMode.ENABLE });
  linkService.setViewer(viewer);
  window.__viewer = viewer; window.__eventBus = eventBus;
  eventBus.on("pagesinit", () => { viewer.currentScaleValue = "1.5"; });
  const doc = await pdfjsLib.getDocument({ url: "/document.pdf", standardFontDataUrl: "/pdfjs/standard_fonts/", verbosity: 0 }).promise;
  window.__doc = doc;
  viewer.setDocument(doc); linkService.setDocument(doc, null);
  eventBus.on("pagesloaded", () => { window.__ready = true; });
</script></body></html>`;

const MIME = { ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".html": "text/html", ".pdf": "application/pdf", ".wasm": "application/wasm", ".json": "application/json" };
/** Serve the reader page, the pdfjs-dist files and the one PDF, on an ephemeral port of the loopback address. */
function serve(getPdf) {
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const send = (status, body, type = "text/plain") => { response.writeHead(status, { "content-type": type, "cache-control": "no-store" }); response.end(body); };
    if (url.pathname === "/reader.html") return send(200, READER, "text/html; charset=utf-8");
    if (url.pathname === "/document.pdf") return send(200, getPdf(), "application/pdf");
    if (url.pathname.startsWith("/pdfjs/")) {
      const relative = url.pathname.slice("/pdfjs/".length);
      const file = resolve(pdfjsRoot, relative);
      if (!file.startsWith(pdfjsRoot) || !existsSync(file)) return send(404, "not found");
      return send(200, readFileSync(file), MIME[extname(file)] ?? "application/octet-stream");
    }
    send(404, "not found");
  });
  return new Promise((resolveStart) => server.listen(0, "127.0.0.1", () => resolveStart({ server, port: server.address().port })));
}

// ---- the evidence ----------------------------------------------------------------------------------------------------------------------------
const evidence = makeEvidence({ schema: "xray.d12-end-to-end.reader-links/v1", baseUrl: "http://127.0.0.1:<ephemeral>/reader.html", mode: tampered ? "tampered-copy" : "green", repoRoot, sourcePaths: ["src/studio/architect/sheets.ts", "src/studio/architect/sheetCallouts.ts"] });
evidence.readers = [{ name: "pdf.js viewer", library: "pdfjs-dist", version: pdfjsVersion, components: "PDFViewer, PDFLinkService, EventBus (web/pdf_viewer.mjs)", browser: "Playwright chromium, headless" }, { name: "Chrome's built-in PDF viewer", browser: "the installed Chrome (channel chrome), headless", note: "driven through its page selector and real mouse clicks; the page it lands on is read back from its page selector" }];
evidence.notRun = ["Acrobat", "Preview", "Edge", "Firefox", "a phone or tablet reader app"];
const shotFn = shotWriter({ packageDir, evidence, red: tampered, redDir: runsDir });
const shot = (page, run, file, kind) => shotFn(page, run, tampered ? file : "reader/" + file, kind); // green captures go to runs/<viewport>/reader/, red ones to runs-reader-red/<viewport>/
function keep(vp, name, bytes, kind) {
  const relative = `${runsDir}/${vp.name}/${name}`;
  mkdirSync(join(packageDir, runsDir, vp.name), { recursive: true });
  writeFileSync(join(packageDir, relative), bytes);
  evidence.exports.push({ kind, file: relative, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
}
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

/** What the viewer shows now: the current page number, and the text of that page's text layer. */
const reading = (page) => page.evaluate(() => {
  const viewer = window.__viewer, n = viewer.currentPageNumber, div = viewer.getPageView(n - 1).div;
  return { page: n, text: (div.querySelector(".textLayer")?.innerText ?? "").replace(/\s+/g, " ").trim() };
});
/** Go to a page by the viewer's own API and wait until its annotation layer and canvas are drawn. */
async function showPage(page, n) {
  await page.evaluate((target) => { window.__viewer.currentPageNumber = target; }, n);
  await page.waitForFunction((target) => { const v = window.__viewer.getPageView(target - 1); return v?.renderingState === 3 && v.div.querySelector(".annotationLayer") && v.div.querySelector(".textLayer span"); }, n, { timeout: 30000 });
  await page.waitForTimeout(400);
}
/** The link elements the viewer made on a page, and where they are on screen (CSS pixels). */
const linkElements = (page, n) => page.evaluate((target) => {
  const div = window.__viewer.getPageView(target - 1).div;
  return [...div.querySelectorAll(".annotationLayer section.linkAnnotation > a")].map((a) => { const r = a.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, href: a.getAttribute("href") }; });
}, n);
/** The box of the dark pixels (the ring a callout is drawn with) inside a region of the page's canvas, as fractions of the region, or null. The region is in PDF points from the page's bottom-left corner. */
const ringBox = (page, n, [x0, y0, x1, y1], pagePts) => page.evaluate(([target, box, size]) => {
  const view = window.__viewer.getPageView(target - 1), canvas = view.div.querySelector("canvas"), k = canvas.width / size[0];
  const left = Math.floor(box[0] * k), top = Math.floor((size[1] - box[3]) * k), width = Math.ceil((box[2] - box[0]) * k), height = Math.ceil((box[3] - box[1]) * k);
  const data = canvas.getContext("2d").getImageData(left, top, width, height).data;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4, lum = 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]; if (data[i + 3] > 0 && lum < 110) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); } }
  return Number.isFinite(minX) ? { k, centreX: (left + (minX + maxX + 1) / 2) / k, centreY: size[1] - (top + (minY + maxY + 1) / 2) / k, widthPts: (maxX - minX + 1) / k, heightPts: (maxY - minY + 1) / k } : null;
}, [n, [x0, y0, x1, y1], pagePts]);

async function pdfjsRun(vp, pdfBytes) {
  const checks = [], errors = [];
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const { server, port } = await serve(() => Buffer.from(pdfBytes));
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } }), page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  try {
    const links = await linksPerPage(pdfBytes);
    const pageSizes = await (async () => { const doc = await PDFDocument.load(pdfBytes); return doc.getPages().map((p) => p.getSize()); })();
    ok("the exported PDF holds a register page and two sheets, with one link annotation (Detail 2, to S-002) on A-101's page and none elsewhere", links.length === 3 && links[0].length === 0 && links[1].length === 1 && links[2].length === 0, JSON.stringify(links.map((l) => l.map((x) => x.goesToPage))));
    await page.goto(`http://127.0.0.1:${port}/reader.html`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
    ok("the reader opened the PDF: three pages", (await page.evaluate(() => window.__viewer.pagesCount)) === 3);
    await showPage(page, 2);
    const here = await reading(page);
    ok("the reader is on A-101's page, whose own sheet number is in its text", here.page === 2 && /A-101/.test(here.text) && !/S-002 \/ REV/.test(here.text), here.text.slice(0, 160));
    ok("A-101's page text holds Detail 1, Detail 2 and the word SUPERSEDED once", /Detail 1/.test(here.text) && /Detail 2/.test(here.text) && (here.text.match(/SUPERSEDED/g) ?? []).length === 1, here.text.slice(0, 200));
    const els = await linkElements(page, 2);
    ok("the reader made one link element over A-101's page, and none over Detail 1", els.length === 1, JSON.stringify(els));
    const geometry = await page.evaluate(() => { const v = window.__viewer.getPageView(1), r = v.div.querySelector(".annotationLayer").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const link = links[1][0], pts = pageSizes[1];
    const expected = { x: geometry.x + (link.rect[0] / pts.width) * geometry.w, y: geometry.y + ((pts.height - link.rect[3]) / pts.height) * geometry.h, w: ((link.rect[2] - link.rect[0]) / pts.width) * geometry.w, h: ((link.rect[3] - link.rect[1]) / pts.height) * geometry.h };
    ok("the reader put its element where the PDF's box is (within 1.5 px)", near(els[0].x, expected.x, 1.5) && near(els[0].y, expected.y, 1.5) && near(els[0].w, expected.w, 1.5) && near(els[0].h, expected.h, 1.5), JSON.stringify({ placed: els[0], expected }));
    const ring = await ringBox(page, 2, [link.rect[0] - 6, link.rect[1] - 6, link.rect[2] + 6, link.rect[3] + 6], [pts.width, pts.height]);
    const cx = (link.rect[0] + link.rect[2]) / 2, cy = (link.rect[1] + link.rect[3]) / 2;
    ok("the bubble the reader drew on its canvas is under it (the ring's centre is the box's centre within 0.5 pt, its size 12 mm within 1.5 pt)", ring && near(ring.centreX, cx, 0.5) && near(ring.centreY, cy, 0.5) && near(ring.widthPts, 12 * MM, 1.5) && near(ring.heightPts, 12 * MM, 1.5), JSON.stringify({ ring, cx, cy }));
    await page.evaluate(({ y, h }) => { const c = document.getElementById("viewerContainer"), r = c.getBoundingClientRect(); c.scrollBy({ top: y + h / 2 - (r.top + r.height / 2) }); }, { y: els[0].y, h: els[0].h });
    await page.mouse.move(2, 2); await page.waitForTimeout(500);
    await shot(page, vp.name, "r1-reader-a101-link.png", "pdf.js viewer on A-101's page of the issue-set PDF: the one link element outlined in red over Detail 2's bubble; Detail 1 above it, printed SUPERSEDED, has none");
    const now = (await linkElements(page, 2))[0];
    await page.mouse.move(now.x + now.w / 2, now.y + now.h / 2); await page.mouse.down(); await page.mouse.up();
    await page.waitForFunction(() => window.__viewer.currentPageNumber !== 2, null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(600);
    const first = await reading(page);
    ok("a real click on the link takes the reader to the page of S-002, whose own sheet number is in its text", first.page === 3 && /S-002/.test(first.text), JSON.stringify({ page: first.page, text: first.text.slice(0, 160) }));
    ok("and the PDF's own link destination, read from the file, is that third page", links[1][0].goesToPage === 2, JSON.stringify(links[1][0]));
    await shot(page, vp.name, "r2-reader-after-click.png", "the reader after the click on Detail 2's link: page 3 of 3, sheet S-002");
    // Detail 1 is printed SUPERSEDED and is not a link: its text is under the pointer, no link element is, and the reader stays where it is.
    await showPage(page, 2);
    await page.mouse.move(2, 2);
    const detailPoint = () => page.evaluate(() => {
      const view = window.__viewer.getPageView(1), span = [...view.div.querySelectorAll(".textLayer span")].find((s) => s.textContent.trim() === "Detail 1");
      if (!span) return null;
      span.scrollIntoView({ block: "center", inline: "center" });
      const r = span.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    ok("Detail 1 is printed on A-101's page (its tag is in the reader's text)", Boolean(await detailPoint()));
    await page.waitForTimeout(400);
    const point = await detailPoint();
    const under = await page.evaluate(({ x, y }) => document.elementsFromPoint(x, y).some((e) => e.matches?.(".linkAnnotation, .linkAnnotation > a")), point);
    ok("and there is no link element under it", under === false);
    await shot(page, vp.name, "r3-reader-not-a-link.png", "A-101's page in the reader scrolled to Detail 1, printed SUPERSEDED: no red link outline on it");
    await page.mouse.move(point.x, point.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(800);
    const stay = await reading(page);
    ok("a click on it goes nowhere: the reader is still on A-101's page", stay.page === 2 && /A-101/.test(stay.text), JSON.stringify({ page: stay.page }));
    const log = await page.evaluate(() => window.__log);
    ok("the reader logged no error", errors.length === 0 && !log.some((l) => l.startsWith("error")), JSON.stringify({ errors, log: log.slice(0, 5) }));
    evidence.runs.push({ name: vp.name, scenario: tampered ? "reader-pdfjs-tampered" : "reader-pdfjs", viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, readerLog: log, browser: browser.version() });
    console.log(`[${vp.name}] pdf.js viewer: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, tampered ? "r-red-state.png" : "r-failure.png", "the reader at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, scenario: tampered ? "reader-pdfjs-tampered" : "reader-pdfjs", viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error), browser: browser.version() });
    if (tampered) { console.log(`[${vp.name}] pdf.js viewer on the tampered copy: stopped as expected at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close(); await browser.close(); server.close();
  }
}

// ---- Chrome's own PDF viewer -----------------------------------------------------------------------------------------------------------------
/** The ring-shaped dark components of about a callout bubble's size in a screenshot (8-neighbour connected components of the pixels darker than 225 in luminance, round, 14 to 90 px across and holding 12 to 40 percent of their box, keeping those at least 85 percent as wide as the widest), found in a page of their own so the screenshot is decoded by the browser. */
const findBubbles = (scanner, png) => scanner.evaluate(async (b64) => {
  const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
  const dark = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) dark[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2] < 225 ? 1 : 0;
  const seen = new Uint8Array(width * height), found = [], top = 62; // below the viewer's toolbar
  for (let y0 = top; y0 < height; y0++) for (let x0 = 0; x0 < width; x0++) {
    const s = y0 * width + x0; if (!dark[s] || seen[s]) continue;
    let minX = x0, maxX = x0, minY = y0, maxY = y0, count = 0; const stack = [s]; seen[s] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % width, y = (p - x) / width; count++;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < top || nx >= width || ny >= height) continue; const q = ny * width + nx; if (dark[q] && !seen[q]) { seen[q] = 1; stack.push(q); } }
    }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    const share = count / (w * h); // a ring with its divider is about a fifth of its box; a filled disc is three quarters, a line or a block of hatching is something else
    if (w >= 14 && w <= 90 && Math.abs(w - h) <= 3 && share >= 0.12 && share <= 0.4) found.push({ cx: (minX + maxX + 1) / 2, cy: (minY + maxY + 1) / 2, w, h });
  }
  // The callout bubbles are the largest rings on the page (12 mm across); the smaller ones are the grid-line bubbles.
  const biggest = Math.max(0, ...found.map((k) => k.w));
  return found.filter((k) => k.w >= 0.85 * biggest);
}, png.toString("base64"));

async function chromeRun(vp, pdfBytes) {
  const checks = [], errors = [];
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  const { server, port } = await serve(() => Buffer.from(pdfBytes));
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  // The screenshots are decoded in a page of a context of its own, so that no second tab takes the keyboard focus from the viewer.
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } }), page = await context.newPage();
  const scanContext = await browser.newContext(), scanner = await scanContext.newPage();
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  const scenario = tampered ? "reader-chrome-tampered" : "reader-chrome";
  try {
    await page.goto(`http://127.0.0.1:${port}/document.pdf`, { waitUntil: "load" });
    // The viewer is an extension page inside the tab; wait for its frame and for its page selector to read 1.
    for (let i = 0; i < 60 && !page.frames().some((f) => f.url().startsWith("chrome-extension://")); i++) await page.waitForTimeout(250);
    const viewer = page.frames().find((f) => f.url().startsWith("chrome-extension://"));
    if (viewer) await viewer.locator("viewer-page-selector input").waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2500);
    ok("Chrome opened the PDF in its own viewer (the PDF viewer extension page and its page selector are there)", Boolean(viewer) && (await viewer.locator("viewer-page-selector input").count()) === 1, page.frames().map((f) => f.url().slice(0, 60)).join(" | "));
    const selector = viewer.locator("viewer-page-selector input"), pageNumber = async () => Number(await selector.inputValue());
    const goTo = async (n) => { await selector.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(n)); await page.keyboard.press("Enter"); await page.waitForTimeout(1200); };
    const away = () => page.mouse.move(2, 400); // pointer out of the way
    // At the width-fitting zoom the whole of the second and third pages can be in the window at tablet size, so a link to the third would change nothing on screen: read at 100%, where a page is taller than the window and the page selector names the page at the top.
    const zoom = viewer.locator("input[aria-label='Zoom level']");
    await zoom.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("100"); await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
    ok("the zoom is 100%", (await zoom.inputValue()) === "100%", await zoom.inputValue());
    ok("the viewer shows page 1 of 3", (await pageNumber()) === 1 && (await viewer.locator("viewer-page-selector #pagelength").textContent()).trim() === "3", String(await pageNumber()));
    await goTo(2); await away(); await page.waitForTimeout(300);
    ok("it is on page 2, A-101's page", (await pageNumber()) === 2, String(await pageNumber()));
    const png = await page.screenshot();
    keep(vp, "c1-chrome-viewer-a101.png", png, "Chrome's own PDF viewer on A-101's page of the issue-set PDF");
    // Detail 2's bubble is a solid ring and is found as one. Detail 1's outline is dashed (it is SUPERSEDED), so it is not a closed ring at this zoom: it is placed 50 mm above Detail 2 (the places the journey gave them) and drawn marks are looked for there.
    const darkAround = (cx, cy, half) => scanner.evaluate(async ([b64, x, y, h]) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const { data } = g.getImageData(Math.max(0, Math.floor(x - h)), Math.max(0, Math.floor(y - h)), Math.ceil(2 * h), Math.ceil(2 * h));
      let n = 0; for (let i = 0; i < data.length; i += 4) if (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2] < 160) n++;
      return n;
    }, [png.toString("base64"), cx, cy, half]);
    const found = await findBubbles(scanner, png);
    ok("Chrome drew Detail 2's bubble as a ring on A-101's page", found.length === 1, JSON.stringify(found));
    const lower = found[0], mmToPx = (lower.w - 1) / 12, upper = { cx: lower.cx, cy: lower.cy - 50 * mmToPx };
    const marks = await darkAround(upper.cx, upper.cy, 6 * mmToPx);
    ok("Detail 1's dashed bubble is drawn 50 mm above it: there are dark marks within 6 mm of that place (a position by geometry, not a detected ring)", marks > 60, JSON.stringify({ marks, upper }));
    // The click on Detail 2's callout, the link.
    await page.mouse.move(lower.cx, lower.cy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(1500);
    const first = await pageNumber();
    await away(); await page.waitForTimeout(300);
    keep(vp, "c2-chrome-viewer-after-click.png", await page.screenshot(), "Chrome's own PDF viewer after the click on Detail 2's callout");
    ok("a real click on Detail 2's callout takes Chrome's viewer to page 3, the page of S-002", first === 3, String(first));
    // The click on Detail 1, printed SUPERSEDED and not a link.
    await goTo(2); await away(); await page.waitForTimeout(300);
    const again = await findBubbles(scanner, await page.screenshot());
    ok("back on page 2 the ring is where it was", again.length === 1 && near(again[0].cx, lower.cx, 2) && near(again[0].cy, lower.cy, 2), JSON.stringify(again));
    await page.mouse.move(upper.cx, upper.cy); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(1500);
    ok("a click on Detail 1's callout, which is printed SUPERSEDED and is not a link, goes nowhere: Chrome's viewer is still on page 2", (await pageNumber()) === 2, String(await pageNumber()));
    ok("the viewer page raised no error", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, browser: browser.version() });
    console.log(`[${vp.name}] Chrome's viewer: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await page.screenshot().then((png) => keep(vp, tampered ? "c-red-state.png" : "c-failure.png", png, "Chrome's viewer at the check that failed")).catch(() => {});
    evidence.runs.push({ name: vp.name, scenario, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error), browser: browser.version() });
    if (tampered) { console.log(`[${vp.name}] Chrome's viewer on the tampered copy: stopped as expected at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close(); await scanContext.close(); await browser.close(); server.close();
  }
}

let failure = null;
try {
  const stops = [];
  for (const vp of runViewports) {
    const source = join(packageDir, "runs", vp.name, "issue-set-R2.pdf");
    assert.ok(existsSync(source), `run d12-end-to-end.mjs first: ${source} is the PDF the app exported`);
    const original = readFileSync(source);
    evidence.sources = [...(evidence.sources ?? []), { file: `runs/${vp.name}/issue-set-R2.pdf`, bytes: original.length, sha256: sha(original) }];
    let bytes = original;
    if (tampered) { bytes = await pointFirstLinkAtRegister(original); keep(vp, "issue-set-R2-first-link-to-register.pdf", Buffer.from(bytes), "the issue-set PDF with its first link pointed at the register page"); }
    stops.push({ vp: vp.name, reader: "pdf.js", failedAt: await pdfjsRun(vp, bytes) });
    stops.push({ vp: vp.name, reader: "Chrome", failedAt: await chromeRun(vp, bytes) });
  }
  if (tampered) {
    const wanted = { "pdf.js": "a real click on the link takes the reader to the page of S-002, whose own sheet number is in its text", Chrome: "a real click on Detail 2's callout takes Chrome's viewer to page 3, the page of S-002" };
    assert.ok(stops.every((s) => s.failedAt === wanted[s.reader]), "the tampered copy must stop at the destination check in each reader at every size: " + JSON.stringify(stops));
    evidence.redFailures = stops;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  finish(evidence, resultPath, failure);
  console.log((tampered ? "READER LINKS TAMPERED RUN " : "READER LINKS RUN ") + evidence.result);
}
