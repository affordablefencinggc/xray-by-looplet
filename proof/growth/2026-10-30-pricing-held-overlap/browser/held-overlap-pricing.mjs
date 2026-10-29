// Chief's decision (2026-10-30, after T-08): a quote must never carry a quantity the takeoff itself withholds. A takeoff item with
// measurements held for overlap review cannot be priced until the review is done; once reviewed it can. A line priced from it, when the
// review is reopened, reads as missing and names the hold, and the draft quote is refused naming the item and the hold.
// Built from proof/growth/2026-10-28-t08-fixes/browser/t08-fixes.mjs (drawing two slabs on the synthetic T-08 sheet) and
// proof/growth/2026-10-26-price-from-takeoff/browser/price-from-takeoff.mjs (the priced worksheet and the draft quote).
// Every corner is a real pointer press; every choice is a real click or select. The expected slab area is computed here from the
// stored corners (shoelace), never read from the app. Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh context each.
//
//   node held-overlap-pricing.mjs [http://127.0.0.1:8137/]               green run
//   node held-overlap-pricing.mjs [http://127.0.0.1:8137/] --expect-red  against the previous takeoffQuantities.ts and PriceBookPanel.tsx: each size must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { BAR_M, BAR_PT, BAR_Y, M_PER_PT, PAGE } from "../../2026-10-22-t08-area-duplicates/fixture/geometry.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8137/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "held-overlap-pricing.red.json" : "held-overlap-pricing.json");
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/pricing/takeoffQuantities.ts", "src/studio/pricing/PriceBookPanel.tsx"];

// Two slabs that cover each other by two thirds of the smaller one (held for review). Corners are integer pixels from the plan's corner,
// each at least 20 px from the other slab's edges (a press within 12 px of an edge selects it instead of adding a corner).
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const SLAB_1 = rect(10, 20, 150, 60), SLAB_2 = rect(35, 40, 100, 60);
// A third slab well apart from both, so Slabs has a counted part while the pair is held: the code before the change offered that part.
const SLAB_3 = rect(260, 45, 120, 60);
const shoelace = (pts) => Math.abs(pts.reduce((sum, [x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return sum + x1 * y2 - x2 * y1; }, 0)) / 2;
/** The worksheet's own precision: two decimals, no trailing zeros. */
const offered = (m2) => String(Number(m2.toFixed(2)));

const IMG = '.measure-document-preview[data-source-ready="true"] img.document-source-page';
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const r = el.getBoundingClientRect();
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; })
    .map((e) => e.getBoundingClientRect()).filter((x) => x.width > 100 && x.height > 8 && x.right > r.left && x.left < r.right && x.bottom > top && x.top < bottom);
  const middle = (top + bottom) / 2;
  for (const x of bars) { if ((x.top + x.bottom) / 2 < middle) top = Math.max(top, x.bottom); else bottom = Math.min(bottom, x.top); }
  return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height, visibleTop: top, visibleBottom: bottom };
});
const scrollerScript = (el, dy) => {
  let s = el.parentElement;
  while (s && !(s.scrollHeight > s.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
  (s ?? document.scrollingElement).scrollBy(0, dy);
};

const evidence = makeEvidence({ schema: "xray.pricing.held-overlap/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
const shotFn = shotWriter({ packageDir, evidence, red });

async function journey(browser, vp) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const shot = (file, kind) => shotFn(page, vp.name, file, kind);
  const img = page.locator(IMG), review = page.locator("section.takeoff-overlap-review");
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  const nav = (name) => page.getByLabel("Main workflow").getByRole("button", { name, exact: true }).click();
  const centerPlan = async () => { await img.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(350); };
  async function showBand(y0, y1) {
    for (let i = 0; i < 6; i++) {
      const c = await clearance(img), lo = c.visibleTop + 10, hi = c.visibleBottom - 10;
      const dy = c.top + y0 < lo ? c.top + y0 - lo : c.top + y1 > hi ? c.top + y1 - hi : 0;
      if (Math.abs(dy) < 1) return;
      await img.evaluate(scrollerScript, dy); await page.waitForTimeout(250);
    }
  }
  const onPlan = (x, y) => img.evaluate((el, [px, py]) => { const hit = document.elementFromPoint(px, py); const viewport = el.closest(".document-preview-viewport"); return Boolean(hit && viewport && viewport.contains(hit) && hit.tagName === "CANVAS"); }, [x, y]);
  async function tap(offX, offY) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const c = await clearance(img), x = c.left + offX, y = c.top + offY;
      if (await onPlan(x, y)) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); return; }
      if (attempt % 2 === 0) await centerPlan(); else await showBand(offY - 25, offY + 25);
    }
    throw new Error(`the point ${offX},${offY} pixels into the plan is covered by something that is not the plan`);
  }
  const tapPage = async ([x, y]) => { const c = await clearance(img); await tap((x / PAGE.w) * c.width, (y / PAGE.h) * c.height); };
  async function drawSlab(label, pts, index) {
    await page.getByRole("button", { name: /^Area/ }).first().click();
    await centerPlan();
    for (const [x, y] of pts) await tap(x, y);
    await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
    await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(300);
    await page.getByLabel("Area name", { exact: true }).fill(label);
    await page.getByLabel("Measurement family").selectOption("room-area");
    await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(500);
  }
  const stored = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.annotations.filter((a) => a.kind === "area").map((a) => ({ label: a.label, points: a.points.map((p) => [p.x, p.y]) })));
  const slabsRow = () => page.locator("table.takeoff-items-table:not(.takeoff-measurements-table) tbody tr").filter({ has: page.locator('button[aria-label="Remove Slabs"]') });
  const worksheet = async () => { await nav("Estimate"); await page.waitForTimeout(1200); const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return s; };
  const openForm = async (s) => { const d = s.locator("details.price-typed-details"); if ((await d.getAttribute("open")) === null) await d.locator("summary").click(); await page.waitForTimeout(300); };
  const fromOptions = async (s) => { const select = s.locator("form[data-typed-rate]").getByLabel("Start from the takeoff", { exact: true }); return (await select.count()) ? (await select.locator("option").allInnerTexts()).map((t) => t.trim()) : []; };
  const cardText = async (s) => clean((await s.locator("article.price-book-card").first().innerText()).replace(/\s+/g, " "));
  const strip = async (s) => clean((await s.locator("[data-testid=price-lines-summary]").innerText().catch(() => "")).replace(/\s+/g, " "));
  async function draftQuote(name, expectDownload) {
    await page.getByRole("button", { name: "Go to sections", exact: true }).first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(700);
    const summary = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await summary.evaluate((x) => x.parentElement.open))) await summary.click();
    for (const [l, v] of [["Quote from", "Synthetic Builder"], ["Quote customer", "Synthetic Client"], ["Quote reference", "H-" + name], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
    const wait = page.waitForEvent("download", { timeout: expectDownload ? 30000 : 4000 }).catch(() => null);
    await page.getByRole("button", { name: "Download draft quote PDF", exact: true }).first().click();
    const download = await wait;
    if (download) { const path = join(packageDir, red ? "runs-red" : "runs", vp.name, `quote-${name}.pdf`); mkdirSync(join(packageDir, red ? "runs-red" : "runs", vp.name), { recursive: true }); await download.saveAs(path); }
    const message = page.locator("[data-quote-message]");
    return { downloaded: Boolean(download), message: clean((await message.innerText().catch(() => "")).replace(/\s+/g, " ")) };
  }

  try {
    // 1. The synthetic sheet, a scale from its bar, an area item "Slabs", and two slabs drawn with real presses, both in the item.
    await page.goto(baseUrl); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-T08-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async (expected) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor();
    await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await centerPlan(); await tapPage([100, BAR_Y]); await tapPage([100 + BAR_PT, BAR_Y]);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    await page.getByPlaceholder("e.g. Boundary fence").fill("Slabs");
    await page.locator('select:has(option[value="area"])').first().selectOption("area");
    await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
    const snap = page.getByRole("button", { name: /^Snap ON/ });
    if (await snap.count()) await snap.first().click();
    await drawSlab("Slab 1", SLAB_1, 0);
    await drawSlab("Slab 2", SLAB_2, 1);
    await drawSlab("Slab 3", SLAB_3, 2);
    for (const label of ["Slab 1", "Slab 2", "Slab 3"]) {
      const select = page.locator(`select[aria-label="Item for ${label}"]`);
      const value = await select.locator("option").evaluateAll((list) => list.find((o) => o.textContent === "Slabs")?.value ?? null);
      await select.scrollIntoViewIfNeeded(); await select.click(); await select.selectOption(value); await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    }
    const slabs = await stored();
    const by = Object.fromEntries(slabs.map((a) => [a.label, a]));
    const slab1M2 = shoelace(by["Slab 1"].points) * M_PER_PT * M_PER_PT, slab3M2 = shoelace(by["Slab 3"].points) * M_PER_PT * M_PER_PT;
    evidence.stored = evidence.stored ?? {}; evidence.stored[vp.name] = { slabs, slab1M2, slab3M2 };
    await review.waitFor({ timeout: 15000 });
    const held = clean((await slabsRow().innerText()).replace(/\s+/g, " "));
    ok("two slabs overlap enough to be held: the Slabs row says 2 held pending overlap review and withholds its total; Slab 3 is counted", /2 held pending overlap review/.test(held) && /Withheld/.test(held) && held.includes(`Sheet 1: ${slab3M2.toFixed(2)} m`), held + " | slab 3 " + slab3M2.toFixed(2));

    // 2. Held: the worksheet does not offer Slabs.
    let s = await worksheet(); await openForm(s);
    const whileHeld = await fromOptions(s);
    ok("while two of its slabs are held, the worksheet does not offer Slabs to price, not even its counted part (Slab 3)", !whileHeld.some((t) => /^Slabs:/.test(t)), JSON.stringify(whileHeld));
    await s.locator("form[data-typed-rate]").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot("01-held-not-offered.png", "while the two slabs are held for overlap review, Start from the takeoff does not offer Slabs");

    // 3. The overlap is reviewed in Takeoff: Slab 2 is excluded as a duplicate.
    await nav("Takeoff"); await page.waitForTimeout(1200);
    await review.getByRole("button", { name: /^Exclude Slab 2 as duplicate/ }).click(); await page.waitForTimeout(800);
    ok("the review is recorded: Slab 2 excluded as a duplicate", /Excluded Slab 2 from the total as a duplicate/.test(clean(await review.innerText())), clean(await review.innerText()).slice(0, 300));

    // 4. Reviewed: Slabs is offered at Slab 1's area, and a line priced from it remembers it.
    s = await worksheet(); await openForm(s);
    const reviewed = await fromOptions(s);
    const want = `Slabs: ${offered(slab1M2 + slab3M2)} m2`;
    ok("once reviewed, Slabs is offered at Slab 1 plus Slab 3 (the stored corners, to the hundredth)", reviewed.includes(want), JSON.stringify({ want, reviewed }));
    const form = s.locator("form[data-typed-rate]");
    await form.getByLabel("Start from the takeoff", { exact: true }).selectOption({ label: want });
    await form.getByLabel(/^Your rate for one unit/).fill("100");
    await form.getByRole("button", { name: "Add priced line" }).click();
    await page.waitForFunction(() => /1 priced line/.test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), null, { timeout: 15000 });
    const priced = await cardText(s);
    ok("the line is priced from Slabs and still matches", /Quantity from the takeoff item Slabs; it still matches\./.test(priced), priced);
    await s.locator("article.price-book-card").first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot("02-reviewed-priced.png", "after the review, Slabs is priced from the takeoff and the line says it still matches");

    // 5. The review is reopened: the slabs are held again, and the line reads missing and names the hold.
    await nav("Takeoff"); await page.waitForTimeout(1200);
    await review.getByRole("button", { name: "Reopen review", exact: true }).click(); await page.waitForTimeout(800);
    s = await worksheet();
    const reheld = await cardText(s);
    ok("the priced line now says the takeoff withholds Slabs and why, and keeps its quantity", /The takeoff withholds Slabs: 2 measurements are held for overlap review\. Review them in Takeoff; until then this item cannot be priced from the takeoff\. This line keeps /.test(reheld) && /1 line is out of date with the takeoff/.test(await strip(s)), reheld + " | " + await strip(s));
    await s.locator("[data-takeoff-stale]").first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot("03-line-withheld.png", "the review reopened: the priced line says the takeoff withholds Slabs, 2 measurements held for overlap review");

    // 6. The draft quote is refused, naming the item and the hold.
    const refused = await draftQuote("held", false);
    ok("the draft quote is refused, naming Slabs and the hold, and nothing is downloaded", !refused.downloaded && /The takeoff withholds Slabs: 2 measurements are held for overlap review, and a quote cannot carry a quantity the takeoff withholds\./.test(refused.message), JSON.stringify(refused));
    await page.locator("[data-quote-message]").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot("04-quote-refused.png", "the draft quote refused: the takeoff withholds Slabs, 2 measurements held for overlap review");

    // 7. Reviewed again: the line matches again and the quote is made.
    await nav("Takeoff"); await page.waitForTimeout(1200);
    await review.getByRole("button", { name: /^Exclude Slab 2 as duplicate/ }).click(); await page.waitForTimeout(800);
    s = await worksheet();
    ok("reviewed again, the line matches the takeoff again", /Quantity from the takeoff item Slabs; it still matches\./.test(await cardText(s)) && !/out of date/.test(await strip(s)), await cardText(s));
    const made = await draftQuote("reviewed", true);
    ok("and the draft quote is made", made.downloaded, JSON.stringify(made));

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) reds.push(await journey(browser, vp));
  if (red) {
    assert.ok(reds.every(Boolean), "the red run must fail a check at every viewport; it did not at: " + runViewports.filter((_, i) => !reds[i]).map((v) => v.name).join(", "));
    evidence.redFailures = runViewports.map((v, i) => ({ viewport: v.name, failedAt: reds[i] }));
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "HELD PRICING RED RUN " : "HELD PRICING GREEN RUN ") + evidence.result);
}
