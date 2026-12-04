// U-01 tick-prep (2026-11-11, OpenCode): the 2026-10-22 role-preset journey, unchanged, plus the widened
// no-copy, reopen-precedence and on-screen-words checks the census work plan asks for
// (census-2026-11-10/rows/U-01.md work plan lines 28 and 30). Nothing in src/ is edited.
//
// The unchanged 2026-10-22 file is kept beside this one as u01-role-presets-2026-10-22-unchanged.mjs
// (byte-identical copy, sha256 19d6d32b2b8b8e6805f65625b3d79557d9f3e22c4a46f1a9128304330924cb1b).
// Every assertion of that file is kept here, in the same order and with the same wording; the added
// checks are the widened ones. DIFF-vs-2026-10-22.md holds the diff.
//
// Usage: node browser/u01-role-presets.mjs <base url>     (writes browser/u01-role-presets.json)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, process.env.U01_RESULT_FILE ?? "u01-role-presets.json");
// A red run writes its captures under runs-<break>/ so it can never overwrite the green captures.
const RUN_TAG = process.env.U01_RUN_TAG ?? "";
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");

const evidence = {
  schema: "xray.u01.role-presets/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: {}, runs: [], screenshots: [], browserErrors: [], checks: [], result: "RUNNING",
};

// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/rolePreset.ts",
  "src/studio/rolePreset.test.ts",
  "src/studio/SettingsRail.tsx",
  "src/studio/Studio.tsx",
  "src/studio/lastPane.ts",
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

let browser = null;
const results = [];
let group = "";

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const folder = RUN_TAG ? "runs-" + RUN_TAG : "runs";
  const relative = folder + "/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const JOB_KEY = "xray:fencing-job:v2";
const PRESET_KEY = "xray.role-preset.v1";
const LAST_PANE_PREFIX = "xray:last-pane:v1:";
const current = (page) => page.locator('nav[aria-label="Workspace tools"] button[aria-current="page"]').first().innerText();
const main = (page) => page.locator('nav[aria-label="Main workflow"] button[aria-current="page"]').first().innerText();
const boot = async (page, url) => {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2800);
};

const check = async (name, fn) => {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ group, name, ok: true, detail: detail ?? "", ms: Date.now() - started });
    console.log(`PASS  [${group}] ${name}`);
  } catch (error) {
    const message = clean(error instanceof Error ? error.message : String(error));
    results.push({ group, name, ok: false, detail: message, ms: Date.now() - started });
    console.log(`FAIL  [${group}] ${name} :: ${message.split("\n")[0]}`);
  }
};

const choose = async (page, label) => {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Layout", exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole("group", { name: "Role preset" }).getByRole("button", { name: label, exact: true }).click();
  await page.waitForTimeout(400);
};

// Every browser store the app can write, read back as plain text so two moments can be compared.
const SNAPSHOT = (page) => page.evaluate(async () => {
  const stable = (value, depth = 0) => {
    if (value === null || value === undefined) return "null:" + String(value);
    if (typeof value === "string") return "string:" + value;
    if (typeof value === "number") return "number:" + String(value);
    if (typeof value === "boolean") return "boolean:" + String(value);
    if (typeof value === "bigint") return "bigint:" + value.toString();
    if (value instanceof Date) return "date:" + value.toISOString();
    if (value instanceof ArrayBuffer) return "bytes:" + Array.from(new Uint8Array(value)).join(",");
    if (ArrayBuffer.isView(value)) return "bytes:" + Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength)).join(",");
    if (typeof Blob !== "undefined" && value instanceof Blob) return "blob:" + value.type + ":" + value.size;
    if (depth > 8) return "depth";
    if (Array.isArray(value)) return "[" + value.map((v) => stable(v, depth + 1)).join("|") + "]";
    if (typeof value === "object") {
      const keys = Object.keys(value).sort();
      return "{" + keys.map((k) => k + "=" + stable(value[k], depth + 1)).join("|") + "}";
    }
    return typeof value;
  };
  const local = {};
  for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); local[key] = localStorage.getItem(key); }
  const session = {};
  for (let i = 0; i < sessionStorage.length; i++) { const key = sessionStorage.key(i); session[key] = sessionStorage.getItem(key); }
  const databases = typeof indexedDB.databases === "function" ? await indexedDB.databases() : [];
  const idb = {};
  for (const info of databases) {
    if (!info.name) continue;
    let db = null;
    try {
      db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(info.name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const stores = {};
      for (const storeName of Array.from(db.objectStoreNames)) {
        try {
          const records = await new Promise((resolve, reject) => {
            const request = db.transaction(storeName, "readonly").objectStore(storeName).getAll();
            request.onsuccess = () => resolve(request.result ?? []);
            request.onerror = () => reject(request.error);
          });
          stores[storeName] = records.map((record) => stable(record)).sort();
        } catch (error) { stores[storeName] = "unreadable:" + String(error); }
      }
      idb[info.name] = { version: db.version, stores };
    } catch (error) { idb[info.name] = { unreadable: String(error) }; }
    finally { try { db?.close(); } catch { /* the browser closes it anyway */ } }
  }
  return { local, session, idb };
});

const diff = (before, after) => {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const added = [], removed = [], changed = [];
  for (const key of keys) {
    if (!(key in before)) added.push(key);
    else if (!(key in after)) removed.push(key);
    else if (before[key] !== after[key]) changed.push(key);
  }
  return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
};

const idbText = (idb) => JSON.stringify(idb, Object.keys(idb).sort());
const lastPaneKeys = (local) => Object.keys(local).filter((key) => key.startsWith(LAST_PANE_PREFIX)).sort();

try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await boot(page, baseUrl);

    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const jobRaw = () => page.evaluate((k) => localStorage.getItem(k), JOB_KEY);
    // The stores as they are BEFORE any preset is chosen in this session: a copy made by a preset must show up against this.
    const sessionStart = await SNAPSHOT(page);

    group = "role presets";
    const rawBefore = await jobRaw();
    await check("with no preset chosen the app opens on Drawings", async () => {
      assert.equal(await main(page), "Drawings", "with no preset the app opens on Drawings");
      return "main workflow reads Drawings";
    });
    // 1. Choose Architect in Settings > Layout; the next open starts on Design.
    await choose(page, "Architect");
    await check("the control offers exactly three fixed roles", async () => {
      const names = await page.getByRole("group", { name: "Role preset" }).getByRole("button").allInnerTexts();
      assert.deepEqual(names.map((n) => n.trim()).sort(), ["Architect", "Estimator", "Everyone"]);
      return names.map((n) => n.trim()).join(", ");
    });
    await check("choosing Architect says what it does", async () => {
      assert.match(await page.locator("[role=status]").filter({ hasText: "Opens on Design" }).first().innerText(), /Opens on Design > Sketch & redesign/);
      return "the status line reads Opens on Design > Sketch & redesign";
    });
    await check("the screen says the choice is kept on this browser profile", async () => {
      assert.match(await page.locator("[role=status]").filter({ hasText: "browser profile" }).first().innerText(), /Kept on this device for this browser profile; there are no accounts yet\./);
      return "Kept on this device for this browser profile; there are no accounts yet.";
    });
    await shot(page, vp.name, "01-role-preset-architect.png", "Settings > Layout > Where the app opens: Architect chosen, with what it does said in words");
    await boot(page, baseUrl);
    await check("after a reload the architect preset opens on Design > Sketch & redesign", async () => {
      assert.equal(await main(page), "Design", "the architect preset opens on Design");
      assert.equal(await current(page), "Sketch & redesign");
      return "Design / Sketch & redesign";
    });
    await shot(page, vp.name, "02-opens-on-design.png", "after a reload the app opens on Design > Sketch & redesign");

    // 2. Estimator: the same project opens on Estimate.
    await choose(page, "Estimator");
    await boot(page, baseUrl);
    await check("after a reload the estimator preset opens on Estimate > Costs & pricing", async () => {
      assert.equal(await main(page), "Estimate", "the estimator preset opens on Estimate");
      assert.equal(await current(page), "Costs & pricing");
      return "Estimate / Costs & pricing";
    });
    await shot(page, vp.name, "03-opens-on-estimate.png", "after a reload the app opens on Estimate > Costs & pricing");

    // 3. One project record: the same job id and the same saved record, however the app was opened. Nothing is hidden: every main screen is still reachable.
    await check("the same project is open under every preset", async () => {
      assert.equal(await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id), jobId, "the same project is open under every preset");
      return "job id " + jobId;
    });
    await check("the saved project record is byte-identical after switching presets", async () => {
      assert.equal(await jobRaw(), rawBefore, "the saved project record is byte-identical after switching");
      return (await jobRaw() ?? "").length + " bytes, unchanged";
    });
    await check("every main screen is still reachable under the estimator preset", async () => {
      for (const tab of ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"]) {
        await page.getByRole("button", { name: tab, exact: true }).first().click();
        await page.waitForTimeout(500);
        assert.equal(await main(page), tab, tab + " is reachable under the estimator preset");
      }
      return "Drawings, Takeoff, Design, Visualise, Estimate, Checks";
    });
    await check("no second project record was created", async () => {
      const libraries = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^xray:fencing-job:v2/.test(k)).length);
      assert.equal(libraries, 1, "no second project record was created");
      return "one xray:fencing-job:v2 key";
    });

    // 4. An explicit link wins over a preset, and Everyone returns to Drawings.
    await boot(page, baseUrl + "?pane=model");
    await check("an explicit link wins over a preset", async () => {
      assert.equal(await main(page), "Visualise", "a link to the 3D viewer is not overridden by the preset");
      return "Visualise";
    });
    await boot(page, baseUrl);

    group = "no separate data copies";
    const beforeChoice = await SNAPSHOT(page);
    await page.waitForTimeout(2500);
    const control = await SNAPSHOT(page);
    await choose(page, "Architect");
    await page.waitForTimeout(900);
    const afterChoice = await SNAPSHOT(page);
    const drift = diff(beforeChoice.local, control.local);
    const effect = diff(control.local, afterChoice.local);
    const allowed = (key) => key === PRESET_KEY || key.startsWith(LAST_PANE_PREFIX);
    const otherAdded = effect.added.filter((key) => !allowed(key));
    const otherRemoved = effect.removed.filter((key) => !allowed(key));
    const otherChanged = effect.changed.filter((key) => !allowed(key));
    await check("choosing a preset changes nothing else in the browser storage", async () => {
      assert.deepEqual([...otherAdded, ...otherRemoved, ...otherChanged], [],
        "choosing a preset changed other storage keys: added " + JSON.stringify(otherAdded) + ", removed " + JSON.stringify(otherRemoved) + ", changed " + JSON.stringify(otherChanged));
      // A copy made at any point of the session must show, not only one made inside the comparison window.
      const projectKeysNow = Object.keys(afterChoice.local).filter((key) => /^xray:fencing-job/.test(key)).sort();
      const projectKeysAtStart = Object.keys(sessionStart.local).filter((key) => /^xray:fencing-job/.test(key)).sort();
      assert.deepEqual(projectKeysNow, projectKeysAtStart,
        "choosing a preset changed the project records: " + JSON.stringify(projectKeysAtStart) + " at the start of the session, " + JSON.stringify(projectKeysNow) + " after choosing a preset");
      return "only " + PRESET_KEY + " and the remembered-screen keys changed; the project records stayed " + JSON.stringify(projectKeysAtStart) + "; control drift over 2.5 s without a click: " + JSON.stringify(drift);
    });
    await check("the project record in storage is byte-identical across the preset change", async () => {
      assert.equal(beforeChoice.local[JOB_KEY], afterChoice.local[JOB_KEY], "the project record changed when a preset was chosen");
      return "byte-identical";
    });
    await check("the session storage is untouched by a preset change", async () => {
      assert.deepEqual(beforeChoice.session, afterChoice.session, "the session storage changed when a preset was chosen");
      return Object.keys(afterChoice.session).length + " session keys, unchanged";
    });
    await check("the indexeddb records are untouched by a preset change", async () => {
      assert.equal(idbText(beforeChoice.idb), idbText(afterChoice.idb), "the IndexedDB records changed when a preset was chosen");
      const names = Object.keys(afterChoice.idb).sort();
      return (names.length ? names.join(", ") : "no IndexedDB database in this browser profile") + "; records identical";
    });
    await check("the project id is unchanged by a preset change", async () => {
      assert.equal(await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id), jobId);
      return "job id " + jobId;
    });

    group = "reopen precedence";
    await boot(page, baseUrl);
    await check("the remembered screen wins over the preset after the first open", async () => {
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.waitForTimeout(900);
      const remembered = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:last-pane:v1:")));
      assert.ok(remembered.length, "the screen was not remembered, so the precedence cannot be shown");
      await boot(page, baseUrl);
      assert.equal(await main(page), "Estimate", "the remembered screen wins over the architect preset");
      return "the app remembered " + JSON.stringify(remembered) + " and reopened on Estimate";
    });
    await check("choosing a preset clears the remembered screen, so the preset decides the next open", async () => {
      await choose(page, "Everyone");
      const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:last-pane:v1:")));
      assert.deepEqual(left, [], "the remembered screen was not cleared when a preset was chosen");
      await boot(page, baseUrl);
      assert.equal(await main(page), "Drawings", "Everyone opens on Drawings again");
      return "every remembered screen was removed and the app reopened on Drawings";
    });
    await check("a project with no remembered screen opens on the preset screen", async () => {
      await choose(page, "Architect");
      const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:last-pane:v1:")));
      assert.deepEqual(left, [], "choosing a preset did not clear the remembered screen");
      await boot(page, baseUrl);
      assert.equal(await main(page), "Design", "a project with no remembered screen opens on the preset screen");
      assert.equal(await current(page), "Sketch & redesign");
      return "no remembered screen, so the architect preset decided the open";
    });

    group = "the words on screen";
    await check("with a storage that refuses the write the screen says the choice is for this visit only", async () => {
      const refused = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
      await refused.addInitScript(() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === "xray.role-preset.v1") { const error = new Error("QuotaExceededError"); error.name = "QuotaExceededError"; throw error; }
          return original.call(this, key, value);
        };
      });
      const refusedPage = await refused.newPage();
      const refusedErrors = [];
      refusedPage.on("pageerror", (e) => refusedErrors.push(e.message));
      await boot(refusedPage, baseUrl);
      await refusedPage.getByRole("button", { name: "Settings", exact: true }).click();
      await refusedPage.waitForTimeout(700);
      await refusedPage.getByRole("button", { name: "Layout", exact: true }).click();
      await refusedPage.waitForTimeout(400);
      await refusedPage.getByRole("group", { name: "Role preset" }).getByRole("button", { name: "Architect", exact: true }).click();
      await refusedPage.waitForTimeout(500);
      const text = await refusedPage.locator("[role=status]").filter({ hasText: "visit only" }).first().innerText();
      assert.match(text, /This choice is for this visit only/, "the visit-only sentence did not appear");
      const capturePath = join(packageDir, RUN_TAG ? "runs-" + RUN_TAG : "runs", vp.name, "04-visit-only-when-storage-refuses.png");
      await refusedPage.screenshot({ path: capturePath, fullPage: false });
      const bytes = readFileSync(capturePath);
      evidence.screenshots.push({ kind: "with a storage that refuses the write the screen says the choice is for this visit only", file: (RUN_TAG ? "runs-" + RUN_TAG : "runs") + "/" + vp.name + "/04-visit-only-when-storage-refuses.png", viewport: { width: vp.width, height: vp.height }, bytes: bytes.length, sha256: sha(bytes) });
      await refused.close();
      return "the screen reads: " + clean(text).slice(0, 160);
    });

    group = "console";
    await check("no browser console or page errors", async () => {
      assert.deepEqual(errors, [], "browser errors: " + JSON.stringify(errors));
      return "0 errors";
    });

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors, checks: results.filter((r) => r.group).length });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    await context.close();
  }
  evidence.checks = results;
  const failed = results.filter((r) => !r.ok);
  evidence.failedChecks = failed.map((r) => r.group + " :: " + r.name);
  evidence.result = failed.length === 0 ? "PASS" : "FAIL";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log(`U-01 ${evidence.result}: ${results.length - failed.length} of ${results.length} checks passed at both sizes`);
  if (failed.length) { console.error("failed: " + evidence.failedChecks.join("; ")); process.exitCode = 1; }
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.checks = results;
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
