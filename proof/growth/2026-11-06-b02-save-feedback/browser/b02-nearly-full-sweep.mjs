// B-02 / B-13: the nearly-full sweep, asked for by the chief after wk-b12's measurements (2026-11-07).
//   Part 1 (sweep): localStorage is filled for real, then trimmed to an exact number of free characters K (300, 600, 1500, 3000, 6000). The project record is saved by typing an item.
//     For each K and each size, two fresh contexts:
//       R1 refuse -> free the space -> press "Retry saving project" in place.
//       R2 refuse -> RELOAD the page while the storage is still nearly full (does the app open for editing, is the previous record intact?) -> free the space -> type the item again.
//   Part 2 (legacy): the state a build WITHOUT the fix can already have left behind (an in-flight journal entry with no before-image). It is made with the journal source as it was before
//     the fix (b16dee271) at K=1300, then the fixed source is put back and the page reloaded; what the "Editing paused" screen offers, and exactly what its Retry does, is recorded.
//   Read-only reader: the stored record, the journal and the before-image are read from localStorage by this script. Nothing is "fixed" here: the script records what happened.
//
//   node b02-nearly-full-sweep.mjs <base url> [--unfixed-journal] [--tag=<label>] [--only=sweep|legacy] [--k=300,600]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { clean, fillLocal, freeLocal, newContext, openPage, squash } from "../../2026-11-05-b13-indexeddb-full/browser/lib.mjs";

const browserDir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(browserDir);
const repoRoot = join(packageDir, "..", "..", "..");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const argv = process.argv.slice(2);
const arg = (name) => (argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const unfixedJournal = argv.includes("--unfixed-journal");
const tag = arg("tag") || (unfixedJournal ? "sweep-unfixed" : "sweep-fixed");
const only = arg("only");
const Ks = (arg("k") || "300,600,1500,3000,6000").split(",").map(Number);
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const JOB_KEY = "xray:fencing-job:v2", JOURNAL_KEY = "xray.recovery-journal/v1", BEFORE_KEY = "xray.recovery-journal-before/v1";
const JOURNAL_FILE = "src/studio/persistence/recoveryJournal.ts";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic storage source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const MINE = ["proof/growth/2026-11-06-b02-save-feedback", "proof/growth/2026-11-06-b03-save-as-duplicate", "proof/growth/2026-11-06-b02-journal-ripple"];
const outsideChanges = () => git(["status", "--porcelain", "--", ".", ...MINE.map((m) => `:(exclude)${m}`)]) ?? "";
const evidence = { schema: "xray.b02.nearly-full-sweep/v1", tag, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b02-nearly-full-sweep.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges() }, journalSource: unfixedJournal ? "before the fix (b16dee271)" : "as committed", sweep: [], legacy: null, browserErrors: [], result: "RUNNING" };
const resultPath = join(browserDir, `${tag}.json`);
const shotRoot = `runs-${tag}`;
rmSync(join(packageDir, shotRoot), { recursive: true, force: true });

const readJob = (page) => page.evaluate((k) => { const raw = localStorage.getItem(k); if (raw === null) return null; try { const j = JSON.parse(raw); return { raw, revision: j.revision, items: (j.takeoffItems || []).map((i) => i.name) }; } catch { return { raw, bad: true, items: [] }; } }, JOB_KEY);
const readJournal = (page) => page.evaluate(([jk, bk]) => { const raw = localStorage.getItem(jk), before = localStorage.getItem(bk); let inFlight = null; if (raw !== null) { try { inFlight = JSON.parse(raw).entries.filter((e) => e.committedAt === null).length; } catch { inFlight = -1; } } return { raw, rawLength: raw === null ? 0 : raw.length, before, inFlight }; }, [JOURNAL_KEY, BEFORE_KEY]);
const readChip = (page) => page.evaluate(() => { const c = document.querySelector(".save-chip"); return c ? { state: c.getAttribute("data-save-state"), label: c.textContent.trim() } : null; }).catch(() => null);
const screenText = (page) => page.evaluate(() => document.body.innerText).then((t) => squash(t)).catch(() => "");
const bannerText = (page) => page.evaluate(() => Array.from(document.querySelectorAll("[data-project-save], [data-project-recovery]")).map((e) => e.innerText).join(" | ")).then(squash).catch(() => "");
const hydration = (page) => page.evaluate(() => document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null).catch(() => null);
const buttons = (page) => page.evaluate(() => Array.from(document.querySelectorAll("button")).filter((b) => b.offsetParent !== null).map((b) => b.innerText.trim()).filter(Boolean).slice(0, 40)).catch(() => []);
async function typeInto(page, locator, text) { await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(text); }
async function toTakeoff(page) {
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
  await page.waitForTimeout(700);
  await openSyntheticDrawing(page, "b02.svg", SVG);
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.waitForTimeout(1500);
}
async function addItem(page, text) {
  await typeInto(page, page.getByPlaceholder("e.g. Boundary fence"), text);
  await page.getByRole("button", { name: "Add item" }).click();
  await page.waitForTimeout(1200);
}
const shrinkFiller = (page, k) => page.evaluate((n) => { const key = "xray-proof-filler-0"; const v = localStorage.getItem(key); localStorage.setItem(key, v.slice(0, v.length - n)); }, k);
async function reloadPage(page) { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(3500); }
const served = async (file) => { const res = await fetch(new URL("/" + file, baseUrl)); return res.ok ? await res.text() : ""; };
async function waitServed(file, marker, want) { for (let i = 0; i < 40; i += 1) { if ((await served(file)).includes(marker) === want) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }
async function shot(page, caseId, name) {
  const relative = `${shotRoot}/${caseId}/${name}.png`, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  await page.waitForTimeout(250);
  await page.screenshot({ path, fullPage: false });
  return relative;
}

/** One context, one K. `scenario` is "retry" (R1) or "reload" (R2). */
async function oneCase(browser, vp, K, scenario) {
  const id = `${vp.name}/K${K}-${scenario}`, out = { id, size: vp.name, K, scenario };
  const ctx = await newContext(browser, vp);
  try {
    const page = await openPage(ctx, baseUrl);
    page.setDefaultTimeout(15000);
    await toTakeoff(page);
    await addItem(page, "Item A");
    await page.waitForTimeout(1200);
    const baseJob = await readJob(page), baseJournal = await readJournal(page);
    await fillLocal(page);
    await shrinkFiller(page, K);
    await addItem(page, "Item B");
    const job1 = await readJob(page), chip1 = await readChip(page), jr1 = await readJournal(page), banner1 = await bannerText(page);
    out.afterFirstAttempt = { chip: chip1?.label, stored: job1.items.join(","), recordUnchanged: job1.raw === baseJob.raw, journalAsBefore: jr1.raw === baseJournal.raw, journalInFlight: jr1.inFlight, journalChars: `${baseJournal.rawLength} -> ${jr1.rawLength}`, beforeImage: jr1.before === null ? "absent" : "present", banner: banner1.slice(0, 260) };
    out.fitted = job1.items.includes("Item B");
    if (out.fitted) { out.note = "the save fitted at this K"; await ctx.context.close(); return out; }
    if (scenario === "retry") {
      await freeLocal(page);
      const retry = page.getByRole("button", { name: "Retry saving project" });
      out.retryButton = await retry.count();
      if (out.retryButton) { await retry.click(); await page.waitForTimeout(1200); }
      const job2 = await readJob(page), chip2 = await readChip(page), jr2 = await readJournal(page), banner2 = await bannerText(page);
      out.afterRetry = { chip: chip2?.label, stored: job2.items.join(","), journalInFlight: jr2.inFlight, beforeImage: jr2.before === null ? "absent" : "present", banner: banner2.slice(0, 220) };
      out.retryStoresIt = job2.items.includes("Item B") && chip2?.state === "saved";
      await shot(page, id.replace("/", "-"), "after-retry");
    } else {
      // reload while the storage is still nearly full
      await reloadPage(page);
      const hyd = await hydration(page), chip3 = await readChip(page), job3 = await readJob(page), jr3 = await readJournal(page), text3 = await screenText(page), btn3 = await buttons(page);
      out.afterReload = { hydration: hyd, chip: chip3?.label ?? null, editingPaused: /Editing paused|Recovery journal/i.test(text3), recordIntact: job3.raw === baseJob.raw, stored: job3.items.join(","), journalInFlight: jr3.inFlight, beforeImage: jr3.before === null ? "absent" : "present", screen: text3.slice(0, 300), buttons: btn3.filter((b) => /retry|reload|download|open/i.test(b)) };
      out.opensForEditing = hyd === "ready" && !out.afterReload.editingPaused;
      await shot(page, id.replace("/", "-"), "after-reload");
      await freeLocal(page);
      if (out.opensForEditing) {
        await page.getByRole("button", { name: "Takeoff", exact: true }).first().click().catch(() => {});
        await page.waitForTimeout(1200);
        await addItem(page, "Item B");
        const job4 = await readJob(page), chip4 = await readChip(page);
        out.afterFreeAndTypeAgain = { chip: chip4?.label, stored: job4.items.join(",") };
        out.savesAfterFreeing = job4.items.includes("Item B") && chip4?.state === "saved";
      } else out.savesAfterFreeing = false;
    }
  } catch (error) { out.error = squash(error instanceof Error ? error.message : String(error)).slice(0, 300); }
  if (ctx.errors.length) out.browserErrors = ctx.errors.slice(0, 3).map(squash);
  await ctx.context.close().catch(() => {});
  return out;
}

/** The state an unfixed build leaves behind, then the fixed source's Retry. */
async function legacyCase(browser, vp) {
  const out = { size: vp.name, K: 1300 };
  const file = JOURNAL_FILE, abs = join(repoRoot, file);
  const fixedBytes = readFileSync(abs);
  const ctx = await newContext(browser, vp);
  try {
    const page = await openPage(ctx, baseUrl);
    page.setDefaultTimeout(15000);
    // 1. the journal source as it was before the fix leaves the stuck state
    writeFileSync(abs, execFileSync("git", ["show", `b16dee271:${file}`], { cwd: repoRoot, encoding: "buffer", maxBuffer: 1 << 24 }));
    if (!(await waitServed(file, "function undoStaging", false))) throw new Error("the dev server still serves the fixed journal");
    await reloadPage(page);
    await toTakeoff(page);
    await addItem(page, "Item A");
    await page.waitForTimeout(1200);
    const baseJob = await readJob(page), baseJournal = await readJournal(page);
    await fillLocal(page);
    await shrinkFiller(page, 1300);
    await addItem(page, "Item B");
    await freeLocal(page);
    const stuckJr = await readJournal(page), stuckJob = await readJob(page);
    out.unfixedLeftBehind = { journalInFlight: stuckJr.inFlight, journalChars: `${baseJournal.rawLength} -> ${stuckJr.rawLength}`, beforeImage: stuckJr.before === null ? "absent" : "present", recordUnchanged: stuckJob.raw === baseJob.raw };
    await shot(page, `legacy-${vp.name}`, "1-stuck-state-unfixed");
    // 2. the fixed source is put back; a reload loads it
    writeFileSync(abs, fixedBytes);
    if (!(await waitServed(file, "function undoStaging", true))) throw new Error("the dev server does not serve the fixed journal");
    await reloadPage(page);
    const hyd = await hydration(page), text = await screenText(page), btn = await buttons(page), jr = await readJournal(page), job = await readJob(page);
    out.fixedTreeAfterReload = { hydration: hyd, editingPaused: /Editing paused|Recovery journal/i.test(text), screen: text.slice(0, 420), buttons: btn.filter((b) => /retry|reload|download|open|take/i.test(b)), journalInFlight: jr.inFlight, beforeImage: jr.before === null ? "absent" : "present", recordIntact: job.raw === baseJob.raw };
    await shot(page, `legacy-${vp.name}`, "2-fixed-tree-after-reload");
    // 3. press the Retry the screen offers
    const retry = page.getByRole("button", { name: /^Retry/ }).first();
    out.retryOffered = await retry.count();
    if (out.retryOffered) {
      out.retryLabel = squash(await retry.innerText());
      await retry.click().catch(() => {});
      await page.waitForTimeout(3500);
      const hyd2 = await hydration(page), text2 = await screenText(page), jr2 = await readJournal(page), job2 = await readJob(page), chip2 = await readChip(page);
      out.afterRetry = { hydration: hyd2, editingPaused: /Editing paused|Recovery journal/i.test(text2), screen: text2.slice(0, 420), chip: chip2?.label ?? null, journalInFlight: jr2.inFlight, beforeImage: jr2.before === null ? "absent" : "present", recordIntact: job2.raw === baseJob.raw, journalUnchangedByRetry: jr2.raw === jr.raw };
      await shot(page, `legacy-${vp.name}`, "3-after-retry");
      // reload once more: does the screen change?
      await reloadPage(page);
      const hyd3 = await hydration(page), text3 = await screenText(page);
      out.afterSecondReload = { hydration: hyd3, editingPaused: /Editing paused|Recovery journal/i.test(text3), screen: text3.slice(0, 200) };
    }
  } catch (error) { out.error = squash(error instanceof Error ? error.message : String(error)).slice(0, 300); }
  finally { writeFileSync(abs, fixedBytes); }
  await ctx.context.close().catch(() => {});
  return out;
}

let browser = null, swapped = null;
try {
  if (evidence.source.changes !== "") throw new Error("refusing to start: the working tree has changes outside this proof folder:\n" + evidence.source.changes);
  const abs = join(repoRoot, JOURNAL_FILE), bytes = readFileSync(abs), shaBefore = sha(bytes);
  if (unfixedJournal && only !== "legacy") {
    swapped = { abs, bytes };
    writeFileSync(abs, execFileSync("git", ["show", `b16dee271:${JOURNAL_FILE}`], { cwd: repoRoot, encoding: "buffer", maxBuffer: 1 << 24 }));
    if (!(await waitServed(JOURNAL_FILE, "function undoStaging", false))) throw new Error("the dev server still serves the fixed journal");
  }
  browser = await chromium.launch({ headless: true });
  if (only !== "legacy") {
    const runSize = async (vp) => { const rows = []; for (const K of Ks) for (const scenario of ["retry", "reload"]) { const r = await oneCase(browser, vp, K, scenario); rows.push(r); console.log(`[${vp.name}] K=${K} ${scenario}: fitted=${r.fitted} ${r.scenario === "retry" ? "retryStoresIt=" + r.retryStoresIt : "opensForEditing=" + r.opensForEditing + " savesAfterFreeing=" + r.savesAfterFreeing}${r.error ? " ERROR " + r.error : ""}`); } return rows; };
    const results = await Promise.all(viewports.map(runSize));
    evidence.sweep = results.flat();
  }
  if (swapped) { writeFileSync(swapped.abs, swapped.bytes); if (!(await waitServed(JOURNAL_FILE, "function undoStaging", true))) throw new Error("the dev server does not serve the fixed journal again"); swapped = null; }
  if (only !== "sweep" && !unfixedJournal) {
    // the legacy case swaps the source itself, one size after the other (it changes the served source)
    evidence.legacy = [];
    for (const vp of viewports) { const r = await legacyCase(browser, vp); evidence.legacy.push(r); console.log(`[${vp.name}] legacy:`, JSON.stringify({ left: r.unfixedLeftBehind, afterReload: r.fixedTreeAfterReload && { hydration: r.fixedTreeAfterReload.hydration, paused: r.fixedTreeAfterReload.editingPaused }, retry: r.retryLabel, afterRetry: r.afterRetry && { hydration: r.afterRetry.hydration, paused: r.afterRetry.editingPaused, intact: r.afterRetry.recordIntact }, error: r.error }).slice(0, 700)); }
  }
  await browser.close(); browser = null;
  const afterSha = sha(readFileSync(abs));
  evidence.journalSourceRestored = afterSha === shaBefore;
  evidence.source.changesAfterRun = outsideChanges();
  evidence.result = evidence.journalSourceRestored && evidence.source.changesAfterRun === "" ? "RECORDED" : "SOURCE-NOT-RESTORED";
} catch (error) {
  evidence.result = "ERROR"; evidence.failure = clean(error instanceof Error ? error.stack ?? error.message : error);
  try { await browser?.close(); } catch { /* ignore */ }
  if (swapped) writeFileSync(swapped.abs, swapped.bytes);
  console.error(evidence.failure);
} finally {
  if (swapped) writeFileSync(swapped.abs, swapped.bytes);
  evidence.finishedAt = new Date().toISOString();
  mkdirSync(dirname(resultPath), { recursive: true });
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log(`${evidence.schema} ${evidence.result}`);
}
