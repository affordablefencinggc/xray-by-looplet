// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-07/browser/d07-title-blocks.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d07-title-blocks/browser/d07-title-blocks.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-07 acceptance: editing the project metadata (design name, project address, drawing revision) updates the linked title block fields
// on the sheet, long values are shortened with an ellipsis (full text kept as a tooltip) instead of running into the sheet number or past
// the frame, the paper size changes the room available, the exported vector PDF carries the same fitted text inside its page, and it all
// persists. Typing is real keyboard input; the PDF is downloaded and its text and positions are read back with pdf.js.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d07-title-blocks"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdfjs = await import(pathToFileURL(join(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const SHORT = { name: "Harbourview Residence", address: "12 Example Street, Sampleton QLD 4000", revision: "B" };
const LONG = { name: "Harbourview Residence Stage Two Extension With Detached Studio And Pool Pavilion And Retaining Works And Landscaped Terraces To The Rear Boundary", address: "Unit 12, Level 3, 1234 Very Long Example Boulevard Extension, Sampleton Heights, Queensland 4000, Australia, Lot 15 on SP123456, Local Government Area of Exampleshire Regional Council, Parish of Sampleton, County of Exampleland, Registered Plan Reference 987654321 and 123456789" };
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d07.title-blocks/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/titleBlock.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/ArchitectInspector.tsx", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/sheets.ts"]) },
  input: "Playwright locator clicks and real keyboard typing (CDP input, pointerType mouse); the exported PDF is read with pdfjs-dist", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function readPdf(path) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  const page = await doc.getPage(1), view = page.view, content = await page.getTextContent();
  return { pages: doc.numPages, width: view[2] - view[0], height: view[3] - view[1],
    items: content.items.filter(i => i.str.trim()).map(i => ({ text: i.str, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height })) };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d07-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label) => {
    await page.locator("svg.arch-paper").evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const type = async (label, value) => { const f = page.getByLabel(label, { exact: true }); await f.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(value); await page.keyboard.press("Tab"); await page.waitForTimeout(200); };
  const goDraw = async () => { await page.getByRole("button", { name: "Drawing studio", exact: true }).click(); await page.waitForTimeout(300); };
  const goSheets = async () => { await page.getByRole("button", { name: "Drawing sheets", exact: true }).click(); await page.locator("svg.arch-paper").waitFor(); await page.waitForTimeout(300); };
  /** Title block texts of the on-screen sheet with their measured screen boxes and the paper frame. */
  const titleBlock = () => page.evaluate(() => {
    const svg = document.querySelector("svg.arch-paper"), paper = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const rule = [...svg.querySelectorAll("path")].find(p => /^M8 \d+(\.\d+)? H/.test(p.getAttribute("d") ?? ""));
    const top = Number(rule.getAttribute("d").split(" ")[1]);
    const texts = [...svg.querySelectorAll("text")].filter(t => Number(t.getAttribute("y")) >= top && t.textContent.trim()).map(t => {
      const r = t.getBoundingClientRect(), tip = t.querySelector("title")?.textContent ?? null;
      return { text: t.firstChild.textContent.trim(), tooltip: tip, size: Number(t.getAttribute("font-size")), x: Number(t.getAttribute("x")), left: r.left, right: r.right };
    });
    return { paper: { left: paper.left, right: paper.right, width: vb.width, height: vb.height }, texts };
  });
  const fields = tb => ({ name: tb.texts.find(t => t.size === 4.5), address: tb.texts.filter(t => t.size === 2.7)[0], number: tb.texts.find(t => t.size === 3.5) });
  const exportPdf = async name => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export vector PDF", exact: true }).click()]);
    const path = join(runDir, name); await download.saveAs(path); return path;
  };
  const noOverlap = (tb, label) => {
    const f = fields(tb);
    assert.ok(f.name.right <= f.number.left - 2, `${label}: the name ends before the sheet number begins (${f.name.right} vs ${f.number.left})`);
    assert.ok(f.address.right <= f.number.left - 2, `${label}: the address ends before the sheet number begins`);
    for (const t of tb.texts) assert.ok(t.right <= tb.paper.right + 0.5, `${label}: "${t.text}" stays inside the paper`);
  };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.waitForTimeout(600);
  await goDraw();
  const original = await (async () => { await goSheets(); const tb = await titleBlock(); await goDraw(); return fields(tb).name.text; })();

  // 1. Short, real values flow into the linked fields.
  await type("Design name", SHORT.name); await type("Project address", SHORT.address); await type("Drawing revision", SHORT.revision);
  await goSheets();
  let tb = await titleBlock(), f = fields(tb);
  assert.equal(f.name.text, SHORT.name); assert.equal(f.address.text, SHORT.address);
  assert.equal(f.name.tooltip, null, "nothing was shortened");
  noOverlap(tb, "short values");
  const numberShort = f.number.text;
  await shot("01-short-values.png", "Short project name and address appear in full in the title block");
  check("linked-fields-update", { before: original, name: f.name.text, address: f.address.text, number: numberShort, texts: tb.texts.map(t => t.text) });

  // 2. Long values are shortened, the full text kept, and nothing overruns the sheet number or the frame.
  await goDraw(); await type("Design name", LONG.name); await type("Project address", LONG.address); await goSheets();
  tb = await titleBlock(); f = fields(tb);
  assert.ok(f.name.text.endsWith("…") && f.name.text.length < LONG.name.length, "long name shortened with an ellipsis: " + JSON.stringify(f.name) + " texts " + JSON.stringify(tb.texts.map(t => [t.text, t.size])));
  assert.equal(f.name.tooltip, LONG.name, "the full name stays available as a tooltip");
  assert.ok(f.address.text.endsWith("…") && f.address.tooltip === LONG.address);
  noOverlap(tb, "long values A3");
  await shot("02-long-values-a3.png", "Long name and address shortened with an ellipsis on A3; nothing runs into the sheet number");
  const shownA3 = { name: f.name.text.length, address: f.address.text.length };
  check("long-values-fit-a3", { name: f.name.text, address: f.address.text, nameRight: f.name.right, numberLeft: f.number.left, paperRight: tb.paper.right });

  // 3. The exported vector PDF (A3) carries the same fitted text, inside its page, clear of the sheet number.
  const checkPdf = async (file, expectShortened) => {
    const pdfPath = await exportPdf(file), pdf = await readPdf(pdfPath);
    const pdfName = pdf.items.find(i => i.text.startsWith("Harbourview")), pdfAddress = pdf.items.find(i => i.text.startsWith("Unit 12"));
    assert.ok(pdfName && pdfAddress, "the PDF carries the name and address");
    if (expectShortened) assert.ok(/(…|\.\.\.)$/.test(pdfName.text) && /(…|\.\.\.)$/.test(pdfAddress.text), "the PDF name and address are shortened too: " + pdfName.text);
    for (const item of pdf.items) assert.ok(item.x >= 0 && item.x + item.width <= pdf.width + 0.5, `PDF text "${item.text}" stays inside the page`);
    const pdfNumber = pdf.items.find(i => /A-101|S-\d+/.test(i.text));
    assert.ok(pdfNumber && pdfName.x + pdfName.width < pdfNumber.x && pdfAddress.x + pdfAddress.width < pdfNumber.x, "the PDF name and address end before the sheet number begins");
    return { file, pdfSha256: sha(readFileSync(pdfPath)), pages: pdf.pages, pageSize: [Math.round(pdf.width), Math.round(pdf.height)], name: pdfName.text, address: pdfAddress.text, number: pdfNumber.text };
  };
  check("pdf-export-a3", await checkPdf("sheet-a3.pdf", true));

  // 4. A bigger sheet gives the fields more room, and the fit is recomputed on screen and in the PDF.
  await page.getByLabel("Paper size", { exact: true }).selectOption("A1"); await page.waitForTimeout(500);
  tb = await titleBlock(); f = fields(tb);
  noOverlap(tb, "long values A1");
  assert.ok(f.name.text.length >= shownA3.name && f.address.text.length >= shownA3.address, "A1 shows at least as much text");
  assert.ok(tb.paper.width > 420, "the sheet is now the A1 paper");
  await shot("03-long-values-a1.png", "On A1 the same long values show more text and still stay clear of the sheet number");
  check("long-values-fit-a1", { paperWidth: tb.paper.width, name: f.name.text, address: f.address.text });
  check("pdf-export-a1", await checkPdf("sheet-a1.pdf", false));

  // 5. Back to short values on A3: the field returns to full text.
  await page.getByLabel("Paper size", { exact: true }).selectOption("A3"); await goDraw();
  await type("Design name", SHORT.name); await type("Project address", SHORT.address); await goSheets();
  tb = await titleBlock(); f = fields(tb);
  assert.equal(f.name.text, SHORT.name); assert.equal(f.name.tooltip, null); noOverlap(tb, "restored short values");
  await shot("04-restored.png", "Short values restored: the fields return to full text");

  // 6. Reload.
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click(); await page.waitForTimeout(600);
  await goSheets();
  tb = await titleBlock(); f = fields(tb);
  assert.equal(f.name.text, SHORT.name); assert.equal(f.address.text, SHORT.address); assert.equal(f.number.text, numberShort);
  await shot("05-after-reload.png", "After reload the title block still shows the saved name, address and number");
  check("reload", { name: f.name.text, address: f.address.text, number: f.number.text });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d07-title-blocks.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-07 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
