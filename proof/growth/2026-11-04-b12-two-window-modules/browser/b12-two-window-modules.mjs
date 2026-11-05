// B-12 per-module two-window proof (wk-b12, 2026-11-04).
//
// Acceptance: "Stale writer cannot silently overwrite a newer revision." The earlier proof (2026-10-22) walked the project record with two windows. This one walks
// each module that keeps its own saved record, in ONE browser profile with TWO pages (they share storage), with real pointer and keyboard events:
//
//   LEASE  window A edits the module with real clicks; window B opens read-only (no edit controls, stored bytes unchanged); B takes the session over and edits the
//          same module with real clicks (its edit builds on A's); window A becomes read-only, has no controls left to click, and the stored bytes stay as B left them.
//   CAS    a writer WITHOUT the lease (stand-in for another tab on an older build) puts a newer revision straight into storage from page B; window A, which holds the
//          lease, makes a REAL click edit; the refusal text must appear and the stored bytes must still be exactly what window B wrote. In this variant the old window's
//          'storage' events are muted by a harness init script, so the compare-and-swap in the save path is the only thing standing between A and the newer bytes.
//   LIVE   the same, with 'storage' events delivered, for the modules that listen for them: what the old window shows at once and what its next real edit then does.
//
// Modes:   node b12-two-window-modules.mjs <baseUrl> [out-name] [--only=<module>] [--variants=lease,cas,live] [--viewport=desktop|tablet]
//          node b12-two-window-modules.mjs <baseUrl> red-<module> --expect-red=<module>   (one deliberate break of that module's compare-and-swap; CAS variant only)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { openDrawing } from "../../2026-10-27-storage-proof/browser/lib.mjs";
import { traceRun } from "../../2026-10-27-storage-proof/browser/recipes.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const folderRel = "proof/growth/2026-11-04-b12-two-window-modules";
const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) ?? null;
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8123/";
const outName = positional[1] ?? "green";
const expectRed = flag("expect-red");
const onlyModule = flag("only");
const viewportOnly = flag("viewport");
const variants = (flag("variants") ?? (expectRed ? "cas" : "lease,cas,live")).split(",");
const allViewports = [
  { name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" },
  { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" },
];
const viewports = allViewports.filter((v) => !viewportOnly || v.short === viewportOnly);
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Expected-red breaks: each removes ONE module's compare-and-swap line (a single-line replacement), nothing else.
const BREAKS = {
  "project-record": { file: "src/studio/persistence.ts",
    find: "if (current !== options.expectedRaw) return { ok: false, stale: true, error: STALE_PROJECT_WRITE_MESSAGE };",
    replace: "/* B12-RED: compare-and-swap removed */" },
  "price-books": { file: "src/studio/pricing/priceBooks.ts",
    find: 'if (storage.getItem(priceBookKey(parsed.jobId)) !== session.raw) throw Error("Price books changed in another window. Reload before saving; this import has not been applied.");',
    replace: "/* B12-RED: compare-and-swap removed */" },
  "design": { file: "src/studio/architect/persistence.ts",
    find: "    if (storage.getItem(key) !== session.raw)",
    replace: "    if (false && storage.getItem(key) !== session.raw)" },
  "drafts": { file: "src/studio/industries/draftStorage.ts",
    find: "if ((current?.revision ?? 0) !== expectedRevision) throw Error('This draft changed in another window.",
    replace: "if (false && (current?.revision ?? 0) !== expectedRevision) throw Error('This draft changed in another window." },
  "project-materials": { file: "src/studio/projectMaterialsPersistence.ts",
    find: "          if (!sameStored(request.result ?? null, session.raw)) {",
    replace: "          if (false && !sameStored(request.result ?? null, session.raw)) {" },
  "reference-price-sheet": { file: "src/studio/pricing/referencePriceSheet.ts",
    find: "  if (storage.getItem(key) !== session.raw)\n    throw new ReferenceRatesNotSavedError(",
    replace: "  if (false && storage.getItem(key) !== session.raw)\n    throw new ReferenceRatesNotSavedError(" },
};
// Stores that keep their data safe by re-reading the stored record at the moment of the write and merging into it (the two display and framing preference
// records, the export log) are broken the same way: the one line that re-reads is replaced, so the write is built from what this window holds.
Object.assign(BREAKS, {
  "fencing-recipes": { file: "src/studio/fencingRecipePersistence.ts",
    find: 'if (options.baseRevision !== undefined && stored.recipeSet.revision !== options.baseRevision) return { ok: false, reason: "stale" };',
    replace: "/* B12-RED: base revision comparison removed */" },
  "component-inventory": { file: "src/studio/construction/inventoryPersistence.ts",
    find: "    if (stored.success && stored.data.projectId === inventory.projectId && stored.data.revision > inventory.revision)",
    replace: "    if (false && stored.success && stored.data.projectId === inventory.projectId && stored.data.revision > inventory.revision)" },
  "export-log": { file: "src/studio/exportLog.ts",
    find: "    const { entries, clean } = loadRecord(raw, projectId);",
    replace: "    const { clean } = loadRecord(raw, projectId); const entries: never[] = []; /* B12-RED: the stored entries are not carried into the write */" },
  "workspace-settings": { file: "src/studio/projectWorkspaceSettings.ts",
    find: "const value: ProjectWorkspaceSettingsValue = { ...readProjectWorkspaceSettings(normalizedProjectId, storage), ...patch };",
    replace: "const value: ProjectWorkspaceSettingsValue = { ...projectWorkspaceSettingsDefaults(), ...patch }; /* B12-RED: the stored choices are not re-read */" },
  "connection-trial": { file: "src/studio/construction/connectionTrial.ts",
    find: '    if (storage.getItem(key) !== session.raw) return { ...session, blocked: true, error: "Saved review changed in another session. Saving is blocked. Retry restore to recover it." };',
    replace: "    /* B12-RED: stored bytes not compared with this window's copy */" },
  "framing-defaults": { file: "src/studio/framingDefaultsStore.ts",
    find: "return publish(projectId, { ...refresh(projectId), [key]: value } as FramingDefaults);",
    replace: "return publish(projectId, { ...read(projectId), [key]: value } as FramingDefaults); /* B12-RED: this window's copy is used, not the stored one */" },
});
// What the dev server must serve for the guard to count as in place. The tokens are compared with all whitespace removed and are present only in the restored
// code (a disabled guard has "false &&" in front of the condition, a removed one is gone), so the same token proves both "broken" and "restored".
const GUARD_TOKEN = {
  "project-record": "current!==options.expectedRaw",
  "price-books": "Pricebookschangedinanotherwindow.Reloadbeforesaving",
  "design": "if(storage.getItem(key)!==session.raw)",
  "drafts": "if((current?.revision??0)!==expectedRevision)",
  "project-materials": "if(!sameStored(request.result??null,session.raw))",
  "reference-price-sheet": "if(storage.getItem(key)!==session.raw)",
  "fencing-recipes": "options.baseRevision!==undefined&&stored.recipeSet.revision!==options.baseRevision",
  "component-inventory": "if(stored.success&&stored.data.projectId===inventory.projectId&&stored.data.revision>inventory.revision)",
  "export-log": "const{entries,clean}=loadRecord(raw,projectId)",
  "workspace-settings": "...readProjectWorkspaceSettings(normalizedProjectId,storage)",
  "framing-defaults": "...refresh(projectId),[key]:value",
  "connection-trial": "Savedreviewchangedinanothersession.Savingisblocked",
};
// The checks that must go red when that break is in, and no others.
const RED_CHECKS = ["cas-refusal-shown", "cas-newer-bytes-preserved", "cas-refused-edit-not-stored", "cas-repeat-attempt-preserved", "cas-reload-adopts-newer"];
const RED_CHECKS_MERGE = ["merge-newer-kept", "merge-repeat-keeps-newer", "merge-reload-shows-both"];

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic concurrency source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const CSV = "Code,Description,Unit,Rate\nQA-1,Synthetic item,ea,100.00\nQA-2,Second synthetic item,m,12.50\n";
const READ_ONLY = "Project is currently open in another window (Read-Only Mode)";
const JOB_KEY = "xray:fencing-job:v2";
const pause = (page, ms) => page.waitForTimeout(ms);
const boot = async (page) => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 }); };
const ready = async (page) => {
  try { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90_000 }); }
  catch (e) { const seen = await page.evaluate(() => ({ status: document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null, text: document.body.innerText.slice(0, 300) })).catch(() => ({})); throw new Error("the app did not become ready: " + JSON.stringify(seen)); }
};
const nav = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await pause(page, 1200); };
const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await pause(locator.page(), 250); };
const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await pause(locator.page(), 150); };
const jobIdOf = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).id, JOB_KEY);
// A key "idb:<database>/<store>/<key>" is an IndexedDB value (the project materials live there); anything else is a localStorage key.
const idbParts = (key) => { const [, rest] = key.split("idb:"); const [db, store, ...k] = rest.split("/"); return { db, store, k: k.join("/") }; };
const rawOf = (page, key) => key.startsWith("idb:")
  ? page.evaluate(async ({ db, store, k }) => { const d = await new Promise((res, rej) => { const r = indexedDB.open(db, 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      try { return await new Promise((res, rej) => { const r = d.transaction(store).objectStore(store).get(k); r.onsuccess = () => res(r.result ?? null); r.onerror = () => rej(r.error); }); } finally { d.close(); } }, idbParts(key))
  : page.evaluate((k) => localStorage.getItem(k), key);
const putRaw = (page, key, value) => key.startsWith("idb:")
  ? page.evaluate(async ({ db, store, k, v }) => { const d = await new Promise((res, rej) => { const r = indexedDB.open(db, 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      try { await new Promise((res, rej) => { const tx = d.transaction(store, "readwrite"); tx.objectStore(store).put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
        return await new Promise((res, rej) => { const r = d.transaction(store).objectStore(store).get(k); r.onsuccess = () => res(r.result ?? null); r.onerror = () => rej(r.error); }); } finally { d.close(); } }, { ...idbParts(key), v: value })
  : page.evaluate(([k, v]) => { localStorage.setItem(k, v); return localStorage.getItem(k); }, [key, value]);
const bodyText = (page) => page.evaluate(() => document.body.innerText);
// The words the person can read on the page: polls the page's rendered text (hidden nodes do not count) for a pattern.
const waitText = (page, regex, timeout) => page.waitForFunction(([source, flags]) => new RegExp(source, flags).test(document.body.innerText), [regex.source, regex.flags], { timeout, polling: 250 });
async function waitStored(page, key, predicate, label, ms = 20_000) {
  const end = Date.now() + ms;
  let raw = null;
  while (Date.now() < end) { raw = await rawOf(page, key); if (raw !== null && predicate(raw)) return raw; await pause(page, 250); }
  throw new Error("timed out waiting for stored state: " + label + " (stored: " + clean(String(raw).slice(0, 200)) + ")");
}

const SIGNOFF_NAMES = ["Checker one", "Checker two", "Checker three", "Checker four"];
const recipeAccepted = (raw) => JSON.parse(raw).recipeSet.recipes.flatMap((r) => r.assumptions).filter((a) => a.status === "accepted").length;
// Opens the card's "Rename price book" disclosure unless it is already open (a repeated attempt must not toggle it shut).
const openRename = async (card) => {
  const details = card.locator("details", { has: card.page().locator("summary", { hasText: "Rename price book" }) }).first();
  if (!(await details.evaluate((el) => el.open))) await details.locator("summary").click();
};
// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// One spec per module. edit(page, n) makes the n-th real-click edit (1 = window A's first, 2 = the second); after(raw, n) says that edit is in the stored bytes;
// newer(raw) builds the record a lease-less writer would have saved after S1; shows(page) reads the newer record's marker off the screen.
const specs = {
  "project-record": {
    title: "Project record (takeoff items)", refusal: /A newer revision of this project was saved by another window/,
    live: { text: /A newer revision of this project was saved by another window|Another window saved a newer revision/ },
    key: () => JOB_KEY,
    prelude: async (page) => { await openSyntheticDrawing(page, "b12-concurrency.svg", SVG); },
    open: async (page) => { await nav(page, "Takeoff"); await page.getByPlaceholder("e.g. Boundary fence").waitFor({ timeout: 30_000 }); },
    control: (page) => page.getByPlaceholder("e.g. Boundary fence"),
    edit: async (page, n) => {
      await nav(page, "Takeoff");
      await fill(page.getByPlaceholder("e.g. Boundary fence"), n === 1 ? "Item from window A" : n === 2 ? "Item from window B" : n === 3 ? "Item that must not overwrite" : "Item that must not overwrite 2");
      await press(page.getByRole("button", { name: "Add item" }));
      await pause(page, 1500);
    },
    after: (raw, n) => raw.includes("Item from window A") && (n < 2 || raw.includes("Item from window B")),
    notStored: (raw) => !raw.includes("Item that must not overwrite"),
    showMarker: /Newer revision from another writer/,
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; j.name = "Newer revision from another writer"; return JSON.stringify(j); },
    shows: async (page) => { await nav(page, "Takeoff"); await pause(page, 600); return (await page.evaluate(() => JSON.parse(localStorage.getItem("xray:fencing-job:v2")).name)) === "Newer revision from another writer"
      && /Newer revision from another writer/.test(await bodyText(page)); },
    recover: async (page) => { await page.getByRole("button", { name: "Reload latest revision" }).click(); await ready(page); await pause(page, 2500); },
  },
  "price-books": {
    title: "Price books", refusal: /Price books changed in another window\. Reload before saving; this import has not been applied\./,
    live: { text: /Supplier library changed in another window\. Saved rates were reloaded/ },
    key: (id) => "xray:price-books:v1:" + encodeURIComponent(id),
    open: async (page) => { await nav(page, "Estimate"); await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 }); },
    control: (page) => page.locator('section[aria-label="Project price books"]'),
    edit: async (page, n) => {
      await nav(page, "Estimate");
      const section = page.locator('section[aria-label="Project price books"]');
      await section.waitFor({ timeout: 60_000 });
      if (n === 1) {
        await press(section.getByRole("button", { name: "Import price sheet" }));
        await section.locator('input[aria-label="Supplier price file"]').setInputFiles({ name: "b12-rates.csv", mimeType: "text/csv", buffer: Buffer.from(CSV) });
        await pause(page, 600);
        await fill(section.getByLabel("Price book name", { exact: true }), "Rates from window A");
        await fill(section.getByLabel("Supplier", { exact: true }), "Synthetic supplier");
        await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
        await fill(section.getByLabel("Tax percent (optional)", { exact: true }), "10");
        await fill(section.getByLabel("Effective date", { exact: true }), "2026-11-04");
        await fill(section.getByLabel("Source reference", { exact: true }), "Synthetic B-12 fixture");
        await press(section.getByRole("button", { name: "Review import" }));
        await pause(page, 500);
        await press(section.getByRole("button", { name: "Save reviewed price book" }));
        await pause(page, 1200);
      } else {
        await press(section.getByRole("button", { name: /^Library/ }));
        const card = section.locator("article.price-book-card").first();
        await openRename(card);
        await fill(card.getByLabel("New price book name", { exact: true }), n === 2 ? "Renamed in window B" : n === 3 ? "Rename that must not overwrite" : "Rename that must not overwrite 2");
        await press(card.getByRole("button", { name: "Save name" }));
        await pause(page, 1200);
      }
    },
    after: (raw, n) => n === 1 ? raw.includes("Rates from window A") : raw.includes("Renamed in window B") && raw.includes("QA-2") && raw.includes("b12-rates.csv"),
    notStored: (raw) => !raw.includes("Rename that must not overwrite"),
    showMarker: /Newer rates from another writer/,
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; j.books[0].name = "Newer rates from another writer"; return JSON.stringify(j); },
    shows: async (page) => { await nav(page, "Estimate"); const s = page.locator('section[aria-label="Project price books"]'); await s.waitFor({ timeout: 60_000 });
      await press(s.getByRole("button", { name: /^Library/ })); return (await s.innerText()).includes("Newer rates from another writer"); },
    // LIVE: after the old window was told, its next real edit starts from the newer library.
    liveShows: async (page) => { const s = page.locator('section[aria-label="Project price books"]'); await press(s.getByRole("button", { name: /^Library/ })); return (await s.innerText()).includes("Newer rates from another writer"); },
    liveAfter: (raw, n, newerRaw) => { const j = JSON.parse(raw), b = JSON.parse(newerRaw); return j.revision === b.revision + 1 && raw.includes("Renamed in live window"); },
    liveEdit: async (page) => { const s = page.locator('section[aria-label="Project price books"]'); await press(s.getByRole("button", { name: /^Library/ }));
      const card = s.locator("article.price-book-card").first(); await openRename(card);
      await fill(card.getByLabel("New price book name", { exact: true }), "Renamed in live window"); await press(card.getByRole("button", { name: "Save name" })); await pause(page, 1200); },
  },
  "design": {
    title: "Design (architectural workspace)", refusal: /Design changed in another window\. Reload before editing\./,
    live: { text: /Design changed in another window\. Reload before editing\./ },
    key: (id) => "xray:architect:v1:" + encodeURIComponent(id),
    open: async (page) => { await nav(page, "Design"); await page.getByRole("button", { name: "Level", exact: true }).first().waitFor({ timeout: 60_000 }); await pause(page, 1500); },
    control: (page) => page.getByRole("button", { name: "Level", exact: true }),
    edit: async (page) => { await nav(page, "Design"); await pause(page, 1500); await press(page.getByRole("button", { name: "Level", exact: true }).first()); await pause(page, 1200); },
    after: (raw, n) => JSON.parse(raw).levels.length === 1 + n,
    notStored: (raw) => JSON.parse(raw).levels.length === 2 && JSON.parse(raw).name === "Newer design from another window",
    showMarker: /Newer design from another window/,
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; j.name = "Newer design from another window"; return JSON.stringify(j); },
    shows: async (page) => { await nav(page, "Design"); await pause(page, 2000); return /Newer design from another window/.test(await bodyText(page)); },
    recover: null,
  },
  "drafts": {
    title: "Industry drafts (construction worksheet)", refusal: /This draft changed in another window\. Your inputs remain visible; download them before reloading\./,
    key: (id) => "xray.industry-drafts.v1:" + id,
    open: async (page) => {
      await nav(page, "Estimate");
      const workbench = page.locator(".industry-workbench"); await workbench.waitFor({ timeout: 30_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("construction"); await page.keyboard.press("Escape");
      await workbench.locator("form[data-construction-worksheet]").waitFor({ timeout: 30_000 }); await pause(page, 500);
    },
    control: (page) => page.locator(".industry-workbench"),
    edit: async (page, n) => {
      await specs.drafts.open(page);
      await fill(page.locator(".industry-workbench form[data-construction-worksheet]").getByLabel("Punch list as-of date", { exact: true }), n === 1 ? "2026-10-21" : n === 2 ? "2026-10-22" : n === 3 ? "2026-10-23" : "2026-10-24");
      await pause(page, 1500);
    },
    after: (raw, n) => JSON.parse(raw).drafts.construction.form.punchAsOf === (n === 1 ? "2026-10-21" : "2026-10-22") && JSON.parse(raw).drafts.construction.revision >= n,
    notStored: (raw) => JSON.parse(raw).drafts.construction.form.punchAsOf !== "2026-10-23" && JSON.parse(raw).drafts.construction.form.punchAsOf !== "2026-10-24",
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; j.drafts.construction.revision += 5; j.drafts.construction.form.punchAsOf = "2026-12-31"; return JSON.stringify(j); },
    shows: async (page) => { await specs.drafts.open(page); return (await page.locator(".industry-workbench form[data-construction-worksheet]").getByLabel("Punch list as-of date", { exact: true }).inputValue()) === "2026-12-31"; },
    recover: null,
  },
  "project-materials": {
    title: "Project materials (IndexedDB)", refusal: /The material inventory changed in another window, so this change was not saved and the newer copy was kept\./,
    key: (id) => "idb:xray-project-materials-v1/inventories/" + id,
    prelude: async (page) => { await openSyntheticDrawing(page, "b12-concurrency.svg", SVG); },
    open: async (page) => {
      await nav(page, "Takeoff");
      if (!(await page.getByRole("button", { name: "Project material takeoff", exact: true }).count())) await nav(page, "Quantities & components");
      await press(page.getByRole("button", { name: "Project material takeoff", exact: true }));
      await press(page.getByRole("button", { name: "Source documents", exact: true }));
      await page.getByLabel("Scope reason", { exact: true }).waitFor({ timeout: 30_000 });
    },
    control: (page) => page.getByRole("button", { name: /Register active drawing|Active drawing already registered/ }),
    edit: async (page, n) => {
      await specs["project-materials"].open(page);
      if (n === 1) {
        await press(page.getByRole("button", { name: "Register active drawing", exact: true }));
        await page.getByText("Project material inventory saved.").first().waitFor({ timeout: 20_000 });
      } else {
        await fill(page.getByLabel("Scope reason", { exact: true }), n === 2 ? "Scope set in window B" : n === 3 ? "Scope change that must not overwrite" : "Scope change that must not overwrite 2");
        await press(page.getByRole("checkbox", { name: /^Exclude .* from scope/ }).first());
        await pause(page, 1200);
      }
    },
    after: (raw, n) => { const j = JSON.parse(raw); return n === 1 ? j.sources.length === 1 : j.sources.length === 1 && j.scope.some((d) => d.excluded && d.reason === "Scope set in window B"); },
    notStored: (raw) => !raw.includes("Scope change that must not overwrite"),
    showMarker: /Newer scope from another writer/,
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; j.scope[0] = { ...j.scope[0], excluded: true, reason: "Newer scope from another writer" }; return JSON.stringify(j); },
    shows: async (page) => { await specs["project-materials"].open(page); return /Newer scope from another writer/.test(await bodyText(page)); },
    recover: null,
  },
  "reference-price-sheet": {
    title: "Project reference price sheet", refusal: /Project reference rates changed in another window\. Reload before saving; your previous saved rates are unchanged\./,
    key: (id) => "xray:reference-price-sheet:v2:" + encodeURIComponent(id),
    open: async (page) => {
      if (!(await page.getByRole("button", { name: "Price sheets", exact: true }).count())) { await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await pause(page, 1200); }
      await press(page.getByRole("button", { name: "Price sheets", exact: true })); await pause(page, 600);
      await page.locator("label:has-text('Currency') select").first().waitFor({ timeout: 30_000 });
    },
    control: (page) => page.getByRole("button", { name: "Save price sheet", exact: true }),
    edit: async (page, n) => {
      await specs["reference-price-sheet"].open(page);
      await page.locator("label:has-text('Currency') select").first().selectOption(n === 1 ? "USD" : n === 2 ? "GBP" : n === 3 ? "EUR" : "AUD"); await pause(page, 200);
      await press(page.getByRole("button", { name: "Save price sheet", exact: true })); await pause(page, 900);
    },
    after: (raw, n) => JSON.parse(raw).currency === (n === 1 ? "USD" : "GBP"),
    notStored: (raw) => JSON.parse(raw).currency !== "EUR" && JSON.parse(raw).currency !== "AUD",
    newer: (raw) => { const j = JSON.parse(raw); j.currency = "NZD"; return JSON.stringify(j); },
    shows: async (page) => { await specs["reference-price-sheet"].open(page); return (await page.locator("label:has-text('Currency') select").first().inputValue()) === "NZD"; },
    recover: null,
  },
  // ------------------------------------------------------------------------------------------------------------------------------------------------------------
  // Stores walked in the second pass.
  "fencing-recipes": {
    title: "Fencing recipe decisions (Estimate, Accept assumption)", refusal: /The recipe decision changed in another window, so this change was not saved and the newer copy was kept\. Reload the saved copy to continue\./,
    key: (id) => "xray:fencing-recipe-state:v1:" + encodeURIComponent(id),
    // A synthetic drawing, one traced fence run, fully specified and approved, so that the Estimate screen lists the recipe's assumptions to accept.
    prelude: async (page) => {
      await openDrawing(page, "b12-recipes.svg");
      await traceRun(page);
      const fld = (label, tag) => page.locator("label", { hasText: label }).locator(tag).first();
      await fld("Takeoff type", "select").selectOption("fencing"); await pause(page, 500);
      await fld("Assembly / system", "select").selectOption("colorbond"); await pause(page, 300);
      await fld("Profile / product", "input").fill("Good Neighbour"); await pause(page, 300);
      await fld("Height (m)", "input").fill("1.8"); await pause(page, 250);
      await fld("Bay width (m)", "input").fill("2.4"); await pause(page, 250);
      for (const [label, value] of [["Ground", "soil"], ["Slope", "level"], ["Access", "clear"], ["Sleepers", "none"]]) { await page.getByLabel(label, { exact: true }).selectOption(value); await pause(page, 250); }
      await nav(page, "Checks");
      await page.getByPlaceholder("Required for approve or reject").fill("Synthetic Reviewer");
      await page.locator(".review-entity-list article").first().getByRole("button", { name: "Approve", exact: true }).click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs[0]?.review.status === "approved", null, { timeout: 30_000 });
    },
    open: async (page) => {
      await nav(page, "Estimate");
      await page.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 30_000 });
      await page.locator("section.bom-panel").first().waitFor({ timeout: 30_000 });
      await page.getByPlaceholder("Name required to accept or reopen assumptions").fill("Synthetic Reviewer");
    },
    control: (page) => page.locator("section.bom-panel").first().getByRole("button", { name: "Accept assumption", exact: true }),
    edit: async (page) => {
      await specs["fencing-recipes"].open(page);
      await press(page.locator("section.bom-panel").first().getByRole("button", { name: "Accept assumption", exact: true }).first());
      await pause(page, 1200);
    },
    after: (raw, n) => recipeAccepted(raw) === n,
    notStored: (raw) => recipeAccepted(raw) === 0,
    // The newer decisions are written by the app's own recipe code run in the second page: another reviewer reopens the decision window A accepted.
    writeNewer: async (page, key, s1, id) => {
      const result = await page.evaluate(async (jobId) => {
        const m = await import("/src/studio/fencingRecipes.ts"), p = await import("/src/studio/fencingRecipePersistence.ts");
        const loaded = await p.loadFencingRecipeSet(jobId);
        if (!loaded.ok) return "load failed: " + loaded.reason;
        const set = loaded.recipeSet, recipe = set.recipes.find((r) => r.assumptions.some((a) => a.status === "accepted"));
        const assumption = recipe.assumptions.find((a) => a.status === "accepted");
        const t = await m.reopenRecipeAssumption(set, { recipeId: recipe.id, assumptionId: assumption.id, expectedSetRevision: set.revision, expectedRecipeRevision: recipe.revision, actor: "Another Reviewer", at: new Date().toISOString() });
        const saved = await p.saveFencingRecipeSet(jobId, t.recipeSet, undefined, { baseRevision: set.revision });
        return saved.ok ? "ok" : "save failed: " + saved.reason;
      }, id);
      assert.equal(result, "ok", "the newer recipe decisions are stored (" + result + ")");
    },
    shows: async (page) => { await specs["fencing-recipes"].open(page); return (await specs["fencing-recipes"].control(page).count()) === 4; },
    recover: async (page) => { await press(page.getByRole("button", { name: "Reload saved recipe decisions", exact: true })); await pause(page, 1200); },
  },
  "export-log": {
    title: "Export log and sign-off (Checks, Evidence & exports)", kind: "merge",
    key: (id) => "xray:export-log:v1:" + encodeURIComponent(id),
    open: async (page) => {
      await nav(page, "Checks");
      await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
      await page.getByRole("button", { name: "Save sign-off", exact: true }).waitFor({ timeout: 30_000 });
    },
    control: (page) => page.getByRole("button", { name: "Save sign-off", exact: true }),
    edit: async (page, n) => {
      await specs["export-log"].open(page);
      await fill(page.getByLabel(/^Checked by/), SIGNOFF_NAMES[n - 1]);
      await fill(page.getByLabel(/^Declared limitations/), "Synthetic limitation " + n);
      await press(page.getByRole("button", { name: "Save sign-off", exact: true }));
      await pause(page, 900);
    },
    after: (raw, n) => JSON.parse(raw).signOff?.checker === SIGNOFF_NAMES[n - 1],
    ownEdit: (raw) => JSON.parse(raw).signOff?.checker === SIGNOFF_NAMES[2],
    // The newer writer appends an export entry with the app's own writer (the log is append-only and every write re-reads it).
    writeNewer: async (page, key, s1, id) => {
      const ok = await page.evaluate(async (jobId) => {
        const { recordExport } = await import("/src/studio/exportLog.ts");
        return recordExport(localStorage, jobId, { kind: "evidence-manifest", filename: "newer-writer.json", revision: 1, data: "export made by the newer writer" });
      }, id);
      assert.equal(ok, true, "the newer writer's export entry is stored");
    },
    mergeKept: (raw) => { try { return JSON.parse(raw).entries.some((e) => e.filename === "newer-writer.json"); } catch { return false; } },
    showsBoth: async (page) => { await specs["export-log"].open(page); const t = await bodyText(page); return /newer-writer\.json/.test(t) && (await page.getByLabel(/^Checked by/).count()) === 1; },
    showMarker: /newer-writer\.json/,
  },
  "workspace-settings": {
    title: "Project display and measurement choices (the plan preview's Snap, Vectors and Manual buttons)", kind: "merge",
    key: (id) => "xray:project-workspace-settings:v1:" + encodeURIComponent(id),
    // The buttons are in the plan preview toolbar, which shows on the Takeoff screen at both sizes once a drawing is open (the Estimate screen has them only at desktop width).
    prelude: async (page) => { await openSyntheticDrawing(page, "b12-prefs.svg", SVG); },
    open: async (page) => { await nav(page, "Takeoff"); await page.getByRole("button", { name: "Vectors", exact: true }).first().waitFor({ timeout: 30_000 }); },
    control: (page) => page.getByRole("button", { name: "Vectors", exact: true }),
    // 1: Vectors off (window A), 2: Manual off (window B after the takeover), 3 and 4: the snapping toggle in the old window.
    edit: async (page, n) => {
      await specs["workspace-settings"].open(page);
      await press(n === 1 ? page.getByRole("button", { name: "Vectors", exact: true }).first() : n === 2 ? page.getByRole("button", { name: "Manual", exact: true }).first() : page.getByRole("button", { name: /^Snap (ON|OFF)$/ }).first());
      await pause(page, 700);
    },
    after: (raw, n) => { const r = JSON.parse(raw); return n === 1 ? r.showSrc === false : r.showSrc === false && r.showMan === false; },
    ownEdit: (raw) => JSON.parse(raw).snappingEnabled === false,
    // The newer writer changes a field the old window never touches: the skin.
    newer: (raw) => { const r = JSON.parse(raw); r.skin = "navy"; return JSON.stringify(r); },
    mergeKept: (raw) => { try { const r = JSON.parse(raw); return r.skin === "navy" && r.showSrc === false; } catch { return false; } },
    showsBoth: async (page) => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.skin === "navy" && s.showSrc === false; }),
    live: { probe: (page) => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().skin === "navy") },
  },
  "framing-defaults": {
    title: "Framing defaults (Settings, Framing)", kind: "merge",
    key: (id) => "xray:framing-defaults:v3:" + encodeURIComponent(id),
    open: async (page) => {
      if (!(await page.getByRole("button", { name: "Framing", exact: true }).count())) { await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await pause(page, 1200); }
      await press(page.getByRole("button", { name: "Framing", exact: true }));
      await page.locator("#framing-default-noggingRowsAuto").waitFor({ timeout: 30_000 });
    },
    control: (page) => page.locator("#framing-default-noggingRowsAuto"),
    // 1: the "choose noggin rows from the wall height" box ticked off (window A), 2: stud size 70x35 (window B after the takeover), 3 and 4: stud size again in the old window.
    edit: async (page, n) => {
      await specs["framing-defaults"].open(page);
      if (n === 1) await press(page.locator("#framing-default-noggingRowsAuto"));
      else { await page.locator("#framing-default-studSize").scrollIntoViewIfNeeded(); await page.locator("#framing-default-studSize").selectOption(n === 4 ? "90x45" : "70x35"); await pause(page, 600); }
    },
    after: (raw, n) => { const v = JSON.parse(raw).values; return n === 1 ? v.noggingRowsAuto === false : v.noggingRowsAuto === false && v.studSize === "70x35"; },
    ownEdit: (raw) => JSON.parse(raw).values.studSize === "70x35",
    // The newer writer sets a door-jack count the old window never touches (the researched default is 1).
    newer: (raw) => { const r = JSON.parse(raw); r.values.doorJacks = 3; return JSON.stringify(r); },
    mergeKept: (raw) => { try { const v = JSON.parse(raw).values; return v.doorJacks === 3 && v.noggingRowsAuto === false; } catch { return false; } },
    showsBoth: async (page) => { await specs["framing-defaults"].open(page); return (await page.locator("#framing-default-studSize").inputValue()) === "90x45" && (await page.locator("#framing-default-doorJacks").inputValue()) === "3" && !(await page.locator("#framing-default-noggingRowsAuto").isChecked()); },
    live: { probe: (page) => page.evaluate(async () => (await import("/src/studio/framingDefaultsStore.ts")).getFramingDefaults().doorJacks === 3) },
  },
  "connection-trial": {
    title: "Structural connection trial (Takeoff, Quantities & components)", refusal: /Saved review changed in another session\. Saving is blocked\. Retry restore to recover it\./,
    key: (id) => "xray:connection-trial:" + encodeURIComponent(id) + ":28fe1e51d38cbb1347e5875870b60bcd4ed9a9a0b9dc66e1bf5a611ce3f693f6",
    // The app's own "Open bolt-count trial in a separate project" button creates the trial project and imports the bundled reference drawing.
    prelude: async (page) => {
      await nav(page, "Takeoff");
      await nav(page, "Quantities & components");
      await press(page.getByRole("button", { name: "Components & source trials", exact: true }));
      await press(page.getByRole("button", { name: /Open bolt-count trial in a separate project/ }));
      await page.getByText("Follow every bolt to the drawing").waitFor({ timeout: 120_000 }); await pause(page, 2500);
    },
    open: async (page) => {
      await nav(page, "Takeoff");
      if (!(await page.getByLabel("Review note", { exact: true }).count())) await nav(page, "Quantities & components");
      await page.getByLabel("Review note", { exact: true }).waitFor({ timeout: 30_000 });
      await page.waitForFunction(() => { const t = document.querySelector('textarea[aria-label="Review note"]'); return t && !t.disabled; }, null, { timeout: 30_000 });
    },
    control: (page) => page.getByLabel("Review note", { exact: true }),
    edit: async (page, n) => {
      await specs["connection-trial"].open(page);
      await fill(page.getByLabel("Review note", { exact: true }), "Synthetic review note " + n);
      await press(page.getByRole("button", { name: "Save connection review", exact: true }));
      await pause(page, 900);
    },
    after: (raw, n) => { const r = JSON.parse(raw).reviews[0]; return r.note === "Synthetic review note " + n && r.revision === 1 + n; },
    notStored: (raw) => JSON.parse(raw).reviews[0].note === "Newer note from another writer",
    newer: (raw) => { const j = JSON.parse(raw); j.reviews[0] = { ...j.reviews[0], note: "Newer note from another writer", revision: j.reviews[0].revision + 5 }; return JSON.stringify(j); },
    shows: async (page) => { await specs["connection-trial"].open(page); return (await page.getByLabel("Review note", { exact: true }).inputValue()) === "Newer note from another writer"; },
    recover: async (page) => { await press(page.getByRole("button", { name: "Retry restore", exact: true })); await pause(page, 1200); },
  },
  "component-inventory": {
    // There is NO control on any screen that edits or saves the component inventory. Its autosave (a store subscription) writes whenever the inventory held in the
    // store changes, and nothing on the screens changes it. So the edit in this journey is the store's own action called in the page: it is NOT a click, and the
    // README says so. What is real: the app's autosave, the stored bytes, and the words of the notice on the Components screen.
    title: "Component inventory (store action; no screen control saves it)", storeDriven: true,
    refusal: /The component inventory changed in another window, so this change was not saved and the newer copy was kept\. Reload the saved copy to continue\./,
    key: (id) => "xray:component-inventory:v1:" + encodeURIComponent(id),
    open: async (page) => {
      await nav(page, "Takeoff");
      if (!(await page.getByRole("button", { name: "Components & source trials", exact: true }).count())) await nav(page, "Quantities & components");
      await press(page.getByRole("button", { name: "Components & source trials", exact: true }));
      await page.getByText("Component inventory", { exact: true }).first().waitFor({ timeout: 30_000 });
    },
    control: (page) => page.getByRole("button", { name: "Components & source trials", exact: true }),
    edit: async (page) => {
      await specs["component-inventory"].open(page);
      await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); s.setComponentInventory({ ...s.componentInventory, revision: s.componentInventory.revision + 1 }); });
      await pause(page, 1200);
    },
    after: (raw, n) => JSON.parse(raw).revision === n + 1,
    notStored: (raw) => JSON.parse(raw).revision === 7,
    newer: (raw) => { const j = JSON.parse(raw); j.revision += 5; return JSON.stringify(j); },
    shows: async (page) => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().componentInventory.revision === 7),
    recover: null,
  },
};
const order = ["project-record", "price-books", "design", "drafts", "project-materials", "reference-price-sheet", "fencing-recipes", "export-log", "workspace-settings", "framing-defaults", "component-inventory", "connection-trial"];
const selected = order.filter((m) => (expectRed ? m === expectRed : !onlyModule || m === onlyModule));

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
const evidence = {
  schema: "xray.b12.two-window-modules/v1", mode: expectRed ? "expect-red:" + expectRed : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b12-two-window-modules.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  variants, modules: selected, runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const SOURCE_PATHS = ["src"];
const sourceState = () => ({ commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]),
  changes: git(["status", "--porcelain", "--", "src"]) ?? "", changesOutsideFolder: (git(["status", "--porcelain"]) ?? "").split("\n").filter((l) => l && !l.includes(folderRel)).join("\n") });
evidence.source = sourceState();

let broken = null, servedBefore = null;
function applyBreak(name) {
  const spec = BREAKS[name]; assert.ok(spec, "unknown break " + name);
  const path = join(repoRoot, spec.file), original = readFileSync(path);
  const text = original.toString("utf8");
  assert.equal(text.split(spec.find).length - 1, 1, "the break target must occur exactly once in " + spec.file);
  writeFileSync(path, text.replace(spec.find, () => spec.replace), "utf8");
  broken = { name, path, original, sha256: sha(original), file: spec.file };
  evidence.break = { module: name, file: spec.file, find: clean(spec.find), replace: clean(spec.replace), originalSha256: broken.sha256, diffWhileBroken: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
}
function restoreBreak() {
  if (!broken) return;
  writeFileSync(broken.path, broken.original);
  const after = sha(readFileSync(broken.path));
  evidence.restore = { file: broken.file, sha256Equal: after === broken.sha256, diffStatAfter: git(["diff", "--stat", "--", "src"]) ?? "" };
  broken = null;
}
// What the dev server serves for a source file right now, whitespace removed. (An earlier version compared the served file's hash before the break with its
// hash after the restore; Vite re-stamps the imports of a module it has seen change, so those hashes differ even for identical code and the "restored" flag
// read false. It is a harness correction: the flag now asks whether the guard's token is in the served text, which is what it is meant to prove.)
async function servedText(file) { const r = await fetch(baseUrl.replace(/\/$/, "") + "/" + file + "?b12=" + Date.now()); return (await r.text()).replace(/\s+/g, ""); }
async function waitServedGuard(file, token, present) { for (let i = 0; i < 60; i++) { if ((await servedText(file)).includes(token) === present) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }

const checks = []; // { module, variant, viewport, name, ok, detail }
let current = null;
async function check(name, fn) {
  let ok = false, detail = "";
  try { const r = await fn(); ok = r === undefined ? true : r === true || (r && r.ok === true); detail = r && typeof r === "object" && r.detail ? clean(r.detail) : ""; if (r === false) detail = "returned false"; }
  catch (e) { ok = false; detail = clean(e instanceof Error ? e.message : e).slice(0, 400); }
  checks.push({ ...current, name, ok, detail });
  console.log("   " + (ok ? "ok  " : "FAIL") + " " + name + (detail ? " :: " + detail.slice(0, 200) : ""));
  return ok;
}
// Scrolls the rendered text that matches the pattern into the middle of the view (inner scrollers included) so a capture shows it; returns whether it was found.
const revealText = (page, regex) => page.evaluate(([source, flags]) => {
  const re = new RegExp(source, flags), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || !re.test(node.textContent ?? "")) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    el.scrollIntoView({ block: "center" }); return true;
  }
  return false;
}, [regex.source, regex.flags]);
async function shot(page, file, label) {
  await pause(page, 300);
  const relative = "runs-" + outName + "/" + current.viewport + "/" + current.module + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ module: current.module, variant: current.variant, label, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}
async function openPair(browser, vp, { muteA }) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const A = await context.newPage(), B = await context.newPage(), errors = [];
  for (const [name, page] of [["A", A], ["B", B]]) {
    page.setDefaultTimeout(45_000);
    page.on("pageerror", (e) => errors.push(name + " pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(name + " console: " + m.text()); });
  }
  if (muteA) await A.addInitScript(() => window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true));
  return { context, A, B, errors };
}
async function startA(A, spec) {
  await boot(A); await ready(A); await pause(A, 2500);
  if (spec.prelude) await spec.prelude(A);
  await spec.open(A);
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
async function leaseRun(browser, vp, m) {
  const spec = specs[m];
  const { context, A, B, errors } = await openPair(browser, vp, { muteA: false });
  try {
    await startA(A, spec);
    const id = await jobIdOf(A), key = spec.key(id);
    // Empty store: the second window opens before the module has any saved record (for most modules there is none yet) and must not create or change one.
    const before = await rawOf(A, key);
    await boot(B);
    await B.getByText(READ_ONLY).waitFor({ timeout: 40_000 });
    await pause(B, 2500);
    await check("lease-empty-store-untouched-by-second-window", async () => ({ ok: (await rawOf(B, key)) === before, detail: before === null ? "no record before and after" : "a record existed and is unchanged" }));
    await spec.edit(A, 1);
    const s1 = await waitStored(A, key, (r) => spec.after(r, 1), "window A's edit");
    await check("lease-first-edit-stored", () => spec.after(s1, 1));
    await boot(B);
    await B.getByText(READ_ONLY).waitFor({ timeout: 40_000 });
    await check("lease-second-window-read-only", async () => { const t = await bodyText(B); return /Editing tools stay closed in this window/.test(t) && (await B.getByRole("button", { name: "Take Over Session" }).count()) === 1; });
    await check("lease-no-edit-controls-in-second-window", async () => (await spec.control(B).count()) === 0 && (await B.getByRole("button", { name: "Estimate", exact: true }).count()) === 0);
    await pause(B, 2500);
    await check("lease-second-window-wrote-nothing", async () => (await rawOf(B, key)) === s1);
    await shot(B, "01-second-window-read-only.png", "the second window is read-only, with no controls of the module");
    await B.getByRole("button", { name: "Take Over Session" }).click();
    await ready(B); await pause(B, 2500);
    await spec.open(B);
    await spec.edit(B, 2);
    const s2 = await waitStored(B, key, (r) => spec.after(r, 2), "window B's edit after the takeover");
    await check("lease-takeover-edit-builds-on-first", () => spec.after(s2, 2));
    await A.getByText(READ_ONLY).waitFor({ timeout: 40_000 });
    await check("lease-first-window-now-read-only", async () => /Editing tools stay closed in this window/.test(await bodyText(A)));
    await check("lease-first-window-has-no-controls", async () => (await spec.control(A).count()) === 0);
    await pause(A, 2500);
    await check("lease-first-window-wrote-nothing", async () => (await rawOf(A, key)) === s2);
    await shot(A, "02-first-window-now-read-only.png", "after the takeover the first window is read-only and its module controls are gone");
    await shot(B, "03-second-window-edited.png", "the window that took over, after its own edit");
  } finally { evidence.browserErrors.push(...errors.map((e) => current.viewport + " " + current.module + " lease: " + clean(e))); await context.close(); }
}

async function casRun(browser, vp, m) {
  const spec = specs[m];
  const merge = spec.kind === "merge";
  const { context, A, B, errors } = await openPair(browser, vp, { muteA: true });
  try {
    await startA(A, spec);
    const id = await jobIdOf(A), key = spec.key(id);
    await spec.edit(A, 1);
    const s1 = await waitStored(A, key, (r) => spec.after(r, 1), "window A's first edit");
    await check("cas-first-edit-stored", () => spec.after(s1, 1));
    await boot(B);
    await B.getByText(READ_ONLY).waitFor({ timeout: 40_000 });
    // The newer record: written by hand into storage, or (where the record carries a digest or is an append-only log) by the app's own writer run in this second page.
    let newer;
    if (spec.writeNewer) { await spec.writeNewer(B, key, s1, id); newer = await rawOf(B, key); }
    else { newer = spec.newer(s1); const echoed = await putRaw(B, key, newer); assert.equal(echoed, newer, "the newer record is in storage"); }
    assert.notEqual(newer, s1, "the newer record must differ from what window A stored");
    // The second window has done its job (it stood in for a writer with no lease). A read-only window takes the lease over by itself the moment the holder's page
    // goes away, so it is closed here: window A can then be reloaded at the end without handing the lease to it.
    await B.close();
    await check("cas-storage-events-muted-in-old-window", async () => { await pause(A, 1200); return spec.refusal ? !(await spec.refusal.test(await bodyText(A))) : (await rawOf(A, key)) === newer; });
    // Window A makes a REAL click edit with a stale view (for a store with no screen control the edit is the store's own action: spec.storeDriven).
    let editError = "";
    const editTimeout = merge ? 30_000 : 12_000;
    A.setDefaultTimeout(editTimeout);
    try { await spec.edit(A, 3); } catch (e) { editError = clean(e instanceof Error ? e.message : e); }
    A.setDefaultTimeout(45_000);
    if (merge) {
      // A store that re-reads at the moment of the write: nothing is refused, this window's edit lands on top of the newer record and the newer record's content stays.
      const ownRaw = await waitStored(A, key, (r) => spec.ownEdit(r), "window A's stale-window edit").catch(() => null);
      await check("merge-edit-stored", async () => ({ ok: ownRaw !== null, detail: editError ? "edit click raised: " + editError.slice(0, 120) : "" }));
      await pause(A, 1500);
      await check("merge-newer-kept", async () => { const now = await rawOf(A, key); return { ok: spec.mergeKept(now), detail: spec.mergeKept(now) ? "" : "the newer writer's content is gone from the stored record" }; });
      if (spec.showMarker) await revealText(A, spec.showMarker);
      await shot(A, "04-merge-newer-kept.png", "the old window's real edit is stored and the newer writer's content is still in the record");
      A.setDefaultTimeout(editTimeout);
      let repeatError = "";
      try { await spec.edit(A, 4); } catch (e) { repeatError = clean(e instanceof Error ? e.message : e); }
      A.setDefaultTimeout(45_000);
      await pause(A, 1500);
      await check("merge-repeat-keeps-newer", async () => ({ ok: spec.mergeKept(await rawOf(A, key)), detail: repeatError ? "second attempt could not be clicked: " + repeatError.slice(0, 100) : "second edit made" }));
      await check("merge-reload-shows-both", async () => {
        await A.reload({ waitUntil: "domcontentloaded" }); await ready(A); await pause(A, 2500);
        return spec.showsBoth(A);
      });
      if (spec.showMarker) await revealText(A, spec.showMarker);
      await shot(A, "05-after-reload-both.png", "after a reload the window shows both the newer writer's content and its own edit");
      return;
    }
    await check("cas-refusal-shown", async () => { await waitText(A, spec.refusal, 15_000); return { ok: true, detail: editError ? "edit click raised: " + editError.slice(0, 120) : "" }; });
    await pause(A, 2500);
    await check("cas-newer-bytes-preserved", async () => { const now = await rawOf(A, key); return { ok: now === newer, detail: now === newer ? "" : "stored bytes differ from the newer record" }; });
    await check("cas-refused-edit-not-stored", async () => spec.notStored(await rawOf(A, key)));
    await revealText(A, spec.refusal);
    await shot(A, "04-refused-newer-revision-preserved.png", "the old window's real edit is refused with the module's own words and the newer bytes are untouched");
    // The refused edit is made again: the window is either refused again or has nothing enabled to click; either way the newer bytes stay.
    A.setDefaultTimeout(12_000);
    let repeatError = "";
    try { await spec.edit(A, 4); } catch (e) { repeatError = clean(e instanceof Error ? e.message : e); }
    A.setDefaultTimeout(45_000);
    await pause(A, 2000);
    await check("cas-repeat-attempt-preserved", async () => { const now = await rawOf(A, key); return { ok: now === newer && spec.notStored(now), detail: repeatError ? "second attempt could not be clicked: " + repeatError.slice(0, 100) : "second attempt was clicked; refusal text on screen: " + spec.refusal.test(await bodyText(A)) }; });
    // The way forward the app offers (its own reload button where it has one, else a page reload) is part of this check: it must work and the window must then show the newer record.
    await check("cas-reload-adopts-newer", async () => {
      A.setDefaultTimeout(15_000);
      try { if (spec.recover) await spec.recover(A); else { await A.reload({ waitUntil: "domcontentloaded" }); await ready(A); await pause(A, 2500); } }
      finally { A.setDefaultTimeout(45_000); }
      return spec.shows(A);
    });
    if (spec.showMarker) await revealText(A, spec.showMarker);
    await shot(A, "05-after-reload-newer.png", "after a reload the window shows the newer record");
  } finally { evidence.browserErrors.push(...errors.map((e) => current.viewport + " " + current.module + " cas: " + clean(e))); await context.close(); }
}

async function liveRun(browser, vp, m) {
  const spec = specs[m];
  if (!spec.live) return;
  const { context, A, B, errors } = await openPair(browser, vp, { muteA: false });
  try {
    await startA(A, spec);
    const id = await jobIdOf(A), key = spec.key(id);
    await spec.edit(A, 1);
    const s1 = await waitStored(A, key, (r) => spec.after(r, 1), "window A's first edit");
    await boot(B);
    await B.getByText(READ_ONLY).waitFor({ timeout: 40_000 });
    const newer = spec.newer(s1);
    await putRaw(B, key, newer);
    if (spec.live.probe) {
      // A store that adopts the other window's record without a notice: the old window's own state must show it with no click.
      await check("live-adopts-newer-at-once", async () => { const end = Date.now() + 15_000; while (Date.now() < end) { if (await spec.live.probe(A)) return true; await pause(A, 250); } return false; });
      await shot(A, "06-live-adopted.png", "with storage events delivered the old window carries the newer record without any click");
      A.setDefaultTimeout(30_000);
      try { await spec.edit(A, 3); } catch { /* recorded by the check below */ }
      A.setDefaultTimeout(45_000);
      await pause(A, 1500);
      await check("live-edit-keeps-newer", async () => spec.mergeKept(await rawOf(A, key)));
      return;
    }
    await check("live-notice-shown-at-once", async () => { await waitText(A, spec.live.text, 15_000); return true; });
    await revealText(A, spec.live.text);
    await shot(A, "06-live-notice.png", "with storage events delivered the old window is told at once");
    if (spec.liveEdit) {
      await check("live-library-shows-newer", () => spec.liveShows(A));
      await spec.liveEdit(A);
      await check("live-next-edit-builds-on-newer", async () => { const r = await waitStored(A, key, (x) => spec.liveAfter(x, 1, newer), "the old window's edit on the newer library"); return !!r; });
    } else {
      let editError = "";
      A.setDefaultTimeout(12_000);
      try { await spec.edit(A, 3); } catch (e) { editError = clean(e instanceof Error ? e.message : e); }
      A.setDefaultTimeout(45_000);
      await pause(A, 2500);
      await check("live-newer-bytes-preserved", async () => ({ ok: (await rawOf(A, key)) === newer, detail: editError ? "edit click raised: " + editError.slice(0, 120) : "" }));
    }
  } finally { evidence.browserErrors.push(...errors.map((e) => current.viewport + " " + current.module + " live: " + clean(e))); await context.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
let browser = null;
try {
  if (expectRed) {
    assert.ok(BREAKS[expectRed], "unknown --expect-red module " + expectRed);
    assert.equal(evidence.source.changesOutsideFolder, "", "refusing to start: the working tree has changes outside this folder:\n" + evidence.source.changesOutsideFolder);
    const brokenFile = BREAKS[expectRed].file;
    assert.ok(GUARD_TOKEN[expectRed], "no guard token for " + expectRed);
    assert.equal(await waitServedGuard(brokenFile, GUARD_TOKEN[expectRed], true), true, "before the break the dev server serves the guard");
    applyBreak(expectRed);
    servedBefore = true;
    evidence.break.servedWithBreak = await waitServedGuard(brokenFile, GUARD_TOKEN[expectRed], false);
    assert.ok(evidence.break.servedWithBreak, "the dev server must serve the module without its guard");
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    for (const m of selected) {
      for (const variant of variants) {
        if (variant === "live" && !specs[m].live) continue;
        current = { module: m, variant, viewport: vp.name };
        console.log("[" + vp.name + "] " + m + " / " + variant);
        // A run that cannot get going at all (the page never became ready, a timeout) is tried once more in a fresh browser context; both attempts are recorded.
        const run = variant === "lease" ? leaseRun : variant === "cas" ? casRun : liveRun;
        for (let attempt = 1; attempt <= 2; attempt++) {
          const mark = { checks: checks.length, shots: evidence.screenshots.length, errors: evidence.browserErrors.length };
          try { await run(browser, vp, m); break; }
          catch (e) {
            const detail = clean(e instanceof Error ? e.message : e).slice(0, 400);
            if (attempt === 1) {
              evidence.retries = [...(evidence.retries ?? []), { ...current, attempt, error: detail, checksDiscarded: checks.splice(mark.checks).map((c) => c.name) }];
              evidence.screenshots.splice(mark.shots); evidence.browserErrors.splice(mark.errors);
              console.log("   RETRY " + variant + " after: " + detail.slice(0, 200));
            } else { checks.push({ ...current, name: variant + "-run-aborted", ok: false, detail }); console.log("   FAIL " + variant + "-run-aborted :: " + detail.slice(0, 300)); }
          }
        }
      }
    }
  }
  evidence.checks = checks;
  const failed = checks.filter((c) => !c.ok);
  if (expectRed) {
    // Both sizes: exactly the CAS checks failed, and nothing else failed.
    const failedNames = [...new Set(failed.map((c) => c.name))].sort();
    const redSet = specs[expectRed].kind === "merge" ? RED_CHECKS_MERGE : RED_CHECKS;
    const unexpected = failed.filter((c) => !redSet.includes(c.name));
    evidence.redSummary = { failedNames, unexpected: unexpected.map((c) => c.viewport + " " + c.name + " " + c.detail) };
    for (const vp of viewports) {
      const here = failed.filter((c) => c.viewport === vp.name).map((c) => c.name).sort();
      evidence.redSummary[vp.name] = here;
      assert.deepEqual(here, [...redSet].sort(), "at " + vp.name + " exactly the guard checks must fail with the break in; failed: " + here.join(", "));
    }
    evidence.result = "EXPECTED-RED-CONFIRMED";
  } else {
    assert.deepEqual(failed.map((c) => c.viewport + " " + c.module + " " + c.variant + " " + c.name + " " + c.detail), [], "every check passes");
    evidence.result = "PASS";
  }
  assert.deepEqual(evidence.browserErrors.filter((e) => !/Failed to execute 'setItem'|quota/i.test(e)), [], "no browser console or page errors");
} catch (error) {
  evidence.result = (expectRed ? "EXPECTED-RED-NOT-CONFIRMED" : "FAIL");
  evidence.failure = clean(error instanceof Error ? error.message : error);
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { /* closed */ }
  restoreBreak();
  if (servedBefore) evidence.restore = { ...evidence.restore, servedRestored: await waitServedGuard(BREAKS[expectRed].file, GUARD_TOKEN[expectRed], true) };
  evidence.sourceAfter = sourceState();
  evidence.checks = checks;
  evidence.checkTotals = Object.fromEntries(viewports.map((vp) => [vp.name, { total: checks.filter((c) => c.viewport === vp.name).length, passed: checks.filter((c) => c.viewport === vp.name && c.ok).length }]));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(evidence.result + " (" + outName + ".json)");
}
