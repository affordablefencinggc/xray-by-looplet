// U-13 "Onboarding and sample isolation" - "Sample work cannot be mistaken for the user's source project." Second journey (wk-b12, 2026-11-08): what the 2026-11-07 journey did not walk.
// Headless Chromium, a fresh browser context per part, real clicks and real typing, desktop 1280x800 and tablet 834x1112, SHA-256 of every IndexedDB and localStorage record before and after each step
// (storage-lib.mjs, a verbatim copy of the Z-09 / I-13 lib).
//   A  the Getting started card's Hide choice (a per-browser choice): what it writes, a reload, a second window, a damaged value, a browser that cannot save
//   B  kind 4 of the sample inventory, the labelled sample network in Estimate > Industry worksheets > HVAC: opening writes nothing, Start writes one project record, typing over it, declaring it, adding a run,
//      a reload, a new project beside it
//   C  kind 4, roofing: Sample cuts and Manual cuts (which start with 12 sample cuts): what is said, what is stored
//   D  kind 2 again, with a design the 2026-11-07 journey did not use: Design > Load demonstration over a SAVED design that holds a slab and a room tag but no wall and no line (seeded into the project's stored design, said so)
//   node u13-sample-journey.mjs <base url> [--viewport=desktop|tablet] [--expect-red=<break>]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, selectedViewports, shotWriter, viewportFilter, watchErrors } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `u13-sample-journey${red ? "-red-" + redArg : ""}${vpSuffix}.json`);
const KEY = "xray:onboarding-dismissed";

// ---- PREDICTIONS for the expected-red runs: written before any run (committed first, see README)
const BREAKS = {
  "any-stored-value-hides-the-card": { file: "src/studio/onboardingDismiss.ts",
    from: 'return storage?.getItem(ONBOARDING_DISMISSED_KEY) === "1";', to: 'return storage?.getItem(ONBOARDING_DISMISSED_KEY) != null;',
    why: "any stored value, not only the exact value 1, hides the Getting started card",
    red: ["a-damaged-value-shows-the-card"] },
  "sample-network-says-declared": { file: "src/studio/industries/hvac/HvacCoordinationPanel.tsx",
    from: 'result.network.evidence === "sample" ? "Sample network" : "Declared network"', to: '"Declared network"',
    why: "the HVAC result line calls a sample network a declared network",
    red: ["b-start-with-sample-labels-it-in-every-place", "b-typing-a-reference-keeps-the-sample-label", "b-reload-keeps-the-sample-label"] },
  "added-run-keeps-the-evidence": { file: "src/studio/industries/hvac/HvacCoordinationPanel.tsx",
    from: 'update({ ...network!, evidence: "sample", edges: [...network!.edges,', to: 'update({ ...network!, edges: [...network!.edges,',
    why: "adding a run (a copy of the sample run) no longer marks the network as sample again",
    // PREDICTION: after the person declared the evidence, the added sample run leaves it declared, so the add-run check fails; the reload check then also fails because it expects the evidence to be sample
    // after the reload (it is declared, and the result line says Declared network). Written after reading the journey and before any red run.
    red: ["b-adding-a-run-marks-the-network-sample-again", "b-reload-keeps-the-sample-label"] },
  "manual-cuts-not-labelled": { file: "src/studio/industries/roofing/CuttingListPanel.tsx",
    from: "<span>\u00b7 starts with 12 editable sample cuts</span>", to: "<span></span>",
    why: "the Manual cuts box no longer says it starts with 12 sample cuts",
    red: ["c-manual-cuts-start-with-12-sample-cuts-and-say-so"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}

const evidence = makeEvidence({ schema: "xray.u13.sample-journey/v1", baseUrl, mode: red ? "red:" + redArg : "green", repoRoot,
  sourcePaths: ["src/studio/onboardingDismiss.ts", "src/studio/GettingStarted.tsx", "src/studio/industries/hvac/HvacCoordinationPanel.tsx", "src/studio/industries/roofing/CuttingListPanel.tsx", "src/studio/architect/ArchitectWorkspace.tsx"] });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedRed = brk?.red ?? [];
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...a) => { if (!red) await shotReal(...a); };
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const UI_MEMORY = /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$|xray:industry-worksheet:v1$)/;   // the last worksheet looked at is navigation memory, like the last pane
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
const DIALOGS = 'dialog[open], [role="dialog"]';

let browser = null;
async function newContext(vp, { blockKey = null } = {}) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  if (blockKey) await context.addInitScript((key) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === key) throw new DOMException("blocked for the test", "QuotaExceededError"); return set.call(this, k, v); }; }, blockKey);
  return context;
}
async function openApp(context, errors, { ready = true } = {}) {
  const page = await context.newPage(); page.setDefaultTimeout(30000); watchErrors(page, errors);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  if (ready) await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2200);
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
    const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
    const tab = async (page, name) => { await page.getByLabel("Main workflow").getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(1000); };
    const snap = async (page) => { await page.waitForTimeout(1300); return snapshotStorage(page); };
    const bodyText = async (page) => squash(await page.evaluate(() => document.body.innerText));
    const closeDialogs = async (page) => { for (let i = 0; i < 6; i++) { const open = page.locator(DIALOGS); if (!(await open.count())) return; const closer = open.last().getByRole("button", { name: /^Close/ }).first(); if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape"); await page.waitForTimeout(500); } };
    const storedKey = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);

    // ============================================================ A. the Hide choice
    await attempt("a", async () => {
      const context = await newContext(vp);
      const page = await openApp(context, errors);
      const card = page.locator('section[aria-label="Getting started"]'), note = page.locator('section[aria-label="Getting started (hidden)"]');
      await card.waitFor();
      const a0 = await snap(page);
      check("a-first-visit-shows-the-card-and-stores-nothing", (await card.count()) === 1 && (await storedKey(page)) === null, {});
      await shot(page, vp.name, "01-card-first-visit.png", "the Getting started card on a first visit", 'section[aria-label="Getting started"]');
      await card.getByRole("button", { name: "Hide this card", exact: true }).click(); await note.waitFor();
      const a1 = await snap(page), d1 = diff(a0, a1);
      check("a-hide-writes-only-its-own-key", JSON.stringify(d1.added) === JSON.stringify(["ls:" + KEY]) && !d1.removed.length && !d1.changed.length && (await storedKey(page)) === "1", { diff: d1.names });
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2000);
      const a2 = await snap(page);
      check("a-hidden-survives-a-reload-and-nothing-else-is-written", (await note.count()) === 1 && (await card.count()) === 0 && diff(a1, a2).same, { diff: diff(a1, a2).names });
      // a second window of the same browser profile
      const page2 = await openApp(context, errors, { ready: false });
      try {
        await page2.waitForTimeout(4000);
        const words = await bodyText(page2);
        check("a-second-window-reads-the-same-per-browser-choice", await page2.evaluate((k) => localStorage.getItem(k), KEY) === "1", { words: words.slice(0, 160) });
      } finally { await page2.close().catch(() => {}); await page.waitForTimeout(800); }
      await note.getByRole("button", { name: "Show getting started again", exact: true }).click(); await card.waitFor();
      const a3 = await snap(page), d3 = diff(a2, a3);
      check("a-show-again-forgets-the-choice-and-writes-only-its-removal", JSON.stringify(d3.removed) === JSON.stringify(["ls:" + KEY]) && !d3.added.length && !d3.changed.length, { diff: d3.names });
      // a damaged value
      await page.evaluate((k) => localStorage.setItem(k, "true"), KEY);
      const a4 = await snap(page);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2000);
      const a5 = await snap(page);
      check("a-damaged-value-shows-the-card", (await card.count()) === 1 && (await note.count()) === 0, { stored: await storedKey(page) });
      check("a-damaged-value-is-left-as-found", (await storedKey(page)) === "true" && diff(a4, a5).same, { diff: diff(a4, a5).names });
      await page.evaluate((k) => localStorage.removeItem(k), KEY);
      await context.close();
      // a browser that cannot save the choice
      const blocked = await newContext(vp, { blockKey: KEY });
      const bp = await openApp(blocked, errors);
      const b0 = await snap(bp);
      await bp.locator('section[aria-label="Getting started"]').getByRole("button", { name: "Hide this card", exact: true }).click(); await bp.waitForTimeout(800);
      const words = await bodyText(bp), b1 = await snap(bp);
      check("a-blocked-write-says-this-visit-only-and-writes-nothing", /hidden for this visit only/.test(words) && diff(b0, b1).same && (await storedKey(bp)) === null, { diff: diff(b0, b1).names });
      await shot(bp, vp.name, "02-hide-not-saved.png", "a browser that cannot save the Hide choice says it holds for this visit only", 'section[aria-label="Getting started (hidden)"]');
      await blocked.close();
    });

    // ============================================================ B. the labelled sample network (HVAC)
    await attempt("b", async () => {
      const context = await newContext(vp);
      const page = await openApp(context, errors);
      await tab(page, "Estimate");
      const sum = page.locator('summary[aria-label="Industry worksheets"]').first();
      await sum.scrollIntoViewIfNeeded(); await sum.click(); await page.waitForTimeout(600);
      const b0 = await snap(page);
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("hvac"); await page.waitForTimeout(900);
      const b1 = await snap(page);
      check("b-opening-the-hvac-worksheet-writes-nothing", diff(b0, b1).same, { diff: diff(b0, b1).names });
      const startBtn = page.getByRole("button", { name: "Start with labelled sample network" });
      check("b-an-empty-project-offers-the-labelled-sample", (await startBtn.count()) === 1, {});
      await startBtn.click(); await page.waitForTimeout(1500);
      const b2 = await snap(page), d2 = diff(b1, b2);
      const evidenceSel = page.getByLabel("Network evidence"), reference = page.getByLabel("Network source reference");
      const resultLine = async () => { await page.getByRole("button", { name: "Review network and schedules" }).click(); await page.waitForTimeout(900); return page.locator("strong", { hasText: /Sample network|Declared network/ }).first().innerText().then(squash).catch(() => ""); };
      const first = { reference: await reference.inputValue(), evidence: await evidenceSel.inputValue(), selected: squash(await evidenceSel.locator("option:checked").innerText()), result: await resultLine() };
      check("b-start-with-sample-labels-it-in-every-place", /^SAMPLE/.test(first.reference) && first.evidence === "sample" && /Sample - not project data/.test(first.selected) && /^Sample network/.test(first.result), { first });
      check("b-start-with-sample-writes-only-this-projects-records", d2.names.length >= 1 && d2.names.every((n) => /<project>|industry|draft/i.test(n)), { diff: d2.names });
      observe("b-start-with-sample-records", d2.names);
      await reference.scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-hvac-sample-network.png", "the labelled sample network: the reference says SAMPLE and the evidence says Sample - not project data");
      // typing over it
      await reference.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("Job 42 duct run", { delay: 6 }); await page.keyboard.press("Tab"); await page.waitForTimeout(900);
      const typed = { reference: await reference.inputValue(), evidence: await evidenceSel.inputValue(), result: await resultLine() };
      check("b-typing-a-reference-keeps-the-sample-label", typed.reference === "Job 42 duct run" && typed.evidence === "sample" && /^Sample network/.test(typed.result), { typed });
      await evidenceSel.selectOption("declared"); await page.waitForTimeout(700);
      const declared = { evidence: await evidenceSel.inputValue(), result: await resultLine() };
      check("b-declaring-the-evidence-changes-the-label", declared.evidence === "declared" && /^Declared network/.test(declared.result), { declared });
      // adding a run puts the sample evidence back
      await page.locator("summary", { hasText: /^Duct and pipe runs/ }).first().click(); await page.waitForTimeout(400);
      await page.getByRole("button", { name: "Add sample run", exact: true }).click(); await page.waitForTimeout(900);
      check("b-adding-a-run-marks-the-network-sample-again", (await evidenceSel.inputValue()) === "sample", { evidence: await evidenceSel.inputValue() });
      const b3 = await snap(page);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await tab(page, "Estimate");
      const sum2 = page.locator('summary[aria-label="Industry worksheets"]').first(); await sum2.scrollIntoViewIfNeeded();
      if (!(await page.locator("details.industry-workbench").first().evaluate((d) => d.open))) await sum2.click(); await page.waitForTimeout(500);
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("hvac"); await page.waitForTimeout(1200);
      const b4 = await snap(page);
      const after = { reference: await page.getByLabel("Network source reference").inputValue().catch(() => null), evidence: await page.getByLabel("Network evidence").inputValue().catch(() => null), result: await resultLine() };
      check("b-reload-keeps-the-sample-label", after.reference === "Job 42 duct run" && after.evidence === "sample" && /^Sample network/.test(after.result) && diff(b3, b4).same, { after, diff: diff(b3, b4).names });
      // a new project beside it
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
      await closeDialogs(page);
      await tab(page, "Estimate");
      const sum3 = page.locator('summary[aria-label="Industry worksheets"]').first(); await sum3.scrollIntoViewIfNeeded();
      if (!(await page.locator("details.industry-workbench").first().evaluate((d) => d.open))) await sum3.click(); await page.waitForTimeout(500);
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("hvac"); await page.waitForTimeout(1200);
      const b5 = await snap(page), dNew = diff(b4, b5);
      const oldDraft = dNew.names.filter((n) => /industry|draft/i.test(n) && !n.startsWith("+"));
      check("b-a-new-project-has-no-sample-network-and-the-first-ones-draft-is-untouched", (await page.getByRole("button", { name: "Start with labelled sample network" }).count()) === 1 && oldDraft.length === 0, { diff: dNew.names });
      await context.close();
    });

    // ============================================================ C. roofing: sample cuts and manual cuts
    await attempt("c", async () => {
      const context = await newContext(vp);
      const page = await openApp(context, errors);
      await tab(page, "Estimate");
      const sum = page.locator('summary[aria-label="Industry worksheets"]').first(); await sum.scrollIntoViewIfNeeded(); await sum.click(); await page.waitForTimeout(600);
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("roofing"); await page.waitForTimeout(900);
      const c0 = await snap(page);
      const sample = page.getByRole("button", { name: "Sample cuts", exact: true }), manual = page.getByRole("button", { name: /^Manual/ }).first();
      await sample.click(); await page.waitForTimeout(700);
      const sampleText = await bodyText(page), c1 = await snap(page);
      check("c-sample-cuts-says-demonstration-data-and-writes-nothing", /Demonstration data/.test(sampleText) && diff(c0, c1).same, { diff: diff(c0, c1).names });
      await manual.click(); await page.waitForTimeout(700);
      const manualText = await bodyText(page), c2 = await snap(page);
      check("c-manual-cuts-start-with-12-sample-cuts-and-say-so", /starts with 12 editable sample cuts/.test(manualText), { words: (manualText.match(/Manual cuts[^.]{0,80}/) ?? [""])[0] });
      observe("c-manual-cuts-source-note", { note: squash(await page.locator(".takeoff-source-note").first().innerText().catch(() => "")), cutRows: await page.locator("fieldset", { hasText: "Manual cuts" }).locator("tr").count().catch(() => null) });
      check("c-switching-between-sample-and-manual-writes-nothing", diff(c0, c2).same, { diff: diff(c0, c2).names });
      await page.locator("fieldset", { hasText: "Manual cuts" }).first().scrollIntoViewIfNeeded().catch(() => {}); await shot(page, vp.name, "04-roofing-manual-cuts.png", "roofing: Manual cuts, which start with 12 sample cuts");
      await context.close();
    });

    // ============================================================ D. Load demonstration over a saved design that has a slab and a room tag but no wall and no line
    await attempt("d", async () => {
      const context = await newContext(vp);
      const page = await openApp(context, errors);
      const id = await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id);
      const seeded = await page.evaluate(async (jobId) => {
        const m = await import("/src/studio/architect/model.ts"), { architectKey } = await import("/src/studio/architect/persistence.ts");
        const p = m.emptyProject(jobId), l = p.levels[0].id; p.name = "My own slab design";
        p.slabs.push({ id: crypto.randomUUID(), revision: 1, levelId: l, name: "Garage slab", points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], thickness: 150, offset: 0, material: "Concrete" });
        p.roomTags.push({ id: crypto.randomUUID(), revision: 1, levelId: l, point: [3000, 2000], name: "GARAGE" });
        const v = m.validateProject(p); localStorage.setItem(architectKey(jobId), JSON.stringify(v));
        return { key: architectKey(jobId), slabs: v.slabs.length, roomTags: v.roomTags.length, walls: v.walls.length, lines: v.lines.length };
      }, id);
      check("d-the-seeded-design-has-a-slab-and-a-room-tag-and-no-wall-or-line", seeded.slabs === 1 && seeded.roomTags === 1 && seeded.walls === 0 && seeded.lines === 0, { seeded });
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2000);
      await tab(page, "Design");
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
      const before = await snap(page);
      const designName = () => page.locator('[data-testid="design-name"]').innerText().then(squash).catch(() => "");
      check("d-the-design-shows-as-the-persons-own", /My own slab design/.test(await designName()), { name: await designName() });
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1500);
      const asked = await page.locator(DIALOGS).count();
      const after = await snap(page), d = diff(before, after);
      const storedName = await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).name; } catch { return null; } }, seeded.key);
      if (asked) { check("d-load-demonstration-asks-before-replacing-a-design-that-has-a-slab", true, { dialog: squash((await page.locator(DIALOGS).allInnerTexts()).join(" ")).slice(0, 160) }); await page.keyboard.press("Escape"); }
      else gap("d-load-demonstration-replaces-a-slab-only-design-without-asking", "Load demonstration asks before replacing a saved design that holds a slab and a room tag (the 2026-11-07 journey proved the question for a design with a wall)", { askedBefore: false, nameBefore: "My own slab design", nameAfterInTheHeader: await designName(), storedNameAfter: storedName, recordsChanged: d.names });
      await shot(page, vp.name, "05-demonstration-over-slab-design.png", "Load demonstration pressed over a design with a slab and a room tag", '[data-testid="design-name"]');
      // is the replaced design recoverable? Undo, in this session
      if (!asked) {
        const undo = page.getByRole("button", { name: /^Undo/ }).first();
        const undoEnabled = (await undo.count()) && !(await undo.isDisabled());
        let storedAfterUndo = null;
        if (undoEnabled) { await undo.click(); await page.waitForTimeout(1200); storedAfterUndo = await page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)).name; } catch { return null; } }, seeded.key); }
        observe("d-undo-after-the-replacement", { undoEnabled: Boolean(undoEnabled), storedNameAfterUndo: storedAfterUndo });
        check("d-undo-brings-the-slab-design-back-in-this-session", storedAfterUndo === "My own slab design", { storedAfterUndo });
      }
      await context.close();
    });

    check("no-browser-errors", errors.length === 0, { errors: errors.slice(0, 3) });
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
console.log(`U-13 sample journey ${red ? "(red " + redArg + ") " : ""}${evidence.result}` + (evidence.failure ? " " + evidence.failure.slice(0, 500) : ""));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
