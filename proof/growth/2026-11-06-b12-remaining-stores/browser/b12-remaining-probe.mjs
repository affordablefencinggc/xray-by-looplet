// B-12 remaining stores, PROBE (wk-b12, 2026-11-06). Report only: no pass or fail, it prints what a stale window's real click does to each store the earlier B-12 proofs
// did not walk. Same scenario as the 2026-11-04 and 2026-11-05 proofs: ONE browser profile, TWO pages (they share storage and the lease).
//   window A (holds the lease; its 'storage' events are muted, so the save path's own guard is all that stands in the way) saves a record by a real click;
//   a second page B (no lease; stand-in for another tab on an older build) stores a NEWER record with the app's own plain writer;
//   window A, still showing its old copy, makes ONE MORE real click of the same kind; the stored bytes are then compared with the newer record.
//
//   node b12-remaining-probe.mjs <baseUrl> [out-name] [--viewport=desktop|tablet] [--stores=federation,camera,bcf,capabilities]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openDesignWithButton } from "../../2026-11-06-r11-r12/browser/button-lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) ?? null;
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8128/", outName = positional[1] ?? "probe";
const only = flag("viewport"), want = (flag("stores") ?? "federation,camera,bcf,capabilities").split(",");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" }, { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" }].filter((v) => !only || v.short === only);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };
const pause = (page, ms) => page.waitForTimeout(ms);
const evidence = { schema: "xray.b12.remaining-probe/v1", baseUrl, startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) ?? "" }, harnessSha256: sha(readFileSync(import.meta.filename)), results: [], browserErrors: [] };

async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text));
  if ((await locator.inputValue()) !== String(text)) throw Error(`typed "${text}" but the field holds "${await locator.inputValue()}"`);
}
const bodyText = (page) => page.evaluate(() => document.body.innerText);
const storedByPrefix = (page, prefix) => page.evaluate((p) => { const k = Object.keys(localStorage).filter((x) => x.startsWith(p)); return { keys: k, raws: k.map((x) => localStorage.getItem(x)) }; }, prefix);

async function federation(A, B, jobId, vp) {
  const fed = A.getByTestId("model-federation-controls");
  await fed.scrollIntoViewIfNeeded();
  if (!(await fed.locator("details").evaluate((el) => el.open))) await fed.locator("summary").first().click();
  await A.getByTestId("federation-align").waitFor({ state: "visible" });
  await A.getByTestId("federation-model-b").selectOption("caroline");
  await A.waitForFunction(() => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && e.every((v) => /^[a-f0-9]{64}$/.test(v ?? "")); }, null, { timeout: 60_000 });
  const fsA = A.locator('fieldset[aria-label$="current model federation metadata"]'), fsB = A.locator('fieldset[aria-label$="loaded model federation metadata"]');
  await typeInto(A, fsA.getByLabel("Version", { exact: true }), "A-first"); await typeInto(A, fsB.getByLabel("Version", { exact: true }), "B-first");
  await A.getByTestId("federation-align").click(); await A.getByTestId("federation-summary").waitFor({ state: "visible", timeout: 20_000 });
  await A.getByTestId("federation-save").click(); await A.getByTestId("federation-saved").waitFor({ state: "visible" });
  const first = (await storedByPrefix(A, "xray:model-federation:v1:")).raws[0];
  const wrote = await B.evaluate(async (id) => {
    const mf = await import("/src/studio/modelFederation.ts"), rec = mf.readFederationRecord(localStorage, id);
    const newer = mf.createFederationRecord(id, [rec.members[0], { ...rec.members[1], version: "B-newer-writer", discipline: "Civil", origin: [7, 0, 0] }], new Date().toISOString());
    return mf.writeFederationRecord(localStorage, newer);
  }, jobId);
  const newerRaw = (await storedByPrefix(A, "xray:model-federation:v1:")).raws[0];
  await typeInto(A, fsA.getByLabel("Version", { exact: true }), "A-second");
  await A.getByTestId("federation-align").click(); await A.getByTestId("federation-summary").waitFor({ state: "visible", timeout: 20_000 });
  await A.getByTestId("federation-save").click(); await pause(A, 1200);
  const after = (await storedByPrefix(A, "xray:model-federation:v1:")).raws[0];
  const rec = JSON.parse(after);
  return { store: "model federation alignment", wroteNewer: wrote, newerDiffersFromFirst: newerRaw !== first, bytesKeptExactly: after === newerRaw, storedVersions: rec.members.map((m) => m.version), storedDiscipline: rec.members[1].discipline, storedOriginB: rec.members[1].origin,
    textMentionsOtherWindow: /another window/i.test(await bodyText(A)) };
}

async function camera(A, B, jobId) {
  await A.getByRole("button", { name: "Renders", exact: true }).click(); await pause(A, 1500);
  const record = A.getByRole("button", { name: "Record camera", exact: true });
  await record.waitFor({ state: "visible" });
  await A.getByLabel("Snapshot note").fill("Note from window A first"); await record.click(); await pause(A, 900);
  const first = await storedByPrefix(A, "xray:model-view-record:v2:");
  const wrote = await B.evaluate(async () => {
    const mv = await import("/src/studio/modelViewSnapshot.ts"), key = Object.keys(localStorage).find((k) => k.startsWith(mv.MODEL_VIEW_RECORD_KEY));
    const rec = JSON.parse(localStorage.getItem(key));
    return mv.writeStoredModelView(localStorage, { ...rec, annotation: "Note from the newer writer", capturedAt: new Date().toISOString() });
  });
  const newerRaw = (await storedByPrefix(A, "xray:model-view-record:v2:")).raws[0];
  await A.getByLabel("Snapshot note").fill("Note from window A second"); await record.click(); await pause(A, 900);
  const after = (await storedByPrefix(A, "xray:model-view-record:v2:")).raws[0];
  return { store: "recorded model view", wroteNewer: wrote, newerDiffersFromFirst: newerRaw !== first.raws[0], bytesKeptExactly: after === newerRaw, storedNote: JSON.parse(after).annotation, textMentionsOtherWindow: /another window/i.test(await bodyText(A)) };
}

async function bcf(A, B, jobId) {
  await A.getByRole("button", { name: "Design", exact: true }).first().click(); await pause(A, 1500);
  await A.getByRole("button", { name: "BCF issues", exact: true }).click(); await pause(A, 800);
  const create = async (title) => {
    const boxes = A.locator('input[aria-label^="Include "]');
    const n = await boxes.count(); assert.ok(n >= 1, "the design offers IFC parts");
    if (!(await boxes.first().isChecked())) await boxes.first().check();
    await typeInto(A, A.getByLabel("BCF topic title"), title);
    await A.getByRole("button", { name: "Create issue", exact: true }).click(); await pause(A, 800);
  };
  await create("BCF topic from window A first");
  const first = await storedByPrefix(A, "xray:architect:bcf:v1:");
  const wrote = await B.evaluate(async (id) => {
    const bx = await import("/src/studio/architect/bcfExchange.ts"), ap = await import("/src/studio/architect/persistence.ts");
    const project = ap.loadArchitect(id, localStorage).value, store = bx.loadBcfIssueStore(id, localStorage), refs = bx.ifcComponentsForProject(project).filter((c) => c.elementId).slice(0, 1);
    const issue = bx.createBcfIssue(project, { title: "BCF topic from the newer writer", description: "", createdBy: "Other Writer", componentRefs: refs });
    bx.saveBcfIssueStore(id, { ...store, issues: [issue, ...store.issues] }, localStorage);
    return bx.loadBcfIssueStore(id, localStorage).issues.map((i) => i.title);
  }, jobId);
  const newerRaw = (await storedByPrefix(A, "xray:architect:bcf:v1:")).raws[0];
  await create("BCF topic from window A second");
  const after = (await storedByPrefix(A, "xray:architect:bcf:v1:")).raws[0], titles = JSON.parse(after).issues.map((i) => i.title);
  return { store: "BCF issues", wroteNewer: wrote, newerDiffersFromFirst: newerRaw !== first.raws[0], newerIssueStillStored: titles.includes("BCF topic from the newer writer"), storedTitles: titles, textMentionsOtherWindow: /another window/i.test(await bodyText(A)) };
}

async function capabilities(A, B, jobId) {
  await A.getByRole("button", { name: "Settings", exact: true }).click(); await pause(A, 800);
  await A.getByRole("button", { name: "Administration", exact: true }).click().catch(() => {}); await pause(A, 500);
  await A.getByRole("button", { name: "Capabilities & live checklist" }).click(); await pause(A, 1200);
  const boxes = A.locator('input[type="checkbox"][aria-label^="I checked "]:not([disabled])');
  const n = await boxes.count(); assert.ok(n >= 3, "at least three checklist boxes can be ticked, found " + n);
  const names = [await boxes.nth(0).getAttribute("aria-label"), await boxes.nth(1).getAttribute("aria-label"), await boxes.nth(2).getAttribute("aria-label")];
  await A.getByLabel(names[0], { exact: true }).check(); await pause(A, 500);
  const first = await storedByPrefix(A, "xray.capabilities-checklist.v1:");
  const wrote = await B.evaluate(([id, other]) => {
    const key = "xray.capabilities-checklist.v1:" + id, cur = JSON.parse(localStorage.getItem(key) ?? "{}");
    localStorage.setItem(key, JSON.stringify({ ...cur, [other]: true })); return Object.keys(JSON.parse(localStorage.getItem(key)));
  }, [jobId, names[1].replace(/^I checked /, "")]);
  void wrote;
  const newerRaw = (await storedByPrefix(A, "xray.capabilities-checklist.v1:")).raws[0];
  await A.getByLabel(names[2], { exact: true }).check(); await pause(A, 600);
  const after = (await storedByPrefix(A, "xray.capabilities-checklist.v1:")).raws[0], keys = Object.keys(JSON.parse(after)).sort();
  return { store: "capabilities checklist", names, newerDiffersFromFirst: newerRaw !== first.raws[0], storedTrueKeys: keys, newerTickStillStored: keys.length === 3, textMentionsOtherWindow: /another window/i.test(await bodyText(A)) };
}

const journeys = { federation, camera, bcf, capabilities };
let browser;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    console.log("[" + vp.name + "]");
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const A = await context.newPage(); A.setDefaultTimeout(60_000);
    await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
    A.on("pageerror", (e) => evidence.browserErrors.push(vp.name + " A pageerror: " + clean(e.message)));
    A.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) evidence.browserErrors.push(vp.name + " A console: " + clean(m.text())); });
    try {
      await A.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 }); await A.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await pause(A, 2500);
      await openDesignWithButton(A);
      const jobId = await A.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
      const B = await context.newPage(); B.setDefaultTimeout(60_000);
      await B.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await B.getByText("Project is currently open in another window (Read-Only Mode)").waitFor({ timeout: 40_000 });
      for (const name of want) {
        try { const r = await journeys[name](A, B, jobId, vp); evidence.results.push({ viewport: vp.name, ...r }); console.log(JSON.stringify({ viewport: vp.name, ...r })); }
        catch (e) { const r = { viewport: vp.name, store: name, error: clean(e instanceof Error ? e.message : e).slice(0, 400) }; evidence.results.push(r); console.log(JSON.stringify(r)); }
      }
    } finally { await context.close(); }
  }
} finally {
  await browser?.close().catch(() => {});
  evidence.finishedAt = new Date().toISOString(); evidence.sourceAfter = { srcChanges: git(["status", "--porcelain", "--", "src"]) ?? "" };
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2) + "\n");
}
