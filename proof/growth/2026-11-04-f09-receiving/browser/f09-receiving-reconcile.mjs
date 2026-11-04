// F-09 delivery docket and receiving: received quantities reconcile the order and the damaged or rejected goods.
// Real headless Chrome, desktop 1280x800 and tablet 834x1112, real clicks, typing and native select choice. Nothing is read back to
// decide what is right: every expected figure is computed here, in exact integer thousandths, from the strings this script types.
//
//   node f09-receiving-reconcile.mjs <base url> [--expect-red=<break>] [--viewport=desktop|tablet] [--tag=name]
//
// Journey, per viewport (one order PO-9: TIMBER-90 100.5 lm, NAIL-60 10 box, GLASS-6 4 sheet; all quantities typed):
//   D1  first docket: short. 40.007 lm timber with 2.007 rejected (reason), nails complete, glass 4 delivered and all 4 rejected.
//   D2  second docket: complete. 62.5 lm timber (delivered 102.507 is MORE than ordered but 100.5 accepted), glass redelivered.
//   D3  third docket: over. 3.015 lm timber, 0.015 rejected (reason). Then the reason is cleared (reported) and put back.
//   D4  a docket line in ANOTHER UNIT (500 m of timber, 5 m rejected): reported, never counted or converted; a good line on the
//       same docket (2 box nails) is counted.
//   reload: every field, the stored draft and the figures again.
//   walk: the same item ordered in another unit (reported, not added); an item listed twice on a docket (second line not counted);
//       refusals in words (blank, too big, four decimals, negative, rejected more than delivered); a duplicate docket number and a
//       duplicate order id; a second order with figures at the 3-decimal limit (999999999.999) alongside PO-9; removal of all of
//       it; a final reload.
//
// Checks are soft: a failed check is recorded and the journey carries on. In an expected-red run ONE named break is applied to the
// source (breaks.mjs), the dev server is shown to be serving it, the journey runs, and the break is restored byte for byte. Every
// check lists the breaks under which it must fail (`red`); the run is RED-AS-EXPECTED only if, at both sizes, exactly the checks
// that list the break failed and every other check passed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BREAKS, applyBreak, headBlob, installRestoreOnExit, restoreAndVerify, servedText, waitForServed } from "./breaks.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a, i) => i >= 2 && !a.startsWith("--")) ?? "http://127.0.0.1:8122/";
const redName = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redName !== "";
const only = (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }].filter((v) => !only || v.name.startsWith(only));
const runsRoot = red ? `runs-red-${redName}` : "runs";
const resultName = `f09-receiving-reconcile${red ? "-red-" + redName : ""}${tag ? "-" + tag : ""}${only ? "-" + only : ""}.json`;
if (red && !BREAKS[redName]) throw new Error(`unknown break ${redName}; known: ${Object.keys(BREAKS).join(", ")}`);

const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const flat = (s) => s.replace(/\s+/g, " ").trim();
const chars = (...codes) => new RegExp("[" + codes.map((c) => String.fromCharCode(c)).join("") + "]", "g");
const clean = (t) => String(t ?? "").replace(chars(0x2013, 0x2014), "-").replace(chars(0xb7), "|").replace(chars(0x2026), "...").replace(chars(0x2018, 0x2019), "'").replace(chars(0x201c, 0x201d), '"').replace(/[^\t\n\r -~]/g, "?");
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

// ---------------------------------------------------------------- the independent reconciler (integer thousandths, no floats)
/** "40.007" -> 40007. Typed strings only; never a number read from the app. */
const milliOf = (s) => {
  const m = /^(\d+)(?:\.(\d{0,3}))?$/.exec(s);
  assert.ok(m, `not a thousandths quantity: ${s}`);
  return Number(m[1]) * 1000 + Number(((m[2] ?? "") + "000").slice(0, 3));
};
/** 100500 -> "100.5", 3000 -> "3", 1 -> "0.001". */
const fmt = (n) => {
  const abs = Math.abs(n), whole = Math.floor(abs / 1000), frac = String(abs % 1000).padStart(3, "0").replace(/0+$/, "");
  return `${n < 0 ? "-" : ""}${whole}${frac ? "." + frac : ""}`;
};

/**
 * The state is exactly what was typed: orders {id,date}; orderLines {order,item,unit,qty}; dockets {no,order,date,by};
 * docketLines {docket,item,unit,del,rej,why}. The rules are the ones the register states: only a docket line for a known order
 * and item, in the order's own unit, is counted; a repeated item on one docket counts once; accepted is delivered minus rejected;
 * the position follows accepted (no returns are typed in this journey, so kept is accepted).
 */
function reconcile(s) {
  const orders = new Map();
  for (const o of s.orders) {
    if (orders.has(o.id)) continue;
    const lines = new Map();
    for (const l of s.orderLines.filter((x) => x.order === o.id)) {
      const existing = lines.get(l.item);
      if (existing && existing.unit !== l.unit) continue;
      lines.set(l.item, { unit: l.unit, ordered: (existing?.ordered ?? 0) + milliOf(l.qty), del: 0, rej: 0 });
    }
    orders.set(o.id, { id: o.id, lines });
  }
  const rejections = [], seenDockets = new Set();
  for (const d of s.dockets) {
    if (seenDockets.has(d.no)) continue;
    seenDockets.add(d.no);
    const order = orders.get(d.order);
    if (!order) continue;
    const seenItems = new Set();
    for (const l of s.docketLines.filter((x) => x.docket === d.no)) {
      if (seenItems.has(l.item)) continue;
      seenItems.add(l.item);
      const line = order.lines.get(l.item);
      if (!line || line.unit !== l.unit) continue;
      line.del += milliOf(l.del);
      line.rej += milliOf(l.rej);
      if (milliOf(l.rej) > 0) rejections.push(`Docket ${d.no} (${d.date}, received by ${d.by}): ${fmt(milliOf(l.rej))} ${l.unit} of ${l.item} rejected, ${l.why.trim() === "" ? "no reason recorded" : `reason: ${l.why.trim()}`}.`);
    }
  }
  const receiving = {}, invoicing = {}, keptOf = {};
  for (const o of orders.values()) {
    for (const [item, l] of o.lines) {
      const accepted = l.del - l.rej;
      const position = accepted < l.ordered ? `Short by ${fmt(l.ordered - accepted)}` : accepted > l.ordered ? `Over by ${fmt(accepted - l.ordered)}` : "Complete";
      receiving[`${o.id}/${item}`] = [item, l.unit, fmt(l.ordered), fmt(l.del), fmt(l.rej), fmt(accepted), "0", fmt(accepted), position];
      invoicing[`${o.id}/${item}`] = [item, l.unit, fmt(accepted), "0", accepted === 0 ? "Matches kept" : `${fmt(accepted)} not invoiced yet`];
      keptOf[`${o.id}/${item}`] = accepted;
    }
  }
  return { receiving, invoicing, keptOf, rejections };
}

// ---------------------------------------------------------------- the synthetic fixture (no real supplier, plan, address or person)
const ORDER = { id: "PO-9", date: "2026-10-10" };
const ORDER_LINES = [{ item: "TIMBER-90", unit: "lm", qty: "100.5" }, { item: "NAIL-60", unit: "box", qty: "10" }, { item: "GLASS-6", unit: "sheet", qty: "4" }];
const DOCKETS = {
  D1: { no: "D1", order: "PO-9", date: "2026-10-12", by: "Storeman", lines: [
    { item: "TIMBER-90", unit: "lm", del: "40.007", rej: "2.007", why: "Water damaged ends" },
    { item: "NAIL-60", unit: "box", del: "10", rej: "0", why: "" },
    { item: "GLASS-6", unit: "sheet", del: "4", rej: "4", why: "Cracked in transit" }] },
  D2: { no: "D2", order: "PO-9", date: "2026-10-14", by: "Foreman", lines: [
    { item: "TIMBER-90", unit: "lm", del: "62.5", rej: "0", why: "" },
    { item: "GLASS-6", unit: "sheet", del: "4", rej: "0", why: "" }] },
  D3: { no: "D3", order: "PO-9", date: "2026-10-16", by: "Storeman", lines: [
    { item: "TIMBER-90", unit: "lm", del: "3.015", rej: "0.015", why: "Chipped corners" }] },
  D4: { no: "D4", order: "PO-9", date: "2026-10-17", by: "Foreman", lines: [
    { item: "TIMBER-90", unit: "m", del: "500", rej: "5", why: "Wrong unit supplied" },
    { item: "NAIL-60", unit: "box", del: "2", rej: "0", why: "" }] },
};
const BIG = { order: { id: "PO-BIG", date: "2026-10-10" }, line: { order: "PO-BIG", item: "BIGITEM", unit: "lm", qty: "999999999.999" }, docket: { no: "D5", order: "PO-BIG", date: "2026-10-18", by: "Foreman" }, docketLine: { docket: "D5", item: "BIGITEM", unit: "lm", del: "999999999.999", rej: "0.001", why: "Chipped" } };

const unitIssue = (docket, item, docketUnit, orderUnit) => `Docket ${docket} lists item ${item} in ${docketUnit} but the order has it in ${orderUnit}. It is not counted and not converted.`;
const conflictIssue = (order, item, first, other) => `Order ${order} lists item ${item} in ${first} and again in ${other}. The second line is not added, because the units cannot be summed.`;
const twiceIssue = (docket, item) => `Docket ${docket} lists item ${item} more than once. Only the first line is counted.`;
const noReasonIssue = (docket, qty, item) => `Docket ${docket} rejects ${qty} of ${item} with no reason recorded.`;

// ---------------------------------------------------------------- which breaks each check must fail under
const STAGES = ["D1", "D2", "D3", "D3b", "D4", "reload", "orderline", "orderline-removed", "dupline", "dupline-removed", "dupdocket-removed", "big", "big-removed", "final"];
// First stage whose whole-table figures a break changes (found by reasoning from the break, confirmed by the red runs).
const FIG_FROM = { "other-unit-counted": "D4", "rejections-ignored": "D1", "float-drift": "D3", "position-from-delivered": "D1", "display-over-from-delivered": "D3" };
const figRed = (stage) => Object.keys(BREAKS).filter((n) => (n === "order-units-summed" ? stage === "orderline" : STAGES.indexOf(stage) >= STAGES.indexOf(FIG_FROM[n])));
const RED = {
  d1Positions: ["rejections-ignored", "position-from-delivered"],
  d2TimberComplete: ["rejections-ignored", "position-from-delivered"],
  d2GlassRedelivery: ["rejections-ignored", "position-from-delivered"],
  d3TimberOver: ["rejections-ignored", "float-drift", "display-over-from-delivered"],
  otherUnitTimber: ["other-unit-counted", "rejections-ignored", "float-drift", "display-over-from-delivered"],
  otherUnitRejection: ["other-unit-counted"],
  orderedNotSummed: ["order-units-summed"],
  bigExact: ["rejections-ignored", "position-from-delivered"],
};

const changes = git(["status", "--porcelain", "--", "src"]) ?? "";
const evidence = {
  schema: "xray.field.f09-receiving-reconcile/v1", mode: red ? `expected-red:${redName}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes },
  fixture: { order: ORDER, orderLines: ORDER_LINES, dockets: DOCKETS, big: BIG, note: "synthetic values typed through the screen; every expected figure is computed in the harness from these strings in integer thousandths" },
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh browser context per size.",
  runs: [], browserErrors: [], result: "RUNNING",
};
if (!red) assert.equal(changes, "", "a green run needs an untouched src tree: " + changes);
else assert.equal(changes, "", "an expected-red run applies its own break; start from an untouched src tree: " + changes);

function makeUi(page, run, vpName) {
  const runDir = join(packageDir, runsRoot, vpName);
  mkdirSync(runDir, { recursive: true });
  const ui = { page, form: null, delivery: null };
  const workbench = page.locator(".industry-workbench");
  ui.settle = () => page.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 90_000 });
  ui.saved = async () => { await page.locator('[data-draft-industry="construction"][data-draft-save="saved"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(150); };
  ui.press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(150); };
  ui.fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(50); };
  ui.choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
  ui.shot = async (file, label, target, block = "start") => {
    // An expected-red run keeps only the result captures (plus 08, where the order-units break shows).
    if (red && !(/^(02|03|05|07)-/.test(file) || (redName === "order-units-summed" && /^08-/.test(file)))) return;
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) }), vp = page.viewportSize(), info = pngInfo(bytes);
    assert.equal(info.width, vp.width, "capture width"); assert.equal(info.height, vp.height, "capture height");
    run.screenshots.push({ file: `${runsRoot}/${vpName}/${file}`, label, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  };
  ui.openWorksheet = async () => {
    await ui.press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    await workbench.waitFor({ timeout: 30_000 });
    if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await ui.press(workbench.locator("> summary"));
    await ui.choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
    await page.keyboard.press("Escape");
    ui.form = workbench.locator("form[data-construction-worksheet]");
    await ui.form.waitFor({ timeout: 30_000 });
    ui.delivery = ui.form.locator('fieldset:has(> legend:text-is("Delivery receiving"))');
    await ui.delivery.waitFor({ timeout: 30_000 });
  };
  ui.section = (legend) => ui.delivery.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  ui.add = async (button, legend, fields) => {
    await ui.press(ui.delivery.getByRole("button", { name: button, exact: true }));
    const row = ui.section(legend);
    await row.waitFor();
    for (const [label, value] of fields) if (value !== "") await ui.fill(row.getByLabel(label, { exact: true }), value);
    return row;
  };
  ui.calculate = async () => {
    await ui.press(ui.form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    await page.locator("[data-construction-result], [data-construction-error]").first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(250);
  };
  ui.result = () => ui.form.locator('[data-construction-section="delivery-receiving"]');
  ui.waitResult = async () => { await ui.result().waitFor({ timeout: 15_000 }); };
  ui.error = async () => flat(await ui.form.locator("[data-construction-error]").first().innerText({ timeout: 5000 }));
  const table = async (attr) => {
    const out = {};
    for (const row of await ui.form.locator(`[${attr}]`).all()) out[await row.getAttribute(attr)] = (await row.locator("td").allInnerTexts()).map(flat);
    return out;
  };
  ui.receivingRows = () => table("data-delivery-item");
  ui.invoicingRows = () => table("data-delivery-invoice");
  ui.issues = async () => (await ui.result().locator(":scope > ul:not([data-delivery-rejections]) > li").allInnerTexts()).map(flat);
  ui.rejectionItems = async () => (await ui.result().locator(":scope > ul[data-delivery-rejections] > li").allInnerTexts()).map(flat);
  ui.noIssuesNote = async () => (await ui.result().locator(":scope > p.industry-note").allInnerTexts()).map(flat).includes("No issues reported by this check.");
  ui.tablesFit = () => ui.result().locator(".industry-table-wrap").evaluateAll((list) => list.map((e) => ({ client: e.clientWidth, scroll: e.scrollWidth })));
  ui.snapshot = () => ui.delivery.evaluate((root) => {
    const sets = [...root.querySelectorAll("fieldset")].map((fs) => ({ fs, legend: (fs.querySelector(":scope > legend")?.textContent ?? "").trim() }));
    const val = (fs, label) => { const l = [...fs.querySelectorAll("label")].find((x) => (x.firstChild?.textContent ?? "") === label); return l?.querySelector("input")?.value ?? null; };
    const rows = (re) => sets.filter((x) => re.test(x.legend)).map((x) => x.fs);
    return {
      orders: rows(/^Order \d+$/).map((fs) => ({ id: val(fs, "Order"), date: val(fs, "Order date") })),
      orderLines: rows(/^Order line \d+$/).map((fs) => ({ order: val(fs, "Order line order"), item: val(fs, "Order line item"), unit: val(fs, "Order line unit"), qty: val(fs, "Order line ordered quantity") })),
      dockets: rows(/^Docket \d+$/).map((fs) => ({ no: val(fs, "Docket"), order: val(fs, "Docket order"), date: val(fs, "Docket delivered date"), by: val(fs, "Docket received by") })),
      docketLines: rows(/^Docket line \d+$/).map((fs) => ({ docket: val(fs, "Docket line docket"), item: val(fs, "Docket line item"), unit: val(fs, "Docket line unit"), del: val(fs, "Docket line delivered quantity"), rej: val(fs, "Docket line rejected quantity"), why: val(fs, "Docket line rejection reason") })),
    };
  });
  ui.stored = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
    const id = useStudio.getState().job.id, raw = localStorage.getItem(industryDraftKey(id));
    const library = raw ? JSON.parse(raw) : null;
    return { projectId: id, form: library?.drafts?.construction?.form ?? null };
  });
  ui.check = async (id, fn, opts = {}) => {
    const expectedRed = opts.red ?? [], redViewports = opts.redViewports ?? null;
    try { const detail = await fn(); run.checks.push({ id, pass: true, red: expectedRed, redViewports, ...(detail ?? {}) }); }
    catch (e) { run.checks.push({ id, pass: false, red: expectedRed, redViewports, error: clean(String(e?.message ?? e)).slice(0, 900) }); }
  };
  return ui;
}

let livePage = null;
async function newSession(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  livePage = page;
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${vp.name}]: ${clean(m.text())}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${vp.name}]: ${clean(e.message)}`));
  await page.goto(baseUrl, { timeout: 120_000 });
  return { context, page };
}

const storedShape = (s) => ({
  deliveryOrders: s.orders.map((o) => ({ orderId: o.id, orderedOn: o.date })),
  deliveryOrderLines: s.orderLines.map((l) => ({ orderId: l.order, itemCode: l.item, unit: l.unit, orderedQty: l.qty })),
  deliveryDockets: s.dockets.map((d) => ({ docketNumber: d.no, orderId: d.order, deliveredOn: d.date, receivedBy: d.by })),
  deliveryDocketLines: s.docketLines.map((l) => ({ docketNumber: l.docket, itemCode: l.item, unit: l.unit, deliveredQty: l.del, rejectedQty: l.rej, rejectionReason: l.why })),
});

async function runViewport(browser, vp) {
  const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], screenshots: [], found: {} };
  evidence.runs.push(run);
  const { context, page } = await newSession(browser, vp);
  const ui = makeUi(page, run, vp.name);
  const S = { orders: [], orderLines: [], dockets: [], docketLines: [] };
  try {
    await ui.settle();
    await ui.openWorksheet();

    // typed-row helpers: each types through the screen AND records the same strings in S, the harness's own record
    const addOrder = async (o) => { await ui.add("Add order", `Order ${S.orders.length + 1}`, [["Order", o.id], ["Order date", o.date]]); S.orders.push({ ...o }); };
    const addOrderLine = async (l) => { await ui.add("Add order line", `Order line ${S.orderLines.length + 1}`, [["Order line order", l.order], ["Order line item", l.item], ["Order line unit", l.unit], ["Order line ordered quantity", l.qty]]); S.orderLines.push({ ...l }); };
    const addDocketHeader = async (d) => { await ui.add("Add docket", `Docket ${S.dockets.length + 1}`, [["Docket", d.no], ["Docket order", d.order], ["Docket delivered date", d.date], ["Docket received by", d.by]]); S.dockets.push({ no: d.no, order: d.order, date: d.date, by: d.by }); };
    const addDocketLine = async (docket, l) => {
      const row = await ui.add("Add docket line", `Docket line ${S.docketLines.length + 1}`, [["Docket line docket", docket], ["Docket line item", l.item], ["Docket line unit", l.unit], ["Docket line delivered quantity", l.del], ["Docket line rejected quantity", l.rej], ["Docket line rejection reason", l.why]]);
      S.docketLines.push({ docket, item: l.item, unit: l.unit, del: l.del, rej: l.rej, why: l.why });
      return row;
    };
    const addDocket = async (d) => { await addDocketHeader(d); for (const l of d.lines) await addDocketLine(d.no, l); };
    const removeLast = async (button, arr) => { await ui.press(ui.delivery.getByRole("button", { name: button, exact: true })); arr.pop(); };
    const here = () => reconcile(S);
    const nowDom = async () => { const snap = await ui.snapshot(); assert.deepEqual(snap, S, "the fields on screen equal what was typed"); };

    /** The full independent comparison for one stage: receiving table, invoicing table, rejection list, and the internal cross-check. */
    const figures = async (stage, issuesExpected) => {
      await ui.waitResult();
      const exp = here();
      const rows = await ui.receivingRows(), inv = await ui.invoicingRows();
      assert.deepEqual(rows, exp.receiving, `receiving table at ${stage}`);
      assert.deepEqual(inv, exp.invoicing, `invoicing table at ${stage}`);
      assert.deepEqual(await ui.rejectionItems(), exp.rejections, `rejection list at ${stage}`);
      if (issuesExpected !== undefined) assert.deepEqual([...(await ui.issues())].sort(), [...issuesExpected].sort(), `issue sentences at ${stage}`);
      return { rows };
    };
    // The same two tables disagree with each other only if the app is internally inconsistent; a broken rule keeps them consistent.
    const consistent = async () => {
      await ui.waitResult();
      const rows = await ui.receivingRows(), inv = await ui.invoicingRows();
      const keys = Object.keys(rows);
      assert.ok(keys.length > 0, "there are rows");
      for (const k of keys) { assert.equal(inv[k]?.[2], rows[k][7], `kept in the invoicing table equals kept in the receiving table for ${k}`); assert.equal(rows[k][5], rows[k][7], `accepted equals kept with no returns for ${k}`); }
    };
    const cleanResult = async () => { assert.ok(await ui.noIssuesNote(), "the check reports no issues"); assert.deepEqual(await ui.issues(), []); };

    // ---------------------------------------------------------------- empty
    await ui.check("empty-says-nothing-entered", async () => {
      await ui.calculate();
      await ui.form.locator("[data-construction-result]").waitFor();
      assert.equal(await ui.result().count(), 0, "no delivery receiving section when nothing is entered");
      assert.match(flat(await ui.form.locator("[data-construction-result]").innerText()), /Nothing entered yet/);
    });
    await addOrder(ORDER);
    await ui.check("order-without-lines-is-refused-in-words", async () => {
      await ui.calculate();
      assert.equal(await ui.error(), "Order 1: add at least one order line for PO-9.");
    });
    for (const l of ORDER_LINES) await addOrderLine({ order: ORDER.id, ...l });
    await addDocketHeader({ no: "D1", order: "PO-9", date: DOCKETS.D1.date, by: DOCKETS.D1.by });
    await ui.check("docket-without-lines-is-refused-in-words", async () => {
      await ui.calculate();
      assert.equal(await ui.error(), "Docket 1: add at least one docket line for D1.");
    });

    // ---------------------------------------------------------------- D1: short, with a damaged-goods rejection and a fully rejected delivery
    for (const l of DOCKETS.D1.lines) await addDocketLine("D1", l);
    await ui.check("typed-fields-are-what-the-harness-typed-d1", nowDom);
    await ui.shot("00-order-and-d1-entered.png", "Order PO-9 with three lines and docket D1 with three lines entered", ui.section("Docket line 1"));
    await ui.calculate();
    await ui.check("d1-figures-match-the-hand-check", () => figures("D1", []), { red: figRed("D1") });
    await ui.check("d1-positions-short-short-complete", async () => {
      const rows = await ui.receivingRows();
      assert.equal(rows["PO-9/TIMBER-90"][8], "Short by 62.5");   // 100.5 - (40.007 - 2.007) = 62.5
      assert.equal(rows["PO-9/NAIL-60"][8], "Complete");
      assert.equal(rows["PO-9/GLASS-6"][8], "Short by 4");        // 4 delivered but all 4 rejected: nothing accepted
      assert.deepEqual(rows["PO-9/GLASS-6"].slice(3, 6), ["4", "4", "0"]);
    }, { red: RED.d1Positions });
    await ui.check("d1-rejections-listed-with-reason-docket-date-receiver", async () => {
      assert.deepEqual(await ui.rejectionItems(), [
        "Docket D1 (2026-10-12, received by Storeman): 2.007 lm of TIMBER-90 rejected, reason: Water damaged ends.",
        "Docket D1 (2026-10-12, received by Storeman): 4 sheet of GLASS-6 rejected, reason: Cracked in transit."]);
    });
    await ui.check("d1-no-issues-reported", cleanResult);
    await ui.check("d1-two-tables-agree-with-each-other", consistent);
    await ui.shot("01-d1-short.png", "After docket D1: timber short by 62.5, nails complete, glass short by 4 (all 4 delivered were rejected); two rejections with reasons", ui.result());

    // ---------------------------------------------------------------- D2: complete although more was delivered than ordered
    await addDocket(DOCKETS.D2);
    await ui.check("d2-result-clears-when-an-input-changes", async () => { assert.equal(await ui.form.locator("[data-construction-result]").count(), 0); });
    await ui.calculate();
    await ui.check("d2-figures-match-the-hand-check", () => figures("D2", []), { red: figRed("D2") });
    await ui.check("d2-timber-complete-because-the-rejection-is-not-accepted", async () => {
      const t = (await ui.receivingRows())["PO-9/TIMBER-90"];
      assert.ok(milliOf(t[3]) > milliOf(t[2]), "delivered exceeds ordered (102.507 > 100.5)");
      assert.deepEqual(t, ["TIMBER-90", "lm", "100.5", "102.507", "2.007", "100.5", "0", "100.5", "Complete"]);
    }, { red: RED.d2TimberComplete });
    await ui.check("d2-glass-redelivered-after-a-full-rejection-is-complete", async () => {
      assert.deepEqual((await ui.receivingRows())["PO-9/GLASS-6"], ["GLASS-6", "sheet", "4", "8", "4", "4", "0", "4", "Complete"]);
    }, { red: RED.d2GlassRedelivery });
    await ui.check("d2-no-issues-reported", cleanResult);
    await ui.check("d2-two-tables-agree-with-each-other", consistent);
    await ui.shot("02-d2-complete.png", "After docket D2: timber delivered 102.507 but accepted 100.5, Complete; glass redelivered, Complete", ui.result());

    // ---------------------------------------------------------------- D3: over-delivery, with a rejection reason
    await addDocket(DOCKETS.D3);
    await ui.calculate();
    await ui.check("d3-figures-match-the-hand-check", () => figures("D3", []), { red: figRed("D3") });
    await ui.check("d3-timber-over-by-exactly-3", async () => {
      assert.deepEqual((await ui.receivingRows())["PO-9/TIMBER-90"], ["TIMBER-90", "lm", "100.5", "105.522", "2.022", "103.5", "0", "103.5", "Over by 3"]);
    }, { red: RED.d3TimberOver });
    await ui.check("d3-rejections-listed-with-reason-docket-date-receiver", async () => {
      assert.deepEqual(await ui.rejectionItems(), [
        "Docket D1 (2026-10-12, received by Storeman): 2.007 lm of TIMBER-90 rejected, reason: Water damaged ends.",
        "Docket D1 (2026-10-12, received by Storeman): 4 sheet of GLASS-6 rejected, reason: Cracked in transit.",
        "Docket D3 (2026-10-16, received by Storeman): 0.015 lm of TIMBER-90 rejected, reason: Chipped corners."]);
    });
    await ui.check("d3-no-issues-reported-over-is-shown-not-judged", cleanResult);
    await ui.check("d3-two-tables-agree-with-each-other", consistent);
    await ui.shot("03-d3-over.png", "After docket D3: timber over by 3 (kept 103.5 against 100.5 ordered), three rejections each with its reason", ui.result());

    // the receiver's reason removed: the rejection is still counted, and reported
    const reasonBox = ui.section(`Docket line ${S.docketLines.length}`).getByLabel("Docket line rejection reason", { exact: true });
    await ui.fill(reasonBox, "");
    S.docketLines[S.docketLines.length - 1].why = "";
    await ui.calculate();
    await ui.check("d3b-rejection-without-reason-is-reported-and-listed", async () => {
      await ui.waitResult();
      assert.deepEqual(await ui.issues(), [noReasonIssue("D3", "0.015", "TIMBER-90")]);
      assert.ok((await ui.rejectionItems()).includes("Docket D3 (2026-10-16, received by Storeman): 0.015 lm of TIMBER-90 rejected, no reason recorded."));
    });
    await ui.check("d3b-figures-unchanged-by-a-missing-reason", () => figures("D3b", [noReasonIssue("D3", "0.015", "TIMBER-90")]), { red: figRed("D3b") });
    await ui.shot("04-reason-missing.png", "Docket D3's reason cleared: the same figures, the rejection listed as no reason recorded, and the sentence", ui.result());
    await ui.fill(reasonBox, "Chipped corners");
    S.docketLines[S.docketLines.length - 1].why = "Chipped corners";
    await ui.calculate();
    await ui.check("d3c-reason-put-back-no-issues", async () => { await ui.waitResult(); await cleanResult(); assert.ok((await ui.rejectionItems()).includes("Docket D3 (2026-10-16, received by Storeman): 0.015 lm of TIMBER-90 rejected, reason: Chipped corners.")); });

    // ---------------------------------------------------------------- D4: a docket line in another unit
    await addDocket(DOCKETS.D4);
    await ui.check("typed-fields-are-what-the-harness-typed-d4", nowDom);
    await ui.shot("06-d4-other-unit-line-entered.png", "Docket D4 entered: its timber line is typed in m (500 delivered, 5 rejected) while the order is in lm; its nails line is box", ui.section(`Docket line ${S.docketLines.length - 1}`));
    await ui.calculate();
    const d4Issues = [unitIssue("D4", "TIMBER-90", "m", "lm")];
    await ui.check("d4-figures-match-the-hand-check", () => figures("D4", d4Issues), { red: figRed("D4") });
    await ui.check("d4-timber-has-no-trace-of-the-500-m-docket-line", async () => {
      const rows = await ui.receivingRows(), inv = await ui.invoicingRows();
      assert.deepEqual(Object.keys(rows).filter((k) => k.includes("TIMBER")), ["PO-9/TIMBER-90"], "one timber row, no row for metres");
      assert.deepEqual(rows["PO-9/TIMBER-90"], ["TIMBER-90", "lm", "100.5", "105.522", "2.022", "103.5", "0", "103.5", "Over by 3"], "exactly the figures before D4");
      const text = flat(await ui.result().innerText());
      assert.ok(!/\b(500|495|605\.522|600\.522|5\.5)\b/.test(rows["PO-9/TIMBER-90"].join(" ") + " " + inv["PO-9/TIMBER-90"].join(" ")), "no 500, 495 or 605 in the timber rows");
      assert.ok(!/ m of TIMBER-90 /.test(text), "no rejection in metres is listed");
    }, { red: RED.otherUnitTimber });
    await ui.check("d4-other-unit-line-reported-in-words-not-converted", async () => {
      assert.deepEqual(await ui.issues(), d4Issues);
      assert.ok(/not counted and not converted/.test((await ui.issues())[0]));
    });
    await ui.check("d4-other-unit-rejection-is-not-listed", async () => {
      assert.deepEqual(await ui.rejectionItems(), [
        "Docket D1 (2026-10-12, received by Storeman): 2.007 lm of TIMBER-90 rejected, reason: Water damaged ends.",
        "Docket D1 (2026-10-12, received by Storeman): 4 sheet of GLASS-6 rejected, reason: Cracked in transit.",
        "Docket D3 (2026-10-16, received by Storeman): 0.015 lm of TIMBER-90 rejected, reason: Chipped corners."]);
    }, { red: RED.otherUnitRejection });
    await ui.check("d4-good-line-on-the-same-docket-is-counted", async () => {
      assert.deepEqual((await ui.receivingRows())["PO-9/NAIL-60"], ["NAIL-60", "box", "10", "12", "0", "12", "0", "12", "Over by 2"]);
    });
    await ui.check("d4-two-tables-agree-with-each-other", consistent);
    await ui.check("d4-both-tables-fit-their-column", async () => {
      const fit = await ui.tablesFit();
      assert.ok(fit.length === 2 && fit.every((w) => w.scroll <= w.client + 1), `tables overflow: ${JSON.stringify(fit)}`);
      return { fit };
    }, { red: ["float-drift"], redViewports: ["desktop-1280x800"] });   // the drift digits (2.0220000000000002) widen a cell until the desktop column scrolls; the wider tablet column still fits
    await ui.shot("05-d4-other-unit-not-counted.png", "After docket D4: timber unchanged (500 m not counted, not converted); nails over by 2; the sentence names docket D4", ui.result());

    // ---------------------------------------------------------------- reload
    await ui.saved();
    const storedBefore = await ui.stored();
    run.found.projectId = storedBefore.projectId;
    await ui.check("stored-draft-holds-exactly-the-typed-strings", async () => {
      const f = storedBefore.form, want = storedShape(S);
      for (const k of Object.keys(want)) assert.deepEqual(f?.[k], want[k], `stored ${k}`);
    });
    await page.reload();
    await ui.settle();
    await ui.openWorksheet();
    await ui.check("reload-every-field-is-what-was-typed", nowDom);
    await ui.check("reload-stored-draft-unchanged", async () => { const s = await ui.stored(); assert.deepEqual(s.form, storedBefore.form); });
    await ui.calculate();
    await ui.check("reload-figures-match-the-hand-check", () => figures("reload", d4Issues), { red: figRed("reload") });
    await ui.check("reload-other-unit-line-still-not-counted", async () => {
      assert.deepEqual((await ui.receivingRows())["PO-9/TIMBER-90"], ["TIMBER-90", "lm", "100.5", "105.522", "2.022", "103.5", "0", "103.5", "Over by 3"]);
      assert.deepEqual(await ui.issues(), d4Issues);
    }, { red: RED.otherUnitTimber });
    await ui.shot("07-after-reload.png", "After a reload: the same fields and the same figures", ui.result());

    // ---------------------------------------------------------------- walk: the same item ordered in another unit
    await addOrderLine({ order: "PO-9", item: "TIMBER-90", unit: "m", qty: "50" });
    await ui.calculate();
    await ui.check("orderline-other-unit-conflict-is-reported", async () => {
      await ui.waitResult();
      assert.deepEqual([...(await ui.issues())].sort(), [conflictIssue("PO-9", "TIMBER-90", "lm", "m"), unitIssue("D4", "TIMBER-90", "m", "lm")].sort());
    }, { red: ["order-units-summed"] });   // under that break the order is in m, so every lm docket line is reported instead and D4's m line is counted
    await ui.check("orderline-second-unit-is-not-added-to-the-first", async () => {
      const t = (await ui.receivingRows())["PO-9/TIMBER-90"];
      assert.equal(t[1], "lm"); assert.equal(t[2], "100.5", "ordered stays 100.5 (not 150.5)");
    }, { red: RED.orderedNotSummed });
    await ui.check("orderline-figures-match-the-hand-check", () => figures("orderline", undefined), { red: figRed("orderline") });
    await ui.shot("08-orderline-unit-conflict.png", "TIMBER-90 ordered again in m: reported, not added to the lm line", ui.result());
    await removeLast("Remove order line 4", S.orderLines);
    await ui.calculate();
    await ui.check("orderline-removed-figures-match-the-hand-check", () => figures("orderline-removed", d4Issues), { red: figRed("orderline-removed") });

    // ---------------------------------------------------------------- walk: an item listed twice on one docket, then refusals
    await addDocketLine("D2", { item: "TIMBER-90", unit: "lm", del: "7", rej: "0", why: "" });
    await ui.calculate();
    await ui.check("dupline-second-line-of-an-item-on-a-docket-is-not-counted", async () => {
      await ui.waitResult();
      assert.deepEqual([...(await ui.issues())].sort(), [twiceIssue("D2", "TIMBER-90"), unitIssue("D4", "TIMBER-90", "m", "lm")].sort());
    });
    await ui.check("dupline-figures-match-the-hand-check", () => figures("dupline", undefined), { red: figRed("dupline") });
    const tmp = ui.section(`Docket line ${S.docketLines.length}`);
    const refuse = async (id, field, label, value, expected) => {
      await ui.fill(tmp.getByLabel(label, { exact: true }), value);
      await ui.calculate();
      await ui.check(id, async () => { assert.equal(await ui.error(), expected); });
    };
    const n = S.docketLines.length;
    await refuse("refusal-blank-delivered-quantity", "del", "Docket line delivered quantity", "", `Docket line ${n} delivered quantity: enter the value (0 if none).`);
    await refuse("refusal-too-big-delivered-quantity", "del", "Docket line delivered quantity", "1000000001", `Docket line ${n} delivered quantity: value is outside the supported numeric range.`);
    await ui.shot("09-refusal-too-big.png", "A delivered quantity of 1000000001 is refused in words", ui.form.locator("[data-construction-error]"), "center");
    await refuse("refusal-four-decimals", "del", "Docket line delivered quantity", "0.0005", `Docket line ${n} delivered quantity: enter at most 3 decimal places.`);
    await refuse("refusal-negative", "del", "Docket line delivered quantity", "-1", `Docket line ${n} delivered quantity: enter an explicit decimal value.`);
    await ui.fill(tmp.getByLabel("Docket line delivered quantity", { exact: true }), "2");
    await refuse("refusal-rejected-more-than-delivered", "rej", "Docket line rejected quantity", "3", `Docket line ${n} rejected quantity: more than the 2 delivered.`);
    await removeLast(`Remove docket line ${n}`, S.docketLines);
    await ui.calculate();
    await ui.check("dupline-removed-figures-match-the-hand-check", () => figures("dupline-removed", d4Issues), { red: figRed("dupline-removed") });

    // ---------------------------------------------------------------- walk: duplicate docket number, duplicate order id
    await addDocketHeader({ no: "D1", order: "PO-9", date: "2026-10-18", by: "Foreman" });
    await ui.calculate();
    await ui.check("duplicate-docket-number-is-refused-in-words", async () => { assert.equal(await ui.error(), "Docket 5: D1 is listed more than once."); });
    await removeLast("Remove docket 5", S.dockets);
    await ui.calculate();
    await ui.check("dupdocket-removed-figures-match-the-hand-check", () => figures("dupdocket-removed", d4Issues), { red: figRed("dupdocket-removed") });
    await addOrder({ id: "PO-9", date: "2026-10-10" });
    await ui.calculate();
    await ui.check("duplicate-order-id-is-refused-in-words", async () => { assert.equal(await ui.error(), "Order 2: PO-9 is listed more than once."); });
    await ui.fill(ui.section("Order 2").getByLabel("Order", { exact: true }), "PO-BIG");
    S.orders[1].id = "PO-BIG";

    // ---------------------------------------------------------------- walk: a second order at the 3-decimal limit, beside PO-9
    await addOrderLine(BIG.line);
    await addDocketHeader(BIG.docket);
    await addDocketLine("D5", BIG.docketLine);
    await ui.calculate();
    await ui.check("big-figures-match-the-hand-check", () => figures("big", d4Issues), { red: figRed("big") });
    await ui.check("big-limit-quantity-stays-exact-in-thousandths", async () => {
      assert.deepEqual((await ui.receivingRows())["PO-BIG/BIGITEM"], ["BIGITEM", "lm", "999999999.999", "999999999.999", "0.001", "999999999.998", "0", "999999999.998", "Short by 0.001"]);
    }, { red: RED.bigExact });
    await ui.check("big-second-order-does-not-change-po-9", async () => {
      const rows = await ui.receivingRows(), exp = reconcile({ ...S, orders: [S.orders[0]] }).receiving;
      for (const k of Object.keys(exp)) assert.deepEqual(rows[k], exp[k], k);
    }, { red: figRed("big") });
    run.found.bigTablesFit = await ui.tablesFit();
    await ui.shot("10-big-order-beside-po-9.png", "A second order PO-BIG at the three-decimal limit (999999999.999) beside PO-9, both exact", ui.result());
    // Where the receiving table is wider than its column it scrolls inside its own region; show the end of it so the Position cell is seen.
    const bigWrap = ui.result().locator(".industry-table-wrap").nth(2);
    await bigWrap.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
    await ui.shot("10b-big-receiving-table-scrolled-to-its-end.png", "The PO-BIG receiving table scrolled to its right end: Kept 999999999.998 and Position Short by 0.001", bigWrap);
    await removeLast("Remove docket line 9", S.docketLines);
    await removeLast("Remove docket 5", S.dockets);
    await removeLast("Remove order line 4", S.orderLines);
    await removeLast("Remove order 2", S.orders);
    await ui.calculate();
    await ui.check("big-removed-figures-match-the-hand-check", () => figures("big-removed", d4Issues), { red: figRed("big-removed") });

    // ---------------------------------------------------------------- final reload
    await ui.saved();
    await page.reload();
    await ui.settle();
    await ui.openWorksheet();
    await ui.check("final-reload-every-field-is-what-was-typed", nowDom);
    await ui.check("final-reload-stored-draft-holds-exactly-the-typed-strings", async () => {
      const s = await ui.stored(), want = storedShape(S);
      for (const k of Object.keys(want)) assert.deepEqual(s.form?.[k], want[k], `stored ${k}`);
    });
    await ui.calculate();
    await ui.check("final-reload-figures-match-the-hand-check", () => figures("final", d4Issues), { red: figRed("final") });
    await ui.shot("11-final-reload.png", "After the walk and a second reload: back to PO-9 with docket D4's other-unit line still not counted", ui.result());
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------- run, with a break applied only in an expected-red run
let browser = null, failure = null, breakInfo = null;
if (red) installRestoreOnExit();
try {
  if (red) {
    const before = await waitForServed(baseUrl, redName, false, 20_000).catch((e) => { throw e; });
    const b = applyBreak(redName);
    const diff = git(["diff", "--", b.file]) ?? "";
    const served = await waitForServed(baseUrl, redName, true);
    breakInfo = { name: redName, file: b.file, layer: b.layer, headBlob: headBlob(b.file), servedBeforeBreakWithoutIt: before, servedAfterBreakWithIt: served, diff };
    evidence.source.changesDuringRun = git(["status", "--porcelain", "--", "src"]);
    evidence.break = breakInfo;
  }
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  evidence.browser = { channel: "chrome", headless: true, version: browser.version() };
  for (const vp of VIEWPORTS) {
    try { await runViewport(browser, vp); }
    catch (error) {
      const run = evidence.runs.find((r) => r.name === vp.name);
      const detail = clean(String(error?.stack ?? error)).split("\n").slice(0, 14).join(" | ");
      try { await livePage?.screenshot({ path: join(packageDir, `.fatal-${vp.name}.png`) }); } catch { /* the page may be gone */ }
      if (run) run.fatal = detail; else evidence.runs.push({ name: vp.name, fatal: detail });
    }
  }
} catch (error) { failure = error; }
finally {
  if (browser) await browser.close();
  if (red) {
    const restored = restoreAndVerify();
    evidence.restore = restored;
    try { evidence.restoreServed = { servedWithoutBreakAfterRestore: true, ...(await waitForServed(baseUrl, redName, false, 45_000)) }; } catch (e) { evidence.restoreServed = { servedWithoutBreakAfterRestore: false, error: String(e.message ?? e) }; }
    evidence.source.changesAfterRestore = git(["status", "--porcelain", "--", "src"]);
  }
}

// ---------------------------------------------------------------- the verdict
const allChecks = evidence.runs.flatMap((r) => (r.checks ?? []).map((c) => ({ run: r.name, ...c })));
const mustFail = (c) => red && c.red.includes(redName) && (!c.redViewports || c.redViewports.includes(c.run));
const failedChecks = allChecks.filter((c) => !c.pass).map((c) => ({ run: c.run, id: c.id, mustFailUnderThisBreak: mustFail(c), error: c.error }));
const fatal = evidence.runs.filter((r) => r.fatal).map((r) => ({ run: r.name, fatal: r.fatal }));
evidence.summary = {
  checksPerRun: Object.fromEntries(evidence.runs.map((r) => [r.name, { total: (r.checks ?? []).length, passed: (r.checks ?? []).filter((c) => c.pass).length, failed: (r.checks ?? []).filter((c) => !c.pass).length }])),
  failedChecks, fatal, screenshots: evidence.runs.reduce((n, r) => n + (r.screenshots?.length ?? 0), 0),
};
evidence.completedAt = new Date().toISOString();
if (red) {
  const mismatches = allChecks.filter((c) => (!c.pass) !== mustFail(c)).map((c) => ({ run: c.run, id: c.id, failed: !c.pass, mustFail: mustFail(c) }));
  const restoredOk = (evidence.restore ?? []).length > 0 && evidence.restore.every((r) => r.identical) && evidence.source.changesAfterRestore === "" && evidence.restoreServed?.servedWithoutBreakAfterRestore === true;
  evidence.mismatches = mismatches;
  evidence.redAsExpected = !failure && fatal.length === 0 && mismatches.length === 0 && restoredOk && evidence.browserErrors.length === 0 && VIEWPORTS.every((vp) => evidence.runs.some((r) => r.name === vp.name && r.checks?.length));
  evidence.result = evidence.redAsExpected ? "RED-AS-EXPECTED" : "RED-NOT-AS-EXPECTED";
} else {
  evidence.result = !failure && fatal.length === 0 && failedChecks.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL";
}
if (failure) evidence.failure = clean(String(failure.stack ?? failure)).split("\n").slice(0, 6).join(" | ");
evidence.browserErrorCount = evidence.browserErrors.length;
writeFileSync(join(browserDir, resultName), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}${red ? " (" + redName + ")" : ""}: ${Object.entries(evidence.summary.checksPerRun).map(([n, c]) => `${n} ${c.passed}/${c.total} passed`).join("; ")}; ${evidence.summary.screenshots} captures; ${evidence.browserErrors.length} browser errors`);
if (red) { console.log(`  restore: ${JSON.stringify(evidence.restore)}`); for (const m of evidence.mismatches) console.log(`  MISMATCH [${m.run}] ${m.id}: ${m.failed ? "failed" : "passed"} but ${m.mustFail ? "must fail" : "must pass"}`); }
for (const c of failedChecks) console.log(`  failed [${c.run}] ${c.id}${c.mustFailUnderThisBreak ? " (expected under the break)" : ""}: ${String(c.error).slice(0, 200)}`);
for (const f of fatal) console.log(`  FATAL [${f.run}]: ${f.fatal.slice(0, 500)}`);
process.exit(red ? (evidence.redAsExpected ? 0 : 1) : evidence.result === "PASS" ? 0 : 1);
