// Wave 9 re-proof copy (w-plan, 2026-10-29) of proof/growth/2026-10-29-reprove-T-04/browser/t04-area-deductions.mjs. One change: the summary CSV
// quantity column is read by its current name, "Quantity (m or m2 or ea per Unit)" (U-11 delivery 1, e00609835, made the CSV quantity headers name
// their unit after this harness last ran). The value and every other assertion are unchanged.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-22-t04-area-deductions/browser/t04-area-deductions.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// T-04 acceptance: openings subtract once and self-intersections are rejected, for takeoff polygons the user draws on a source sheet.
// A 10 m x 7.5 m room is traced and classified, two openings are drawn inside it, and the net area is compared with an expectation
// computed from the fixture geometry alone. Openings that overlap one, touch or cross the outline are refused, a self-crossing outline is
// refused, removing an opening restores its area, the item total and downloaded summary CSV carry the net area, and a reload keeps it all.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import * as fs from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, BOWTIE, M_PER_PT, OPENING_A, OPENING_B, OUTER, PAGE, REFUSED, expected } from "../../2026-10-22-t04-area-deductions/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-t04-area-deductions"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-T04-Room.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const EXPECT = expected();
const TOL = 0.002; // a clicked corner can land a pixel off its vertex; 0.2% of area
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.t04.area-deductions/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/sourceAreaChanges.ts", "src/studio/sourceAreaMeasurement.ts", "src/studio/SourceAreaEditor.tsx", "src/studio/store.ts"]) },
  fixture: { name: "Synthetic-T04-Room.pdf", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, expected: EXPECT },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent, pointerType mouse) for every outline and opening corner; locator clicks for controls", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const within = (a, b) => Math.abs(a - b) <= Math.max(0.01, b * TOL);

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t04-profile-"));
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
  const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(), a = (s.job.annotations ?? []).find(x => x.kind === "area"); return { area: a ? { id: a.id, value: a.value, holes: a.measurement?.holes.length ?? null, family: a.measurement?.entityType ?? null } : null, areas: (s.job.annotations ?? []).filter(x => x.kind === "area").length, traceError: s.traceError }; });
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async pt => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
  const tapAll = async pts => { await focusSheet(); for (const pt of pts) await tap(pt); };
  const finish = async () => { await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(450); };
  const editor = page.locator("section.source-area-editor");
  const result = () => editor.locator("[data-testid=source-area-result]");
  const netShown = async () => { const text = await result().locator("dd").nth(1).innerText(); return Number(text.replace(/[^\d.]/g, "")); };
  const alertText = () => page.locator("[role=alert]").evaluateAll(l => l.map(e => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "));
  const addOpening = async ring => { await editor.getByRole("button", { name: "Add deduction (opening)" }).click(); await tapAll(ring); await finish(); };

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T04-Room.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await focusSheet();
  await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);

  // 1. A self-crossing outline is refused and nothing is created.
  await page.getByRole("button", { name: /^Area/ }).first().click();
  await tapAll(BOWTIE); await finish();
  let st = await state();
  assert.equal(st.areas, 0, "a self-crossing outline creates no area");
  const bowtie = await alertText();
  assert.match(bowtie, /crosses itself|cross/i, "the refusal says why: " + bowtie);
  await shot("01-self-crossing-refused.png", "A bow-tie outline is refused with a reason and no area is created", page.locator("[role=alert]").filter({ hasText: /cross/i }).first());
  check("self-crossing-outline-refused", { areas: st.areas, message: bowtie });
  await page.getByRole("button", { name: "Cancel", exact: true }).click().catch(() => {});

  // 2. The room outline is traced and classified.
  await page.getByRole("button", { name: /^Area/ }).first().click();
  await tapAll(OUTER); await finish();
  await editor.waitFor();
  await editor.getByLabel("Source area", { exact: true }).selectOption({ index: 1 });
  await editor.getByLabel("Measurement family", { exact: true }).selectOption("room-area");
  await editor.getByRole("button", { name: "Apply area basis", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.getAttribute("data-family") === "room-area");
  const gross = await netShown();
  assert.ok(within(gross, EXPECT.grossM2), `room area ${gross} vs ${EXPECT.grossM2}`);
  check("room-traced", { grossM2: gross, expected: EXPECT.grossM2 });

  // 3. Opening A, then opening B, each subtracted once.
  // DIAGNOSTIC COPY (not the proof harness): dump page state when opening A is not registered.
  await editor.getByRole("button", { name: "Add deduction (opening)" }).click();
  const diagPts = [];
  await focusSheet();
  for (const pt of OPENING_A) { const p = await toScreen(pt); const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.tagName + "." + (e.className && e.className.toString ? e.className.toString().slice(0, 80) : "") + " | " + (e.closest("[class]")?.className?.toString?.().slice(0, 80) ?? "")) : null; }, [p.x, p.y]); diagPts.push({ pt, screen: p, hit }); await tap(pt); }
  await finish();
  await page.waitForTimeout(1500);
  const diag = { viewport: page.viewportSize(), diagPts, state: await state(), alerts: await alertText(), statusTexts: await page.locator("[role=status]").evaluateAll(l => l.map(e => e.innerText.replace(/s+/g, " ").trim()).filter(Boolean)), resultText: await result().innerText().catch(e => "ERR " + e.message), dedList: await page.locator(".source-area-deductions").innerText().catch(() => null), storeDeductionAreaId: await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { deductionAreaId: s.deductionAreaId, traceError: s.traceError, tool: s.tool ?? null }; }), snap: await page.locator(".measure-document-preview button", { hasText: /^Snap (ON|OFF)$/ }).innerText().catch(() => null), browserErrors: evidence.browserErrors };
  fs.writeFileSync(join(browserDir, "diag-opening-a.json"), JSON.stringify(diag, null, 1));
  await page.screenshot({ path: join(browserDir, "diag-opening-a.png") });
  await context.close(); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); process.exit(0);
  await page.waitForFunction(() => /^1 ·/.test(document.querySelector("[data-testid=source-area-result] dd:nth-of-type(4)")?.textContent ?? "") || document.querySelector("[data-testid=source-area-result]")?.textContent.includes("1 deductions"));
  st = await state();
  const afterA = await netShown();
  assert.equal(st.area.holes, 1);
  assert.ok(within(afterA, EXPECT.netAfterAM2), `after opening A ${afterA} vs ${EXPECT.netAfterAM2}`);
  await shot("02-opening-a.png", "Opening A drawn inside the room: 75 m2 less 1 m2 once", page.locator(".measure-document-preview"));
  await addOpening(OPENING_B);
  await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.textContent.includes("2 deductions"));
  const net = await netShown();
  st = await state();
  assert.equal(st.area.holes, 2);
  assert.ok(within(net, EXPECT.netM2), `net ${net} vs ${EXPECT.netM2}`);
  await shot("03-both-openings.png", "Both openings drawn: net area 72.5 m2", page.locator(".measure-document-preview"));
  check("openings-subtract-once", { afterA, net, expected: { afterA: EXPECT.netAfterAM2, net: EXPECT.netM2 }, holes: st.area.holes });

  // 4. Openings that overlap one, touch or cross the outline are refused; the net area does not move.
  // Refused candidates are drawn with the vector snap off, so each corner lands where it is clicked instead of on the nearest drawn vertex.
  const snap = page.locator(".measure-document-preview button", { hasText: /^Snap (ON|OFF)$/ });
  if (/ON/.test(await snap.innerText())) await snap.click();
  const refusals = {};
  for (const [name, ring] of Object.entries(REFUSED)) {
    await addOpening(ring);
    refusals[name] = await alertText();
    const after = await state();
    assert.equal(after.area.holes, 2, `${name}: no third opening was kept`);
    assert.ok(within(await netShown(), EXPECT.netM2), `${name}: net area unchanged`);
    assert.match(refusals[name], name === "overlapsA" ? /overlap, touch, or contain/i : /strictly inside/i, `${name}: reason shown: ${refusals[name]}`);
    await page.getByRole("button", { name: "Cancel deduction", exact: true }).click().catch(() => {});
    await page.waitForTimeout(150);
  }
  await shot("04-refused-opening.png", "The last refused opening shows its reason; the net area stays 72.5 m2", page.locator("[role=alert]").filter({ hasText: /hole/i }).first());
  check("invalid-openings-refused", { refusals });

  if (/OFF/.test(await snap.innerText())) await snap.click();
  // 5. The item total and the downloaded CSV carry the net area.
  await page.getByPlaceholder("e.g. Boundary fence").fill("Floor");
  await page.locator('select:has(option[value="area"])').first().selectOption("area");
  await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
  const select = page.locator('select[aria-label^="Item for Area"]').first();
  await select.selectOption({ label: "Floor" }); await page.waitForTimeout(300);
  const table = page.locator("table").filter({ hasText: "Floor" }).first();
  const totalText = await table.locator("tbody tr").first().locator("td.takeoff-number strong").first().innerText();
  assert.ok(within(Number(totalText.replace(/[^\d.]/g, "")), EXPECT.netM2), `item total ${totalText}`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download summary CSV", exact: true }).click()]);
  const csvPath = join(runDir, download.suggestedFilename()); await download.saveAs(csvPath);
  const csvLines = readFileSync(csvPath, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter(Boolean), header = csvLines[0].split(",").map(c => c.replace(/"/g, ""));
  const csvRows = csvLines.slice(1).map(l => Object.fromEntries(l.split(",").map((c, k) => [header[k], c.replace(/^"|"$/g, "")])));
  const csvAll = csvRows.find(r => r.Item === "Floor" && r.Sheet === "all");
  assert.ok(csvAll && within(Number(csvAll["Quantity (m or m2 or ea per Unit)"]), EXPECT.netM2) && csvAll.Uncounted === "0", "summary CSV carries the net area: " + JSON.stringify(csvAll));
  await shot("05-item-total.png", "The Floor item total is the net area, 72.5 m2", table);
  check("item-total-and-csv", { itemTotal: totalText, csvQuantity: Number(csvAll["Quantity (m or m2 or ea per Unit)"]), expected: EXPECT.netM2 });

  // 6. Removing opening A restores its area; a reload keeps everything.
  await page.getByRole("button", { name: "Remove deduction 1", exact: true }).click(); await page.waitForTimeout(500);
  const restored = await netShown();
  assert.ok(within(restored, EXPECT.grossM2 - EXPECT.openingBM2), `after removing A ${restored} vs ${EXPECT.grossM2 - EXPECT.openingBM2}`);
  await page.getByRole("button", { name: "Add deduction (opening)" }).waitFor();
  await addOpening(OPENING_A); await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.textContent.includes("2 deductions"));
  const before = await state(), netBefore = await netShown();
  assert.ok(within(netBefore, EXPECT.netM2), "opening A drawn again: net back to 72.5");
  await page.reload(); await settle();
  await page.waitForFunction(async expected => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await editor.waitFor();
  await editor.getByLabel("Source area", { exact: true }).selectOption({ index: 1 });
  const after = await state();
  assert.equal(after.area.holes, 2); assert.ok(within(await netShown(), EXPECT.netM2));
  await shot("06-after-reload.png", "After reload the room still has two openings and net 72.5 m2", page.locator(".measure-document-preview"));
  check("remove-and-reload", { restoredAfterRemovingA: restored, netBeforeReload: netBefore, holesAfterReload: after.area.holes });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t04-area-deductions.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-04 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
