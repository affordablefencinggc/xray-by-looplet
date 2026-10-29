// Wave 9 re-proof copy (w-plan, 2026-10-29) of proof/growth/2026-10-29-ux-units-estimate-reprove-T-11/browser/t11-stock-lengths-packs.mjs. One change,
// in rowIndex: T-14 put a Choose check box in a new first column of the item table, so a row is found by the value of its first input that is
// not a check box (the item name), in the first cell that holds no check box. Every assertion and expected value is unchanged.
// U-11 re-proof copy (w-services, 2026-10-29): the only change is that CSV quantity columns are looked up by their new names, which carry the unit
// ("Quantity (m or m2 or ea per Unit)" and the like). The values and every other assertion are unchanged.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-11/browser/t11-stock-lengths-packs.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-t11-stock-lengths-packs/browser/t11-stock-lengths-packs.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// T-11 acceptance: purchased quantities stay distinct from net measured demand. On a synthetic 10 m x 7.5 m room, three takeoff items carry a
// waste allowance and a stock length or pack (Floor, an area bought in 10 m2 packs; Skirting, a length bought in 6 m lengths with 10% waste;
// Brackets, a count bought in packs of 2). The harness compares the net, the order and the purchased quantity, the packs to buy and the
// surplus, on screen and in the downloaded summary and evidence CSVs, with expectations computed from the fixture geometry and the pack
// rules alone. It then re-packs one item, clears another, refuses an invalid pack size, and reloads.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, M_PER_PT, MARKERS, OUTER, PAGE, expected, expectedPurchases } from "../../2026-10-22-t11-stock-lengths-packs/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-t11-stock-lengths-packs"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-T11-Room.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const EXPECT = expected(), BUY = expectedPurchases();
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.t11.stock-lengths-packs/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/takeoffItems.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/domain.ts", "src/studio/store.ts"]) },
  fixture: { name: "Synthetic-T11-Room.pdf", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, expected: BUY },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent, pointerType mouse) for the scale bar, outline and markers; locator clicks and typing for items", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const near = (a, b, label, tol = 0.002) => assert.ok(Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * tol), `${label}: ${a} vs ${b}`);

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t11-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async pt => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
  const tapAll = async pts => { await focusSheet(); for (const pt of pts) await tap(pt); };
  const finish = async () => { await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(450); };
  const editor = page.locator("section.source-area-editor");
  const addItem = async (name, measures, waste, pack) => {
    await page.getByPlaceholder("e.g. Boundary fence").fill(name);
    await page.locator('select:has(option[value="area"])').first().selectOption(measures);
    await page.locator("form label", { hasText: "Waste %" }).locator("input").fill(String(waste));
    await page.locator("form label", { hasText: "Stock length / pack" }).locator("input").fill(String(pack));
    await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
  };
  const assign = async (labelRe, itemName) => {
    const selects = page.locator('select[aria-label^="Item for"]'), n = await selects.count();
    for (let i = 0; i < n; i++) {
      const select = selects.nth(i), label = (await select.getAttribute("aria-label")).replace(/^Item for /, "");
      if (!labelRe.test(label) || (await select.inputValue()) !== "") continue;
      const options = await select.locator("option").evaluateAll(list => list.map(o => ({ value: o.value, text: o.textContent })).filter(o => o.value));
      await select.selectOption(options.find(o => o.text === itemName).value); await page.waitForTimeout(200);
    }
  };
  const table = () => page.locator("table").filter({ hasText: "Skirting" }).first();
  // An item's name is an editable input, so a row is found by the value of its first input.
  const rowIndex = async name => (await table().locator("tbody tr").evaluateAll((rows, n) => rows.findIndex(r => { const td = [...r.querySelectorAll("td")].find(c => !c.querySelector('input[type="checkbox"]')); return (td.querySelector('input:not([type="checkbox"])')?.value ?? td.innerText.split(String.fromCharCode(10))[0]) === n; }), name));
  const rows = {};
  const rowOf = name => table().locator("tbody tr").nth(rows[name]);
  const buyLine = async name => {
    const text = await rowOf(name).locator(".takeoff-purchase").innerText().catch(() => "");
    const m = text.match(/Buy (\d+) x ([\d.]+) \S+ = ([\d.]+) \S+ \(([\d.]+) \S+ left over\)/);
    return m ? { text, packs: Number(m[1]), pack: Number(m[2]), purchased: Number(m[3]), surplus: Number(m[4]) } : { text, packs: null };
  };
  const orderOf = async name => Number((await rowOf(name).locator("td.takeoff-number").nth(1).locator("strong").first().innerText()).replace(/[^\d.]/g, ""));
  const csv = async (button, file) => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button, exact: true }).click()]);
    const path = join(runDir, file); await download.saveAs(path);
    const lines = readFileSync(path, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
    const head = lines[0].split(",").map(c => c.replace(/"/g, ""));
    return { head, rows: lines.slice(1).map(l => Object.fromEntries(l.split(",").map((c, k) => [head[k], c.replace(/^"|"$/g, "")]))) };
  };
  const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { items: (s.job.takeoffItems ?? []).map(i => ({ name: i.name, kind: i.kind, waste: i.wastePercent, pack: i.packSize ?? null })), error: s.takeoffItemError }; });

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T11-Room.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await focusSheet();
  await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);

  // 1. Three items, each with a waste allowance and a stock length or pack; the room is traced, classified and three markers placed.
  await addItem("Floor", "area", BUY.floor.waste, BUY.floor.pack);
  await addItem("Skirting", "length", BUY.skirting.waste, BUY.skirting.pack);
  await addItem("Brackets", "count", BUY.brackets.waste, BUY.brackets.pack);
  await page.getByRole("button", { name: /^Area/ }).first().click();
  await tapAll(OUTER); await finish(); await editor.waitFor();
  await editor.getByLabel("Source area", { exact: true }).selectOption({ index: 1 });
  await editor.getByLabel("Measurement family", { exact: true }).selectOption("room-area");
  await editor.getByRole("button", { name: "Apply area basis", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.getAttribute("data-family") === "room-area");
  await page.getByRole("button", { name: /^Marker/ }).first().click();
  await tapAll(MARKERS);
  await page.waitForTimeout(400);
  await assign(/^Area perimeter/, "Skirting"); await assign(/^Area(?! perimeter)/, "Floor"); await assign(/^Mark/, "Brackets");
  await page.waitForTimeout(400);

  for (const name of ["Floor", "Skirting", "Brackets"]) { rows[name] = await rowIndex(name); assert.ok(rows[name] >= 0, name + " has a row"); }

  // 2. Net, order and purchased quantity are three different numbers on screen and the packs round up.
  const seen = {};
  for (const [key, name] of [["floor", "Floor"], ["skirting", "Skirting"], ["brackets", "Brackets"]]) {
    const want = BUY[key], line = await buyLine(name), order = await orderOf(name);
    assert.ok(line.packs !== null, `${name} shows what to buy: ${JSON.stringify(line)}`);
    assert.equal(line.packs, want.packs, `${name} packs`);
    near(line.pack, want.pack, `${name} pack size`); near(line.purchased, want.purchased, `${name} purchased`); near(line.surplus, want.surplus, `${name} surplus`, 0.02);
    near(order, want.order, `${name} order quantity`, key === "brackets" ? 0.0001 : 0.01);
    seen[key] = { ...line, order, net: want.net };
  }
  assert.ok(seen.skirting.purchased > seen.skirting.order && seen.skirting.order > seen.skirting.net, "net < order < purchased for the skirting");
  await shot("01-purchase-lines.png", "Net, order and purchased quantity of three items: Floor 8 packs, Skirting 7 lengths, Brackets 2 packs", table());
  check("purchase-lines-on-screen", { items: seen });

  // 3. Both downloaded CSVs carry the pack size, packs, purchased and surplus, beside the net and order quantity.
  const summary = await csv("Download summary CSV", "takeoff-items-summary.csv");
  for (const [key, name] of [["floor", "Floor"], ["skirting", "Skirting"], ["brackets", "Brackets"]]) {
    const want = BUY[key], row = summary.rows.find(r => r.Item === name && r.Sheet === "all");
    assert.ok(row, name + " has a total row");
    near(Number(row["Quantity (m or m2 or ea per Unit)"]), want.net, name + " net"); near(Number(row["OrderQuantity (m or m2 or ea per Unit)"]), want.order, name + " order", key === "brackets" ? 0.0001 : 0.01);
    assert.equal(Number(row["PackSize (m or m2 or ea per Unit)"]), want.pack); assert.equal(Number(row.PacksToBuy), want.packs);
    near(Number(row["PurchasedQuantity (m or m2 or ea per Unit)"]), want.purchased, name + " purchased"); near(Number(row["SurplusQuantity (m or m2 or ea per Unit)"]), want.surplus, name + " surplus", 0.02);
  }
  const evidenceCsv = await csv("Download evidence CSV", "takeoff-evidence.csv");
  const totalsRow = n => evidenceCsv.rows.find(r => r["Record type"] === "item-total" && r.Item === n);
  assert.equal(Number(totalsRow("Skirting")["Packs to buy"]), BUY.skirting.packs); near(Number(totalsRow("Skirting")["Purchased quantity (m or m2 or ea per Unit)"]), BUY.skirting.purchased, "evidence purchased");
  assert.equal(Number(totalsRow("Floor")["Packs to buy"]), BUY.floor.packs);
  check("csv-exports", { summaryColumns: summary.head.slice(-4), evidenceColumns: evidenceCsv.head.slice(-4) });

  // 4. Re-pack one item (6 m to 5 m lengths: 38.5 / 5 buys 8), clear another, refuse a bad pack size.
  const packInput = name => rowOf(name).locator("label", { hasText: "Stock length or pack size" }).locator("input");
  await packInput("Skirting").fill("5"); await packInput("Skirting").blur(); await page.waitForTimeout(450);
  let line = await buyLine("Skirting");
  assert.equal(line.packs, BUY.skirtingRepacked.packs, "re-packed skirting buys 8 lengths: " + line.text);
  near(line.purchased, BUY.skirtingRepacked.purchased, "re-packed purchased"); near(line.surplus, BUY.skirtingRepacked.surplus, "re-packed surplus", 0.02);
  await packInput("Brackets").fill(""); await packInput("Brackets").blur(); await page.waitForTimeout(450);
  assert.equal((await buyLine("Brackets")).packs, null, "a cleared pack size shows no purchase line");
  assert.equal((await state()).items.find(i => i.name === "Brackets").pack, null);
  const stateBefore = await state();
  await packInput("Floor").fill("0"); await packInput("Floor").blur(); await page.waitForTimeout(450);
  const refused = await page.locator("[role=alert]").evaluateAll(l => l.map(e => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
  assert.match(refused, /stock length or pack size must be greater than 0/i, "refusal reason: " + refused);
  assert.equal((await state()).items.find(i => i.name === "Floor").pack, 10, "the refused pack size left the item unchanged");
  assert.equal(await packInput("Floor").inputValue(), "10", "the field shows the kept pack size again, not the refused 0");
  await shot("02-repacked-cleared-refused.png", "Skirting re-packed to 5 m (8 lengths), Brackets cleared, an invalid pack size refused", page.locator("[role=alert]").first());
  check("repack-clear-refuse", { repacked: line, bracketsPack: null, refused, stateBefore: stateBefore.items.map(i => i.pack) });

  // 5. A reload keeps the pack sizes.
  const saved = await state();
  await page.reload(); await settle();
  await page.waitForFunction(async expected => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  const reloaded = await state();
  assert.deepEqual(reloaded.items, saved.items, "pack sizes survive a reload");
  line = await buyLine("Skirting");
  assert.equal(line.packs, BUY.skirtingRepacked.packs, "the re-packed purchase line is back after reload");
  await shot("03-after-reload.png", "After reload the pack sizes and purchase lines are unchanged", table());
  check("reload", { items: reloaded.items });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t11-stock-lengths-packs.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-11 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
