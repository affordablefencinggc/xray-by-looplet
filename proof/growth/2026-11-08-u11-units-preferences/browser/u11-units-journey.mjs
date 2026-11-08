// U-11 "Per-user preferences and units" - "Preference changes do not reinterpret existing geometry." (wk-b12, 2026-11-08)
// One project that holds content in every area the three delivered unit deliveries touch (a calibrated drawing and a traced run, a takeoff item with a pack size, a typed Estimate line),
// then the unit choice is flipped with the SHA-256 of EVERY IndexedDB and localStorage record taken before and after each step (storage-lib.mjs, a verbatim copy of the Z-09 / I-13 lib).
// Headless Chromium, a fresh browser context per size, real file chooser, real pointer picks on the drawing, real typing; desktop 1280x800 and tablet 834x1112.
//   M0  metric: calibrate (4 m), trace Run 01, item "Boundary fence" (pack 6), typed line "Rails 12.5 m at 18.20 per m"            -> snapshot M0
//   1   Settings > Measurement > Units > Imperial                                                                                 -> snapshot I1 (only the preference key may appear)
//   2   typed content in imperial: refused pack 13' 14", refused quantity "abc" ft, accepted pack 20' 6", accepted line 20 ft at 12.50 per ft  -> snapshot I2
//   3   back to Metric                                                                                                           -> snapshot M3 (only the preference key may go)
//   4   three more round trips: every record byte for byte as in I2 and M3
//   5   reload in imperial; the Takeoff summary CSV downloaded in both systems is byte for byte the same
//   6   a second window follows a change made in the first and writes no project record
//   7   a damaged stored value reads as metric and is left as found; a browser that cannot save the choice says so and writes nothing
//   8   observation: what the screens that do not follow the choice show
// Expected figures are computed here from what was typed with exact integer arithmetic (not from the app's units module).
//   node u11-units-journey.mjs <base url> [--viewport=desktop|tablet] [--expect-red=<break>]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, selectedViewports, sha, shotWriter, viewportFilter, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `u11-units-journey${red ? "-red-" + redArg : ""}${vpSuffix}.json`);
const PDF_REL = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const pdf = readFileSync(join(repoRoot, PDF_REL)), pdfSha = sha(pdf);
const ENDS = [{ fx: 100 / 600, fy: 400 / 800 }, { fx: 500 / 600, fy: 400 / 800 }];
const PREF = "xray:unit-system:v1";

// ---- PREDICTIONS for the expected-red runs: written before any run (committed first, see README)
const BREAKS = {
  "pack-saved-unconverted": { file: "src/studio/TakeoffItemsView.tsx",
    from: 'if (kind === "length") { const read = parseLength(t, units); return read.ok ? { ok: true, value: read.metres } : read; }',
    to: 'if (kind === "length") { const read = parseLength(t, units); return read.ok ? { ok: true, value: units === "imperial" ? read.metres / 0.3048 : read.metres } : read; }',
    why: "a pack size typed in feet and inches is saved as feet (the metric figure divided by 0.3048) instead of metres",
    red: ["imperial-pack-saved-in-metres", "imperial-typed-pack-reads-as-typed", "back-in-metric-pack-reads-in-metres"] },
  "typed-line-saved-unconverted": { file: "src/studio/pricing/typedRateUnits.ts",
    from: "if (!metricUnit) return { ok: true, input };",
    to: "if (!metricUnit || input.unit.length > 0) return { ok: true, input };",
    why: "a typed Estimate line in feet is saved as typed (20 ft at 12.50) instead of as metres",
    // PREDICTION (reasoned from shownQuantityRate before any run): the line is saved as typed with the unit ft, so the metres check fails; the imperial screen prints "20 ft x 12.50" (the unit ft has
    // no metric pair, so there is no two-decimal conversion) and the metric screen prints the same text.
    red: ["imperial-typed-line-saved-in-metres", "imperial-typed-line-reads-per-foot", "back-in-metric-typed-line-reads-per-metre"] },
  "damaged-value-accepted": { file: "src/studio/units.ts",
    from: 'storage?.getItem(UNIT_SYSTEM_KEY) === "imperial" ? "imperial" : "metric"',
    to: 'storage?.getItem(UNIT_SYSTEM_KEY)?.trim().toLowerCase() === "imperial" ? "imperial" : "metric"',
    why: "a stored value that only looks like imperial (IMPERIAL with a trailing space) is read as imperial",
    red: ["damaged-preference-reads-as-metric"] },
  "second-window-deaf": { file: "src/studio/units.ts",
    from: "if (event.key === UNIT_SYSTEM_KEY || event.key === null) { visitChoice = null; notify(); }",
    to: "if (false && (event.key === UNIT_SYSTEM_KEY || event.key === null)) { visitChoice = null; notify(); }",
    why: "a second window no longer follows a unit choice made in the first until it is reloaded",
    // PREDICTION unchanged in substance (second attempt: the check is now about a change made in another window reaching this one, read from the Settings radio the first window keeps open).
    red: ["a-change-made-in-another-window-reaches-this-one"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}

// ---- exact arithmetic, independent of src/studio/units.ts
/** decimal text -> [numerator, denominator] as BigInt */
function frac(text) { const m = String(text).trim().match(/^(\d+)(?:\.(\d+))?$/); assert.ok(m, "not a plain decimal: " + text); const d = m[2] ?? ""; return [BigInt(m[1] + d), 10n ** BigInt(d.length)]; }
/** metres (decimal text) -> feet and inches to the nearest 1/16 inch, half up, as the app writes it: 13' 1 1/2" */
function feetInches(metresText) {
  const [n, d] = frac(metresText);                       // metres = n/d ; sixteenths of an inch = metres / 0.0254 * 16 = metres * 80000 / 127
  const num = n * 80000n, den = d * 127n;
  const sixteenths = (2n * num + den) / (2n * den);
  const ft = sixteenths / 192n, rest = sixteenths % 192n, inch = rest / 16n;
  let fr = Number(rest % 16n), dd = 16;
  while (fr && fr % 2 === 0) { fr /= 2; dd /= 2; }
  return `${ft}' ${inch}${fr ? " " + fr + "/" + dd : ""}"`;
}
/** feet and inches typed as `13' 1 1/2"` -> exact metres as a decimal string */
function metresFromFeetInches(ft, inchWhole, fracNum, fracDen) {
  const sixteenths = BigInt(ft) * 192n + BigInt(inchWhole) * 16n + BigInt(Math.round(16 * fracNum / fracDen));
  const scaled = sixteenths * 254n * 1_000_000n / (16n * 10_000n);   // metres * 1e6 = sixteenths/16 * 0.0254 * 1e6
  return (Number(scaled) / 1e6).toString();
}
const roundHalfUp6 = (num, den) => { const scaled = (num * 2_000_000n + den) / (2n * den); const s = scaled.toString().padStart(7, "0"); return (s.slice(0, -6) + "." + s.slice(-6)).replace(/0+$/, "").replace(/\.$/, ""); };
/** rate per foot (decimal text) -> rate per metre rounded half up to 6 places: per ft / 0.3048 */
function ratePerMetre(perFoot) { const [n, d] = frac(perFoot); return roundHalfUp6(n * 10000n, d * 3048n); }
/** quantity in feet -> metres: x 0.3048 exactly */
function metresFromFeet(feet) { const [n, d] = frac(feet); const num = n * 3048n, den = d * 10000n; return roundHalfUp6(num, den); }

const evidence = makeEvidence({ schema: "xray.u11.units-journey/v1", baseUrl, mode: red ? "red:" + redArg : "green", repoRoot,
  sourcePaths: ["src/studio/units.ts", "src/studio/UnitChoice.tsx", "src/studio/TakeoffItemsView.tsx", "src/studio/pricing/typedRateUnits.ts", "src/studio/pricing/TypedRateForm.tsx", "src/studio/CalibrationPanel.tsx"],
  fixtures: { pdf: PDF_REL } });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedRed = brk?.red ?? [];
evidence.expectations = { run4mAsFeetInches: feetInches("4"), pack6mAsFeetInches: feetInches("6"), pack20ft6inAsMetres: metresFromFeetInches(20, 6, 0, 1), twentyFeetAsMetres: metresFromFeet("20"), twelvePointFiveRatePerMetre: ratePerMetre("12.50") };
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...a) => { if (!red) await shotReal(...a); };
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const UI_MEMORY = /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$)/;
function diff(a, b) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part], skip = (k) => part === "ls" && UI_MEMORY.test(k);
    for (const k of Object.keys(y)) { if (skip(k)) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (skip(k)) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  d.names = [...d.added.map((k) => "+" + k), ...d.removed.map((k) => "-" + k), ...d.changed.map((k) => "~" + k)].map((k) => k.replace(/job-[0-9a-f-]+/g, "<project>"));
  return d;
}
const onlyPref = (d, how) => how === "added" ? JSON.stringify(d.added) === JSON.stringify(["ls:" + PREF]) && !d.removed.length && !d.changed.length
  : JSON.stringify(d.removed) === JSON.stringify(["ls:" + PREF]) && !d.added.length && !d.changed.length;
const SHOW = `(el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
  if (getComputedStyle(p).overflowY === "visible" || p.scrollHeight <= p.clientHeight) continue;
  const box = p.getBoundingClientRect(), at = el.getBoundingClientRect(); p.scrollTop += at.top - box.top - (box.height - Math.min(at.height, box.height)) / 2; } }`;

let browser = null;
async function newContext(vp, { blockPref = false } = {}) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  if (blockPref) await context.addInitScript((key) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === key) throw new DOMException("blocked for the test", "QuotaExceededError"); return set.call(this, k, v); }; }, PREF);
  return context;
}
async function openApp(context, errors) {
  const page = await context.newPage(); page.setDefaultTimeout(30000); watchErrors(page, errors);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
  return page;
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], gaps: [], observed: [] };
    evidence.runs.push(run);
    const size = vp.name.split("-")[0];
    const check = (id, pass, detail = {}) => { run.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`[${size}] ${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 320)}`); };
    const gap = (id, expected, observed) => { run.gaps.push({ id, status: "GAP", expected, observed }); console.log(`[${size}] GAP  ${id}`); };
    const observe = (id, value) => { run.observed.push({ id, value }); console.log(`[${size}] obs  ${id} = ${JSON.stringify(value).slice(0, 260)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { check(id + "-step-error", false, { error: squash(String(e.message ?? e)).slice(0, 360) }); } };
    const errors = [];

    const context = await newContext(vp);
    const page = await openApp(context, errors);
    const button = (name) => page.getByRole("button", { name, exact: true }).first();
    const tab = async (name) => { await page.getByLabel("Main workflow").getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(900); };
    const bring = (locator) => locator.evaluate((el, show) => (0, eval)(show)(el), SHOW);
    const text = (locator) => locator.innerText().then((t) => squash(t));
    const snap = async (p = page) => { await p.waitForTimeout(1300); return snapshotStorage(p); };
    const pagePoint = async (f) => { const img = page.locator(".measure-document-preview img.document-source-page").first(); await bring(img); await page.waitForTimeout(300); const r = await img.boundingBox(); return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy }; };
    const tap = async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };
    const typeInto = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); if (value === "") await page.keyboard.press("Delete"); else await page.keyboard.type(value, { delay: 6 }); };
    const wordsIn = (scope) => scope.evaluate((root) => { const out = new Set(); for (const el of root.querySelectorAll('[role="alert"],[role="status"],[data-typed-rate-problem],.field-error,[id$="problems"]')) { const t = (el.textContent || "").trim().replace(/\s+/g, " "); if (t) out.add(t); } for (const el of root.querySelectorAll("[aria-describedby]")) for (const id of el.getAttribute("aria-describedby").split(" ")) { const d = document.getElementById(id); const t = (d?.textContent || "").trim().replace(/\s+/g, " "); if (t) out.add(t); } return [...out]; });
    const setUnits = async (label, p = page) => {
      await p.getByRole("button", { name: "Settings", exact: true }).first().click();
      const aside = p.locator("aside.workspace-settings");
      await aside.getByRole("button", { name: "Measurement", exact: true }).click();
      await aside.locator("fieldset.unit-choice").getByRole("radio", { name: new RegExp(`^${label}`) }).click();
      await p.waitForTimeout(400);
      const panel = squash(await aside.locator("fieldset.unit-choice").innerText());
      await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await p.keyboard.press("Escape"); });
      await p.waitForTimeout(700);
      return panel;
    };
    // which system the app is using: the radio the app itself shows checked in Settings > Measurement > Units (a second dynamic import of the units module is a second instance after a hot update of that file)
    const unitInUse = async (p) => {
      await p.getByRole("button", { name: "Settings", exact: true }).first().click();
      const aside = p.locator("aside.workspace-settings");
      await aside.getByRole("button", { name: "Measurement", exact: true }).click(); await p.waitForTimeout(300);
      const imperial = await aside.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ }).isChecked();
      await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await p.keyboard.press("Escape"); }); await p.waitForTimeout(500);
      return imperial ? "imperial" : "metric";
    };
    // what the saved project says (the persisted record and the price-book record, not the screen)
    const stored = () => page.evaluate(async () => {
      const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2"));
      const { readBrowserPriceBooks, resolvePricedLine } = await import("/src/studio/pricing/priceBooks.ts");
      const lib = readBrowserPriceBooks(job.id).value;
      return { runs: (job.runs ?? []).map((r) => ({ label: r.label, lengthM: r.lengthM ?? null, sheet: r.sheet })), items: (job.takeoffItems ?? []).map((t) => ({ name: t.name, packSize: t.packSize ?? null, wastePercent: t.wastePercent ?? null })),
        calibrations: (job.calibrations ?? []).map((c) => ({ sheet: c.sheet, locked: c.locked, metresPerUnit: c.metresPerUnit ?? null })),
        lines: (lib?.worksheet ?? []).map((line) => { const r = resolvePricedLine(lib, line); return { quantity: line.quantity, unit: r.row.unit, rate: r.row.rate, amount: r.amount }; }) };
    });
    const itemRow = (name) => page.locator("table.takeoff-items-table tr", { has: page.locator(`input[aria-label="Name of ${name}"]`) }).first();
    const runRow = page.locator("li", { hasText: "Run 01 \u00b7 sheet 1" }).first();
    const lineCard = (what) => page.locator("article.price-book-card", { hasText: what }).first();
    const typedForm = () => page.locator('form[aria-label="Price a line with your own rate"]');
    const openTypedForm = async () => { await tab("Estimate"); const d = page.locator("details.price-typed-details").first(); if (await d.count() && !(await d.evaluate((e) => e.open))) await d.locator("summary").first().click(); await typedForm().waitFor(); };
    const addTypedLine = async (what, qty, unit, rate) => {
      const f = typedForm();
      await typeInto(f.getByLabel("What is it", { exact: true }), what); await typeInto(f.getByLabel("Quantity", { exact: true }), qty); await typeInto(f.getByLabel("Unit", { exact: true }), unit); await typeInto(f.getByLabel(/^Your rate for one unit/), rate);
      return f;
    };

    // ============================================================ M0 the content
    await attempt("m0", async () => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
      await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: pdf });
      await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30000 });
      await tab("Takeoff"); await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30000 });
      await page.getByLabel("Known distance", { exact: true }).fill("4");
      await button("Pick two points").click(); for (const f of ENDS) await tap(await pagePoint(f));
      await button("Lock scale").click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
      await page.getByRole("button", { name: /^Run/ }).first().click(); for (const f of ENDS) await tap(await pagePoint(f));
      await button("Finish trace").click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
      const form = page.locator('form[aria-label="Add a takeoff item"]');
      await form.getByLabel("Item name").fill("Boundary fence"); await form.getByLabel("Waste %").fill("10"); await form.locator('input[placeholder*="pack"]').fill("6");
      await form.getByRole("button", { name: "Add item", exact: true }).click();
      await page.locator('section[aria-label="Measurements on this drawing"] tr', { hasText: "Run 01" }).first().locator("select").first().selectOption({ label: "Boundary fence" });
      await page.waitForTimeout(700);
      await openTypedForm();
      const f = await addTypedLine("Rails", "12.5", "m", "18.20");
      await f.getByRole("button", { name: "Add priced line", exact: true }).click();
      await lineCard("Rails").waitFor({ timeout: 15000 }); await page.waitForTimeout(800);
    });
    const S = {};            // stored values per state
    S.m0 = await stored(); S.snapM0 = await snap();
    const railsMetric = await text(lineCard("Rails"));
    check("m0-stored-values-as-typed", S.m0.runs.length === 1 && S.m0.items.length === 1 && S.m0.items[0].packSize === 6 && S.m0.lines.length === 1 && S.m0.lines[0].quantity === "12.5" && S.m0.lines[0].unit === "m" && Number(S.m0.lines[0].rate) === 18.2 && S.m0.calibrations.some((c) => c.locked), { stored: S.m0 });
    await tab("Takeoff"); await page.waitForTimeout(500);
    check("m0-metric-screens-read-metres", /4\.00 m/.test(await text(runRow)) && /12\.5 m x 18\.20 = AUD 227\.50/.test(railsMetric), { rails: railsMetric.slice(0, 160) });

    // ============================================================ 1 flip to imperial
    await attempt("flip-imperial", async () => {
      await bring(itemRow("Boundary fence")); await shot(page, vp.name, "01-metric-before.png", "metric: the project before the first flip");
      await setUnits("Imperial");
      S.snapI1 = await snap(); S.i1 = await stored();
      const d = diff(S.snapM0, S.snapI1);
      check("flip-to-imperial-writes-only-the-preference", onlyPref(d, "added"), { diff: d.names });
      check("flip-to-imperial-stored-values-unchanged", JSON.stringify(S.i1) === JSON.stringify(S.m0), { before: S.m0, after: S.i1 });
      await tab("Takeoff"); await page.waitForTimeout(600);
      const runText = await text(runRow), packVal = await itemRow("Boundary fence").getByLabel("Stock length or pack size for Boundary fence").inputValue();
      check("imperial-run-reads-feet-inches", runText.includes(evidence.expectations.run4mAsFeetInches), { expected: evidence.expectations.run4mAsFeetInches, shown: runText.slice(0, 160) });
      check("imperial-existing-pack-reads-feet-inches", packVal === evidence.expectations.pack6mAsFeetInches, { expected: evidence.expectations.pack6mAsFeetInches, shown: packVal });
      await bring(itemRow("Boundary fence")); await shot(page, vp.name, "02-imperial-after-flip.png", "imperial: the same saved figures, shown in feet and inches");
      await openTypedForm();
      const rails = await text(lineCard("Rails"));
      check("imperial-existing-line-reads-per-foot-and-keeps-its-amount", /41\.01 ft x 5\.54736 = AUD 227\.50/.test(rails), { shown: rails.slice(0, 200) });
    });

    // ============================================================ 2 typed content in imperial
    await attempt("typed-imperial", async () => {
      await tab("Takeoff");
      const form = page.locator('form[aria-label="Add a takeoff item"]'), pack = form.locator('input[placeholder*="pack"]');
      await form.getByLabel("Item name").fill("Bad pack"); await pack.fill(`13' 14"`);
      const before = await snap();
      await form.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(600);
      const said = (await wordsIn(form)).filter((t) => t.length > 3), d = diff(before, await snap());
      check("imperial-refused-pack-says-why", said.length > 0 && !/Invalid input|expected (number|string)|undefined|NaN/.test(said.join(" ")), { said });
      check("imperial-refused-pack-keeps-the-typed-text", (await pack.inputValue()) === `13' 14"` && (await form.getByLabel("Item name").inputValue()) === "Bad pack", { pack: await pack.inputValue() });
      check("imperial-refused-pack-wrote-nothing", d.same, { diff: d.names });
      await bring(form); await shot(page, vp.name, "03-imperial-refused-pack.png", "imperial: a pack of 13 ft 14 in refused, the text kept");
      // accepted: 20' 6" is 246 in = 6.2484 m exactly; the app keeps a pack to the nearest millimetre, so 6.248 is expected (13' 1 1/2" is a half-millimetre case, 4.0005 m: observed below)
      await form.getByLabel("Item name").fill("Rail"); await pack.fill(`20' 6"`);
      await form.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(800);
      const packField = itemRow("Rail").getByLabel("Stock length or pack size for Rail");
      S.i2a = await stored();
      const rail = S.i2a.items.find((t) => t.name === "Rail");
      check("imperial-pack-saved-in-metres", rail && Math.abs(rail.packSize - Number(evidence.expectations.pack20ft6inAsMetres)) <= 0.0005 + 1e-9, { stored: rail?.packSize ?? null, expected: evidence.expectations.pack20ft6inAsMetres, note: "kept to the nearest millimetre" });
      check("imperial-typed-pack-reads-as-typed", (await packField.inputValue()) === `20' 6"`, { shown: await packField.inputValue().catch(() => null) });
      // the half-millimetre case: 13' 1 1/2" is 157.5 in = 4.0005 m exactly; what is kept is recorded, not judged
      await form.getByLabel("Item name").fill("Half mm"); await pack.fill(`13' 1 1/2"`);
      await form.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(800);
      const half = (await stored()).items.find((t) => t.name === "Half mm");
      observe("pack-13ft-1-and-a-half-in-is-kept-as", { typedInches: 157.5, exactMetres: "4.0005", stored: half?.packSize ?? null });
      // estimate: refused then accepted
      await openTypedForm();
      const f = await addTypedLine("Posts", "abc", "ft", "12.50");
      const b2 = await snap();
      await f.getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(600);
      const said2 = (await wordsIn(f)).filter((t) => t.length > 3), d2 = diff(b2, await snap());
      check("imperial-refused-quantity-says-why", said2.length > 0 && !/Invalid input|expected (number|string)|undefined|NaN/.test(said2.join(" ")), { said: said2 });
      check("imperial-refused-quantity-keeps-the-typed-text-and-wrote-nothing", (await f.getByLabel("Quantity", { exact: true }).inputValue()) === "abc" && d2.same, { diff: d2.names });
      await typeInto(f.getByLabel("Quantity", { exact: true }), "20");
      await f.getByRole("button", { name: "Add priced line", exact: true }).click();
      await lineCard("Posts").waitFor({ timeout: 15000 }); await page.waitForTimeout(800);
      S.i2 = await stored(); S.snapI2 = await snap();
      const posts = S.i2.lines.find((l) => l.quantity === evidence.expectations.twentyFeetAsMetres || Math.abs(Number(l.quantity) - 6.096) < 1e-9);
      check("imperial-typed-line-saved-in-metres", Boolean(posts) && posts.unit === "m" && Math.abs(Number(posts.rate) - Number(ratePerMetre("12.50"))) < 1e-9, { stored: S.i2.lines, expectedRate: ratePerMetre("12.50"), expectedQuantity: evidence.expectations.twentyFeetAsMetres });
      const postsCard = await text(lineCard("Posts")); await bring(lineCard("Posts"));
      check("imperial-typed-line-reads-per-foot", /20\.00 ft/.test(postsCard) && /AUD 250\.00/.test(postsCard), { shown: postsCard.slice(0, 200) });
      const d3 = diff(S.snapI1, S.snapI2);
      check("imperial-typed-content-wrote-project-records-and-not-the-preference", !d3.names.some((n) => n.includes(PREF)) && d3.names.length > 0, { diff: d3.names });
      await shot(page, vp.name, "04-imperial-typed-line.png", "imperial: a line typed per foot, saved in metres");
    });

    // ============================================================ 3 back to metric
    await attempt("back-to-metric", async () => {
      await setUnits("Metric");
      S.snapM3 = await snap(); S.m3 = await stored();
      const d = diff(S.snapI2, S.snapM3);
      check("back-in-metric-writes-only-the-preference-removal", onlyPref(d, "removed"), { diff: d.names });
      check("back-in-metric-stored-values-unchanged", JSON.stringify(S.m3) === JSON.stringify(S.i2), { before: S.i2, after: S.m3 });
      await tab("Takeoff"); await page.waitForTimeout(500);
      const rail = await itemRow("Rail").getByLabel("Stock length or pack size for Rail").inputValue();
      check("back-in-metric-pack-reads-in-metres", Math.abs(Number(rail) - Number(evidence.expectations.pack20ft6inAsMetres)) <= 0.0005 + 1e-9, { shown: rail, expected: evidence.expectations.pack20ft6inAsMetres });
      await openTypedForm();
      const posts = await text(lineCard("Posts"));
      check("back-in-metric-typed-line-reads-per-metre", new RegExp(`${evidence.expectations.twentyFeetAsMetres.replace(".", "\\.")} m x ${ratePerMetre("12.50").replace(".", "\\.")} = AUD 250\\.00`).test(posts), { shown: posts.slice(0, 200) });
      await bring(lineCard("Posts")); await shot(page, vp.name, "05-metric-after-round-trip.png", "metric again: the typed-in-feet line reads in metres");
    });

    // ============================================================ 4 more round trips
    await attempt("round-trips", async () => {
      const bad = [];
      for (let i = 1; i <= 3; i++) {
        await setUnits("Imperial"); const a = diff(S.snapI2, await snap());
        await setUnits("Metric"); const b = diff(S.snapM3, await snap());
        if (!(a.same && b.same)) bad.push({ round: i, toImperial: a.names, toMetric: b.names });
      }
      check("three-more-round-trips-leave-every-record-byte-for-byte", bad.length === 0, { bad });
    });

    // ============================================================ 5 reload and exports
    await attempt("reload-and-csv", async () => {
      await tab("Takeoff");
      const csvOf = async (label) => { const [dl] = await Promise.all([page.waitForEvent("download"), button("Download summary CSV").click()]); const path = join(packageDir, "runs", vp.name, `summary-${label}.csv`); mkdirSync(join(packageDir, "runs", vp.name), { recursive: true }); await dl.saveAs(path); return readFileSync(path); };
      const metricCsv = await csvOf("metric");
      await setUnits("Imperial"); await tab("Takeoff");
      const imperialCsv = await csvOf("imperial");
      check("csv-export-is-byte-for-byte-the-same-in-both-systems", sha(metricCsv) === sha(imperialCsv), { metric: sha(metricCsv).slice(0, 16), imperial: sha(imperialCsv).slice(0, 16), header: squash(metricCsv.toString("utf8")).slice(0, 160) });
      const before = await snap();
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
      await tab("Takeoff"); await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30000 }); await page.waitForTimeout(800);
      const d = diff(before, await snap());
      const unit = await unitInUse(page);
      check("reload-in-imperial-keeps-the-choice-and-every-record", unit === "imperial" && d.same && JSON.stringify(await stored()) === JSON.stringify(S.i2), { unit, diff: d.names });
    });

    // ============================================================ 6 a second window
    await attempt("second-window", async () => {
      const before = await snap();
      // The first window keeps Settings > Measurement > Units open: the radio it shows is React state fed by the storage listener, so it only moves if the listener works. The second window of the same
      // project opens read-only (B-12) and has no Settings button at all (the first attempt of this step looked for one and timed out), so it does what another window of this browser can do: it
      // changes the stored choice (Metric is stored as no value).
      await button("Settings").click();
      const aside = page.locator("aside.workspace-settings");
      await aside.getByRole("button", { name: "Measurement", exact: true }).click(); await page.waitForTimeout(400);
      const radio = aside.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ });
      const seenFirst = (await radio.isChecked()) ? "imperial" : "metric";
      const page2 = await context.newPage(); page2.setDefaultTimeout(30000); watchErrors(page2, errors);
      try {
        await page2.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page2.waitForTimeout(5000);
        observe("second-window-first-words", squash(await page2.evaluate(() => document.body.innerText)).slice(0, 220));
        const seenSecond = await page2.evaluate((key) => localStorage.getItem(key), PREF);
        await page2.evaluate((key) => localStorage.removeItem(key), PREF);
        await page.waitForTimeout(1200);
        const followed = (await radio.isChecked()) ? "imperial" : "metric";
        await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); }); await page.waitForTimeout(500);
        const after = await snap();
        const d = diff(before, after);
        const projectKeys = d.names.filter((n) => /fencing-job|price-book|projects:v1|shelf|projectDocuments/.test(n));
        check("second-window-reads-the-same-stored-choice", seenFirst === "imperial" && seenSecond === "imperial", { seenFirst, seenSecond });
        check("a-change-made-in-another-window-reaches-this-one", followed === "metric", { followed });
        check("second-window-and-its-change-wrote-no-project-record", projectKeys.length === 0 && JSON.stringify(d.removed) === JSON.stringify(["ls:" + PREF]) && !d.added.length && !d.changed.length, { projectKeys, all: d.names });
        observe("second-window-storage-names", d.names);
      
      } finally { await page2.close().catch(() => {}); await page.waitForTimeout(800); }
    });

    // ============================================================ 7 a damaged stored value; a browser that cannot save
    await attempt("damaged-and-blocked", async () => {
      await page.evaluate((key) => localStorage.setItem(key, "IMPERIAL "), PREF);
      const before = await snap();
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
      const unit = await unitInUse(page);
      const d = diff(before, await snap()), kept = await page.evaluate((key) => localStorage.getItem(key), PREF);
      check("damaged-preference-reads-as-metric", unit === "metric", { unit });
      check("damaged-preference-is-left-as-found-and-nothing-else-changes", kept === "IMPERIAL " && d.same, { kept, diff: d.names });
      await page.evaluate((key) => localStorage.removeItem(key), PREF);
      // a browser that cannot save the choice (fresh context)
      const blocked = await newContext(vp, { blockPref: true });
      const errors2 = []; const bp = await openApp(blocked, errors2);
      const b0 = await snap(bp);
      await bp.getByRole("button", { name: "Settings", exact: true }).first().click();
      const aside0 = bp.locator("aside.workspace-settings");
      await aside0.getByRole("button", { name: "Measurement", exact: true }).click();
      await aside0.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ }).click(); await bp.waitForTimeout(500);
      const panel = squash(await aside0.locator("fieldset.unit-choice").innerText());
      await shot(bp, vp.name, "06-blocked-write-note.png", "a browser that cannot keep the choice says, right after the click, that it holds for this visit only");
      await aside0.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await bp.keyboard.press("Escape"); }); await bp.waitForTimeout(600);
      const b1 = await snap(bp), db = diff(b0, b1);
      const unitNow = await unitInUse(bp);
      check("blocked-write-says-this-visit-only", /this visit only/i.test(panel) && unitNow === "imperial", { panel: panel.slice(-160), unitNow });
      check("blocked-write-writes-nothing", db.same && (await bp.evaluate((key) => localStorage.getItem(key), PREF)) === null, { diff: db.names });
      // the note was read right after the click; open Settings again and read what the panel says now that the choice still has not been kept
      await bp.getByRole("button", { name: "Settings", exact: true }).first().click(); await bp.waitForTimeout(500);
      const aside = bp.locator("aside.workspace-settings");
      await aside.getByRole("button", { name: "Measurement", exact: true }).click(); await bp.waitForTimeout(400);
      const again = squash(await aside.locator("fieldset.unit-choice").innerText());
      const stillImperial = await aside.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ }).isChecked();
      await shot(bp, vp.name, "06-blocked-write-reopened.png", "Settings opened again in a browser that could not keep the choice: Imperial is still in use for this visit");
      if (stillImperial && !/this visit only/i.test(again) && /Kept on this device/.test(again)) gap("blocked-write-note-is-forgotten-when-settings-is-reopened", "while the choice is held for this visit only, the Units panel keeps saying so", { panelNow: again.slice(-120), imperialStillChosen: stillImperial });
      else observe("blocked-write-note-after-reopening", again.slice(-120));
      await blocked.close();
    });

    // ============================================================ 8 screens that do not follow the choice
    await attempt("other-screens", async () => {
      // The last step, because it gives the project a design: Design > Load demonstration puts walls with figures on the Design screen, then the same screens are read in metric and in imperial.
      await tab("Design");
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1800);
      const figures = (s) => ({ millimetres: (s.match(/\b\d[\d,]*\s?mm\b/g) ?? []).slice(0, 4), feetAndInches: (s.match(/\d+' ?\d*/g) ?? []).slice(0, 3) });
      const read = {};
      for (const system of ["Metric", "Imperial"]) {
        await setUnits(system);
        await tab("Design"); await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(700);
        await page.locator(".arch-design-name").first().scrollIntoViewIfNeeded().catch(() => {});
        const wallInputs = await page.locator('input[aria-label*="height" i], input[aria-label*="thickness" i], input[aria-label*="length" i]').evaluateAll((els) => els.slice(0, 4).map((e) => e.getAttribute("aria-label") + "=" + e.value)).catch(() => []);
        read[system] = { design: figures(squash(await page.evaluate(() => document.body.innerText))), wallInputs };
        if (system === "Imperial") await shot(page, vp.name, "07-design-under-imperial.png", "Design with the demonstration loaded while imperial is chosen");
        await tab("Visualise"); read[system].visualise = squash(await page.evaluate(() => document.body.innerText)).match(/\b\d[\d,.]*\s?(mm|m)\b/g)?.slice(0, 4) ?? [];
        await tab("Checks"); read[system].checks = squash(await page.evaluate(() => document.body.innerText)).match(/\b\d[\d,.]*\s?(mm|m|ft)\b/g)?.slice(0, 4) ?? [];
      }
      observe("design-visualise-checks-in-metric-and-in-imperial", read);
      check("design-screen-reads-the-same-in-both-systems", JSON.stringify(read.Metric.design) === JSON.stringify(read.Imperial.design) && JSON.stringify(read.Metric.wallInputs) === JSON.stringify(read.Imperial.wallInputs), { metric: read.Metric.design, imperial: read.Imperial.design, wallInputs: read.Imperial.wallInputs });
      await setUnits("Metric");
    });

    check("no-browser-errors", errors.length === 0, { errors: errors.slice(0, 3) });
    await context.close();
  }
  evidence.counts = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length, gaps: r.gaps.length, observed: r.observed.length }));
  const failed = [...new Set(evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => c.id)))].sort();
  evidence.failedChecks = failed;
  const perSize = Object.fromEntries(evidence.runs.map((r) => [r.name, r.checks.filter((c) => !c.pass).map((c) => c.id).sort()]));
  evidence.failedPerSize = perSize;
  if (!brk) assert.deepEqual(failed, [], "every check holds: " + failed.join(", "));
  else assert.ok(Object.values(perSize).every((ids) => JSON.stringify(ids) === JSON.stringify([...brk.red].sort())), `the break failed exactly its checks; failed ${JSON.stringify(perSize)} expected ${JSON.stringify(brk.red)}`);
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally {
  await browser?.close();
  if (original) {
    writeFileSync(original.path, original.bytes);
    const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
    evidence.restored = { [brk.file]: restored };
    evidence.result = evidence.result === "PASS" && restored ? "RED AS EXPECTED" : "UNEXPECTED";
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
  }
}
console.log(`U-11 journey ${red ? "(red " + redArg + ") " : ""}${evidence.result}` + (evidence.failure ? " " + evidence.failure.slice(0, 500) : ""));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
