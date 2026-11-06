// B-13 per-module storage-failure walk (wk-b12, 2026-11-06).
//
// Acceptance: "Full disk/quota error preserves previous data and supports retry." The earlier packages walked the price books, the project record, the design (Z-09), the plan
// original, the site photo, the project material register (IndexedDB) and the source takeoff (three saves). This walks the other modules that keep a person's work in
// localStorage, each in its OWN throwaway browser profile (one module, one size), with real pointer and keyboard events:
//
//   1. the module is edited once with room (edit 1 is stored);
//   2. localStorage is filled to its real 5 MB quota (the browser itself then refuses every write that grows a record; proven by a probe write that throws QuotaExceededError);
//   3. the module is edited again with the same real click (edit 2): the page must say so in plain words (never the raw exception, which names the API and the storage key),
//      every localStorage record must be byte for byte what it was, and typed work must still be in its box;
//   4. the space is freed and the same action is repeated: edit 2 must be stored;
//   5. the page is reloaded: edit 2 must still be there.
// The nearly-full case (room for a small write, none for a big one) is a separate KNOWN-GAP row: it is observed and recorded, never counted as a pass, until the
// recovery-journal fix of wk-b02 lands (persistence.ts, recoveryJournal.ts: a refused save leaves its in-flight journal entry behind, so Retry says "A journalled save is already
// in flight" for ever). The harness reports that row as KNOWN-GAP whatever it sees.
//
// Modes:   node b13-modules.mjs <baseUrl> [out-name] [--only=<module,module>] [--viewport=desktop|tablet] [--observe]
//          node b13-modules.mjs <baseUrl> red-<layer> --expect-red=<layer> [--only=...]   (one deliberate single-line break of a layer; exactly the declared checks must fail)
//          --observe: record what every module shows, never fail the run.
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
import { openDesignWithButton } from "../../2026-11-06-r11-r12/browser/button-lib.mjs";
import { openRuffles } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const folderRel = "proof/growth/2026-11-06-b13-modules";
const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith("--" + name + "="))?.slice(name.length + 3) ?? null;
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8128/";
const outName = positional[1] ?? "green";
const expectRed = flag("expect-red");
const observe = argv.includes("--observe"), look = argv.includes("--look");
const viewportOnly = flag("viewport");
const onlyModules = flag("only")?.split(",") ?? null;
const allViewports = [
  { name: "desktop-1280x800", width: 1280, height: 800, short: "desktop" },
  { name: "tablet-834x1112", width: 834, height: 1112, short: "tablet" },
  { name: "phone-390x844", width: 390, height: 844, short: "phone" },
  { name: "tablet-820x1180", width: 820, height: 1180, short: "tablet2" },
];
// --look: the 390x844 and 820x1180 look-only run (checks are recorded and never fail the run)
const viewports = allViewports.filter((v) => (look ? ["phone", "tablet2"] : ["desktop", "tablet"]).includes(v.short) && (!viewportOnly || v.short === viewportOnly));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x").replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch { return null; } };


// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Helpers and the per-module click specs below are copied from proof/growth/2026-11-04-b12-two-window-modules/browser/b12-two-window-modules.mjs (lines 114 to 494), unchanged:
// each spec's edit(page, n) is the real-click edit the earlier two-window proof used for that module.
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic concurrency source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const CSV = "Code,Description,Unit,Rate\nQA-1,Synthetic item,ea,100.00\nQA-2,Second synthetic item,m,12.50\n";
const READ_ONLY = "Project is currently open in another window (Read-Only Mode)";
const JOB_KEY = "xray:fencing-job:v2";
const pause = (page, ms) => page.waitForTimeout(ms);
// A browser with no room left still accepts a rewrite of a record that does not grow, so edit 2 of a typed-text module adds this to what it types: the stored record must then grow, which the browser refuses.
const GROW = " plus more words so that this save needs room";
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
    // The refused item stays in the open project; the way to store it once space is free is the button the banner offers.
    retry: async (page) => { const b = page.getByRole("button", { name: /Retry saving project/ }); if (await b.count()) { await press(b.first()); await pause(page, 1500); } else await specs["project-record"].edit(page, 2); },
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
        await fill(card.getByLabel("New price book name", { exact: true }), n === 2 ? "Renamed in window B" + GROW : n === 3 ? "Rename that must not overwrite" : "Rename that must not overwrite 2");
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
      if (n === 2) await fill(page.locator(".industry-workbench form[data-construction-worksheet]").getByLabel("Inspection plan", { exact: true }), "Inspection plan from window B" + GROW);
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
      await fill(page.getByLabel(/^Declared limitations/), "Synthetic limitation " + n + (n === 2 ? GROW : ""));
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
      await fill(page.getByLabel("Review note", { exact: true }), "Synthetic review note " + n + (n === 2 ? GROW : ""));
      await press(page.getByRole("button", { name: "Save connection review", exact: true }));
      await pause(page, 900);
    },
    after: (raw, n) => { const r = JSON.parse(raw).reviews[0]; return r.note.startsWith("Synthetic review note " + n) && r.revision === 1 + n; },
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

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Specs for the stores the B-12 remaining-stores package added (and the four 3D review stores): the same shape as above. `prefix` names a key family when the key carries
// something only the page knows (a part id, a source hash). `retry` is the person's natural second try when it is not simply the same edit again.
const designPrelude = async (page) => { await openDesignWithButton(page); };
const identitiesReady = (page) => page.waitForFunction(() => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && e.every((v) => /^[a-f0-9]{64}$/.test(v ?? "")); }, null, { timeout: 60_000 });
const typeInto = async (page, locator, text) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text)); };
Object.assign(specs, {
  "federation": {
    title: "Saved model alignment (Visualise, Federate model extents)", prefix: "xray:model-federation:v1:",
    prelude: designPrelude,
    open: async (page) => { const fed = page.getByTestId("model-federation-controls"); await fed.scrollIntoViewIfNeeded(); if (!(await fed.locator("details").evaluate((el) => el.open))) await fed.locator("summary").first().click(); await page.getByTestId("federation-align").waitFor({ state: "visible" }); },
    edit: async (page, n) => {
      await specs.federation.open(page);
      await page.getByTestId("federation-model-b").selectOption("caroline"); await identitiesReady(page);
      await typeInto(page, page.locator('fieldset[aria-label$="current model federation metadata"]').getByLabel("Version", { exact: true }), "Alignment " + n + (n === 2 ? GROW : ""));
      await press(page.getByTestId("federation-align")); await page.getByTestId("federation-summary").waitFor({ state: "visible", timeout: 20_000 });
      await press(page.getByTestId("federation-save")); await pause(page, 1200);
    },
    after: (raw, n) => JSON.parse(raw).members[0].version.startsWith("Alignment " + n),
    typedKept: async (page) => (await page.locator('fieldset[aria-label$="current model federation metadata"]').getByLabel("Version", { exact: true }).inputValue()).startsWith("Alignment 2"),
  },
  "camera": {
    title: "Recorded model view (Renders, Record camera)", prefix: "xray:model-view-record:v2:",
    prelude: designPrelude,
    open: async (page) => { if (!(await page.getByRole("button", { name: "Record camera", exact: true }).count())) { await nav(page, "Renders"); } await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ state: "visible" }); },
    edit: async (page, n) => { await specs.camera.open(page); await page.getByLabel("Snapshot note").fill("Camera note " + n + (n === 2 ? GROW : "")); await press(page.getByRole("button", { name: "Record camera", exact: true })); await pause(page, 900); },
    after: (raw, n) => JSON.parse(raw).annotation.startsWith("Camera note " + n),
    typedKept: async (page) => (await page.getByLabel("Snapshot note").inputValue()).startsWith("Camera note 2"),
  },
  "bcf": {
    title: "BCF issues (Design, BCF issues)", key: (id) => "xray:architect:bcf:v1:" + encodeURIComponent(id),
    prelude: designPrelude,
    open: async (page) => { if (!(await page.getByLabel("BCF topic title").count())) { await nav(page, "Design"); await press(page.getByRole("button", { name: "BCF issues", exact: true })); } await page.getByLabel("BCF topic title").waitFor({ state: "visible" }); },
    edit: async (page, n) => {
      await specs.bcf.open(page);
      const box = page.locator('input[aria-label^="Include "]').first(); if (!(await box.isChecked())) await box.check();
      await typeInto(page, page.getByLabel("BCF topic title"), "BCF topic " + n);
      await press(page.getByRole("button", { name: "Create issue", exact: true })); await pause(page, 900);
    },
    after: (raw, n) => { const t = JSON.parse(raw).issues.map((i) => i.title); return n === 1 ? t.includes("BCF topic 1") : t.includes("BCF topic 1") && t.includes("BCF topic 2"); },
    typedKept: async (page) => (await page.getByLabel("BCF topic title").inputValue()) === "BCF topic 2",
  },
  "capabilities": {
    title: "Capabilities checklist (Settings, Administration, Capabilities & live checklist)", key: (id) => "xray.capabilities-checklist.v1:" + id,
    open: async (page) => {
      if (!(await page.getByRole("dialog", { name: "Capabilities & live checklist" }).count())) {
        await nav(page, "Settings"); await press(page.getByRole("button", { name: "Administration", exact: true })); await press(page.getByRole("button", { name: "Capabilities & live checklist" })); await pause(page, 1000);
      }
      await page.locator('input[type="checkbox"][aria-label^="I checked "]').first().waitFor({ state: "visible" });
    },
    edit: async (page, n) => { await specs.capabilities.open(page); await page.locator('input[type="checkbox"][aria-label^="I checked "]:not([disabled])').nth(n - 1).check().catch(() => {}); await pause(page, 700); },
    after: (raw, n) => Object.values(JSON.parse(raw)).filter(Boolean).length === n,
  },
  "location": {
    title: "Part location details (Takeoff, Quantities & components, Locate this part)", prefix: "xray.component-location.v2:",
    prelude: async (page) => { await openRuffles(page, repoRoot); await nav(page, "Takeoff"); await nav(page, "Quantities & components"); },
    open: async (page) => {
      if (!(await page.getByLabel("Component / location notes").count())) {
        if (!(await page.locator(".source-component-row").count())) { await nav(page, "Takeoff"); await nav(page, "Quantities & components"); }
        await press(page.locator(".source-component-row").nth(1)); await pause(page, 800); await press(page.locator(".location-tile").first());
      }
      await page.getByLabel("Component / location notes").waitFor({ state: "visible" });
    },
    edit: async (page, n) => { await specs.location.open(page); await fill(page.getByLabel("Component / location notes"), "Details " + n + (n === 2 ? GROW : "")); await press(page.getByRole("button", { name: "Save location details" })); await pause(page, 900); },
    after: (raw, n) => JSON.parse(raw).note.startsWith("Details " + n),
    typedKept: async (page) => (await page.getByLabel("Component / location notes").inputValue()).startsWith("Details 2"),
  },
  "sheets": {
    title: "Sheet organisation (Drawings, Manage sheets)", prefix: "xray.sheet-lifecycle.v1:",
    prelude: async (page) => { await openRuffles(page, repoRoot); await nav(page, "Drawings"); await page.locator('section[aria-label="Manage source sheets"]').waitFor({ state: "visible", timeout: 30_000 }); },
    open: async (page) => { await page.locator('section[aria-label="Manage source sheets"]').waitFor({ state: "visible", timeout: 30_000 }); },
    edit: async (page, n) => {
      await specs.sheets.open(page);
      const manager = page.locator('section[aria-label="Manage source sheets"]');
      if (n === 1) await press(manager.locator('button[aria-label$=" down"]:not([disabled])').first());
      else { await press(manager.getByRole("button", { name: /^Rename / }).first()); await fill(manager.getByLabel("Sheet name"), "Renamed sheet" + GROW); await press(manager.getByRole("button", { name: "Save name", exact: true })); }
      await pause(page, 1200);
    },
    after: (raw, n) => JSON.parse(raw).revision === n,
  },
  "issues": {
    title: "3D model issues (Visualise, 3D issues)", key: (id) => "xray:model-issues:v1:" + id,
    prelude: designPrelude,
    open: async (page) => { const review = page.getByTestId("model-review-issues"); await review.waitFor({ state: "visible" }); if (!(await page.getByTestId("model-issue-title").isVisible().catch(() => false))) await review.locator("summary").filter({ hasText: "3D issues" }).click(); await page.getByTestId("model-issue-title").waitFor({ state: "visible" }); },
    edit: async (page, n) => {
      await specs.issues.open(page);
      const ids = await page.locator('canvas[aria-label="Interactive source building model"]').first().evaluate((el) => JSON.parse(el.dataset.visibleObjectIds ?? "[]"));
      await page.getByTestId("model-issue-title").fill("3D issue " + n); await page.getByTestId("model-issue-author").fill("Alex Builder"); await page.getByTestId("model-issue-references").fill(ids[0]);
      await page.waitForFunction(() => { const b = document.querySelector('[data-testid="model-issue-create"]'); return b && !b.disabled; });
      await press(page.getByTestId("model-issue-create")); await pause(page, 900);
    },
    after: (raw, n) => JSON.parse(raw).issues.length === n,
    retry: async (page) => {
      const canvas = page.locator('canvas[aria-label="Interactive source building model"]').first(); await canvas.scrollIntoViewIfNeeded();
      const b = await canvas.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 20, { steps: 8 }); await page.mouse.up(); await pause(page, 1500);
      await specs.issues.edit(page, 2);
    },
    typedKept: async (page) => (await page.getByTestId("model-issue-title").inputValue()) === "3D issue 2",
  },
  "revisions": {
    title: "3D model revision history (Visualise, Save current revision)", prefix: "xray:model-revisions:v1:",
    prelude: designPrelude,
    open: async (page) => { const d = page.getByTestId("model-revision-comparison"); await d.scrollIntoViewIfNeeded(); if (!(await page.getByTestId("model-revision-save").isVisible().catch(() => false))) await d.locator("summary").click(); await page.waitForFunction(() => { const b = document.querySelector('[data-testid="model-revision-save"]'); return b && !b.disabled; }); },
    edit: async (page) => { await specs.revisions.open(page); await press(page.getByTestId("model-revision-save")); await pause(page, 900); },
    after: (raw, n) => JSON.parse(raw).revisions.length === n,
  },
  "presentation": {
    title: "3D presentation record (Visualise, Start presentation, Add viewer comment)", prefix: "xray:model-presentation:v1:",
    prelude: designPrelude,
    open: async (page) => { const c = page.getByTestId("model-presentation-controls"); await c.scrollIntoViewIfNeeded(); if (!(await page.getByTestId("model-presentation-start").isVisible().catch(() => false)) && !(await page.getByTestId("model-presentation-record").isVisible().catch(() => false))) await c.locator("summary").click(); },
    edit: async (page, n) => {
      await specs.presentation.open(page);
      if (n === 1) { await page.waitForFunction(() => { const b = document.querySelector('[data-testid="model-presentation-start"]'); return b && !b.disabled; }); await press(page.getByTestId("model-presentation-start")); await page.getByTestId("model-presentation-record").waitFor({ state: "visible" }); }
      else { await page.getByTestId("presentation-comment-author").fill("Review Example"); await page.getByTestId("presentation-comment-text").fill("Presentation comment"); await press(page.getByTestId("presentation-comment-add")); }
      await pause(page, 900);
    },
    after: (raw, n) => n === 1 ? JSON.parse(raw).comments.length === 0 : JSON.parse(raw).comments.length === 1,
    typedKept: async (page) => (await page.getByTestId("presentation-comment-text").inputValue()) === "Presentation comment",
  },
  "appearance": {
    title: "Viewer appearance (Visualise, Visual settings, Visual preset)", key: (id) => "xray:building-appearance:v2:" + encodeURIComponent(id),
    prelude: designPrelude,
    open: async (page) => { if (!(await page.locator("#building-visual-panel").isVisible().catch(() => false))) { await press(page.locator('[aria-controls="building-visual-panel"]').first()); } await page.getByLabel("Visual preset", { exact: true }).waitFor({ state: "visible" }); },
    edit: async (page, n) => { await specs.appearance.open(page); await page.getByLabel("Visual preset", { exact: true }).selectOption(n === 1 ? "carbon" : "blueprint"); await pause(page, 1200); },
    after: (raw, n) => JSON.parse(raw).appearance.preset === (n === 1 ? "carbon" : "blueprint"),
    // choosing the same preset again changes nothing, so the person's way to retry is to choose another one and then the wanted one
    retry: async (page) => { await specs.appearance.open(page); const sel = page.getByLabel("Visual preset", { exact: true }); await sel.selectOption("cobalt"); await pause(page, 600); await sel.selectOption("blueprint"); await pause(page, 1200); },
  },
});

// Gaps found by this walk and NOT fixed here, each in a file a ticked row lists (or an owner decision). Their checks are run and recorded; they are never counted as a pass or a failure.
const KNOWN_GAPS = {
  "project-record": { checks: ["no-raw-exception-text"], why: "the project-record banner prints the raw browser exception after the plain sentence (persistence.ts; deliberate, pinned by src/lib/storageErrors.test.ts; owner decision)" },
  "drafts": { checks: "*", why: "IndustryDraftHost.tsx prints the raw exception and locks the draft after a refused save (the file is listed by F-09, H-09 and T-15: report only)" },
  "issues": { checks: ["retry-stores-it-once-space-is-free", "survives-reload"], why: "after a refused save ModelReviewControls.tsx keeps storageProblem set, which disables Save issue (canCreate) and shows 'Waiting for the current model view to publish its camera and revision.' until the panel is opened again: no retry by click (the file is listed by R-10 and R-13: report only)" },
  "sheets": { checks: ["says-it-was-not-saved", "no-raw-exception-text"], why: "SheetManager.tsx shows error.message as it is (errorText; the file is listed by D-02, D-04, D-05 and D-06: report only)" },
};
const NO_GROW = new Set(["reference-price-sheet", "workspace-settings", "appearance"]);
const order = ["project-record", "price-books", "design", "drafts", "reference-price-sheet", "fencing-recipes", "export-log", "workspace-settings", "framing-defaults", "connection-trial",
  "federation", "camera", "bcf", "capabilities", "location", "sheets", "issues", "revisions", "presentation", "appearance"];
const selected = order.filter((m) => (onlyModules ? onlyModules.includes(m) : true));

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// Expected-red breaks (each replaces ONE single-line anchor that must occur exactly once; restored byte for byte). They remove the plain-words layer of the two modules whose
// raw exception text this package fixed (the BCF panel and the location dialog); the declared checks must fail at each size, and only those.
const BREAKS = {
  "bcf-plain-words": { file: "src/studio/architect/BcfIssuesPanel.tsx", only: ["bcf"],
    find: "  return error instanceof Error ? plainStorageMessage(error.message, \"The BCF operation failed.\") : \"The BCF operation failed.\";",
    replace: "  return error instanceof Error ? error.message : \"The BCF operation failed.\"; /* B13-RED: the raw exception reaches the screen */",
    token: "plainStorageMessage(error.message,", red: ["bcf-says-it-was-not-saved", "bcf-no-raw-exception-text"] },
  "location-plain-words": { file: "src/studio/ComponentLocationMaps.tsx", only: ["location"],
    find: "      setError(plainStorageMessage(e instanceof Error ? e.message : String(e), \"The location details could not be saved.\"));",
    replace: "      setError(e instanceof Error ? e.message : String(e)); /* B13-RED: the raw exception reaches the screen */",
    token: "plainStorageMessage(einstanceofError?e.message:String(e)", red: ["location-says-it-was-not-saved", "location-no-raw-exception-text"] },
};
// The words a person can be expected to read when the browser has no room left, and what must never be shown.
const PLAIN = /storage is full|storage is full or unavailable|no room left|not enough (?:storage|space|room)/i;
const NOT_SAVED = /not saved|could not (?:be )?save|was not made|nothing was saved|not confirmed saved|not be saved/i;
const RAW = /Failed to execute|setItem|exceeded the quota|QuotaExceeded|DOMException|on 'Storage'/i;

const evidence = {
  schema: "xray.b13.modules/v1", mode: expectRed ? "expect-red:" + expectRed : look ? "look-only" : observe ? "observe" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b13-modules.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  modules: selected, runs: [], observations: [], screenshots: [], browserErrors: [], knownGaps: [], result: "RUNNING",
};
const sourceState = () => ({ commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]),
  changes: git(["status", "--porcelain", "--", "src"]) ?? "", changesOutsideFolder: (git(["status", "--porcelain"]) ?? "").split("\n").filter((l) => l && !l.includes(folderRel)).join("\n") });
evidence.source = sourceState();
let broken = null, servedBefore = false;
function applyBreak(name) {
  const spec = BREAKS[name]; assert.ok(spec, "unknown break " + name);
  const path = join(repoRoot, spec.file), original = readFileSync(path), text = original.toString("utf8");
  assert.equal(text.split(spec.find).length - 1, 1, "the break target must occur exactly once in " + spec.file);
  writeFileSync(path, text.replace(spec.find, () => spec.replace), "utf8");
  broken = { name, path, original, sha256: sha(original), file: spec.file, blobBefore: git(["rev-parse", "HEAD:" + spec.file]) };
  evidence.break = { layer: name, file: spec.file, find: clean(spec.find), replace: clean(spec.replace), originalSha256: broken.sha256, diffWhileBroken: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
}
function restoreBreak() {
  if (!broken) return;
  writeFileSync(broken.path, broken.original);
  const after = sha(readFileSync(broken.path)), blob = git(["hash-object", broken.file]);
  evidence.restore = { file: broken.file, sha256Equal: after === broken.sha256, hashObject: blob, headBlob: broken.blobBefore, blobEqual: blob === broken.blobBefore, diffStatAfter: clean(git(["diff", "--stat", "--", "src"]) ?? "") };
  broken = null;
}
async function servedText(file) { const r = await fetch(baseUrl.replace(/\/$/, "") + "/" + file + "?b13=" + Date.now()); return (await r.text()).replace(/\s+/g, ""); }
async function waitServedGuard(file, token, present) { for (let i = 0; i < 80; i++) { if ((await servedText(file)).includes(token) === present) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }

const checks = []; let current = null;
async function check(name, fn, { known: knownByCaller = false } = {}) {
  const kg = KNOWN_GAPS[current?.module], known = knownByCaller || !!(kg && (kg.checks === "*" || kg.checks.some((s) => name.endsWith(s))));
  let ok = false, detail = "";
  try { const r = await fn(); ok = r === undefined ? true : r === true || (r && r.ok === true); detail = r && typeof r === "object" && r.detail ? clean(r.detail) : ""; if (r === false) detail = "returned false"; }
  catch (e) { ok = false; detail = clean(e instanceof Error ? e.message : e).slice(0, 400); }
  checks.push({ ...current, name, ok, known, ...(known && kg ? { knownReason: kg.why } : {}), detail });
  console.log("   " + (known ? "GAP " : ok ? "ok  " : "FAIL") + (known ? (ok ? "(held) " : "(seen) ") : " ") + name + (detail ? " :: " + detail.slice(0, 260) : ""));
  return ok;
}
async function shot(page, file, label) {
  await page.evaluate(() => { for (const el of document.querySelectorAll("*")) if (el.scrollLeft) el.scrollLeft = 0; }).catch(() => {});
  await pause(page, 400);
  const relative = "runs-" + outName + "/" + current.viewport + "/" + current.module + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width); assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ module: current.module, label, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}
// Scrolls the rendered text that matches the pattern into the middle of the view, so a capture shows it.
const revealText = (page, regex) => page.evaluate(([source, flags]) => {
  const re = new RegExp(source, flags), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement; if (!el || !re.test(node.textContent ?? "")) continue;
    const box = el.getBoundingClientRect(); if (box.width === 0 || box.height === 0) continue;
    el.scrollIntoView({ block: "center" }); return true;
  }
  return false;
}, [regex.source, regex.flags]);

// ---- localStorage: full, or nearly full. The harness's own reader and filler (prefix xray-proof-filler-). ----
const FILLER = "xray-proof-filler-";
const fillFull = (page) => page.evaluate((prefix) => {
  let n = 0, step = 1 << 20;
  while (step >= 1) { try { localStorage.setItem(prefix + n, "x".repeat(step)); n += 1; } catch { step = step >> 1; } }
  for (const k of "abcdefghijklmnop") { let lo = 0, hi = 4096, best = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; try { localStorage.setItem(prefix + k, "z".repeat(mid)); best = mid; lo = mid + 1; } catch { hi = mid - 1; } } void best; }
  let slack = true; try { localStorage.setItem(prefix + "zz", ""); localStorage.removeItem(prefix + "zz"); } catch { slack = false; }
  let probe = "none"; try { localStorage.setItem("xray-proof-probe", "x".repeat(64)); localStorage.removeItem("xray-proof-probe"); probe = "written"; } catch (e) { probe = e && e.name ? e.name : "error"; }
  return { chunks: n, anySlackLeft: slack, probe };
}, FILLER);
// Fill, then leave EXACTLY about `k` characters free: the last chunk is made smaller by what is missing.
const fillLeaving = (page, k) => page.evaluate(([prefix, k]) => {
  let n = 0, step = 1 << 20, last = null;
  while (step >= 8) { try { const key = prefix + n; localStorage.setItem(key, "x".repeat(step)); last = key; n += 1; } catch { step = step >> 1; } }
  const maxFit = () => { let lo = 0, hi = 1 << 16, best = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; try { localStorage.setItem("t", "x".repeat(mid)); localStorage.removeItem("t"); best = mid; lo = mid + 1; } catch { hi = mid - 1; } } return best + 1; };
  const free0 = maxFit(), first = prefix + "0", v = localStorage.getItem(first);
  void last;
  if (free0 < k) localStorage.setItem(first, v.slice(0, v.length - (k - free0)));
  return { free0, free: maxFit() };
}, [FILLER, k]);
const freeAll = (page) => page.evaluate((prefix) => { for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key); }, FILLER);
// SHA-256 of every localStorage record except the harness's own filler.
const snapshot = (page) => page.evaluate(async (prefix) => {
  const hex = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
  const out = {}; for (const k of Object.keys(localStorage)) { if (k.startsWith(prefix) || k === "xray-proof-probe") continue; out[k] = await hex(localStorage.getItem(k) ?? ""); }
  return out;
}, FILLER);
const keyFamily = (page, prefix) => page.evaluate((p) => { const k = Object.keys(localStorage).filter((x) => x.startsWith(p)); return k.length ? k[0] : null; }, prefix);
const lines = (text) => text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
const delta = (before, after) => { const had = new Set(lines(before)); return lines(after).filter((l) => !had.has(l)); };
const diffSnapshots = (a, b) => ({ changed: Object.keys(b).filter((k) => k in a && a[k] !== b[k]), added: Object.keys(b).filter((k) => !(k in a)), removed: Object.keys(a).filter((k) => !(k in b)) });
async function resolveKey(page, spec, id) { return spec.prefix ? await keyFamily(page, spec.prefix) : spec.key(id); }

async function newPage(browser, vp, errors) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(45_000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422|quota|QuotaExceeded|Failed to execute 'setItem'/i.test(m.text())) errors.push("console: " + m.text()); });
  return { context, page };
}

/** The walk of one module at one size (full storage). */
async function quotaRun(browser, vp, m) {
  const spec = specs[m], errors = [];
  const { context, page } = await newPage(browser, vp, errors);
  const obs = { module: m, viewport: vp.name };
  try {
    current = { viewport: vp.name, module: m };
    await boot(page); await ready(page); await pause(page, 2500);
    if (spec.prelude) await spec.prelude(page);
    await spec.open(page);
    const id = await jobIdOf(page);
    await spec.edit(page, 1);
    let key = null; const t0 = Date.now();
    while (Date.now() - t0 < 20_000) { key = await resolveKey(page, spec, id); if (key && (await rawOf(page, key)) !== null) break; await pause(page, 300); }
    const s1 = key ? await rawOf(page, key) : null;
    await check(m + "-first-edit-stored-with-room", async () => ({ ok: !!s1 && spec.after(s1, 1), detail: key ? `key ${clean(key).slice(0, 70)}` : "no key" }));
    if (!s1) throw new Error("the first edit was not stored; nothing to walk");
    const before = await snapshot(page), textBefore = await page.evaluate(() => document.body.innerText);
    const full = await fillFull(page);
    await check(m + "-storage-really-full", async () => ({ ok: full.probe === "QuotaExceededError" && !full.anySlackLeft, detail: `probe write: ${full.probe}; chunks ${full.chunks}` }));
    try { await spec.edit(page, 2); } catch (e) { obs.editThrew = clean(e instanceof Error ? e.message : e).slice(0, 200); }
    await pause(page, 1500);
    if (NO_GROW.has(m)) {
      const rawNow = key ? await rawOf(page, key) : null;
      obs.noGrow = true; obs.edit2StoredWhileFull = !!rawNow && rawNow !== s1;
      evidence.noGrow = [...(evidence.noGrow ?? []), { viewport: vp.name, module: m, edit2StoredWhileFull: obs.edit2StoredWhileFull, why: "edit 2 does not grow the stored record: a browser with no room left accepts a rewrite of the same size" }];
      console.log("   (no refusal to walk: edit 2 does not grow the record; stored while full: " + obs.edit2StoredWhileFull + ")");
      return;
    }
    const textAfter = await page.evaluate(() => document.body.innerText), added = delta(textBefore, textAfter), joined = added.join(" | ");
    obs.sentence = clean(joined).slice(0, 600); obs.raw = RAW.test(joined); obs.plain = PLAIN.test(joined); obs.namesTheFullStorage = PLAIN.test(joined);
    await check(m + "-says-it-was-not-saved", async () => ({ ok: NOT_SAVED.test(joined), detail: clean(joined).slice(0, 300) || "no new text on the page" }));
    await check(m + "-no-raw-exception-text", async () => ({ ok: !RAW.test(textAfter) || RAW.test(textBefore) ? !RAW.test(joined) : false, detail: RAW.test(joined) ? clean(joined.match(new RegExp(".{0,60}(" + RAW.source + ").{0,80}", "i"))?.[0] ?? "") : "" }));
    const after = await snapshot(page), d = diffSnapshots(before, after);
    obs.recordsChanged = d;
    await check(m + "-every-record-byte-for-byte-unchanged", async () => ({ ok: !d.changed.length && !d.added.length && !d.removed.length, detail: JSON.stringify(d).slice(0, 240) }));
    if (spec.typedKept) await check(m + "-typed-work-kept", async () => ({ ok: await spec.typedKept(page) }));
    await revealText(page, PLAIN).catch(() => {});
    await shot(page, "01-refused.png", "after the refused edit with the browser's storage full");
    await freeAll(page);
    try { await (spec.retry ?? ((p) => spec.edit(p, 2)))(page); } catch (e) { obs.retryThrew = clean(e instanceof Error ? e.message : e).slice(0, 200); }
    await pause(page, 1200);
    key = await resolveKey(page, spec, id);
    let s2 = key ? await rawOf(page, key) : null;
    const t1 = Date.now(); while (Date.now() - t1 < 8000 && !(s2 && spec.after(s2, 2))) { await pause(page, 400); s2 = key ? await rawOf(page, key) : null; }
    obs.retryStored = !!s2 && spec.after(s2, 2);
    await check(m + "-retry-stores-it-once-space-is-free", async () => ({ ok: obs.retryStored, detail: s2 ? (obs.retryStored ? "edit 2 is stored" : "stored bytes do not hold edit 2") : "no record" }));
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); await pause(page, 2500);
    const s3 = key ? await rawOf(page, key) : null;
    await check(m + "-survives-reload", async () => ({ ok: !!s3 && spec.after(s3, 2), detail: s3 ? "" : "no record after reload" }));
  } catch (e) {
    const detail = clean(e instanceof Error ? e.message : e).slice(0, 400);
    checks.push({ viewport: vp.name, module: m, name: m + "-run-aborted", ok: false, known: false, detail }); console.log("   FAIL " + m + "-run-aborted :: " + detail.slice(0, 260));
  } finally {
    evidence.observations.push(obs);
    evidence.browserErrors.push(...errors.map((e) => vp.name + " " + m + " " + clean(e)));
    await context.close();
  }
}

/** The nearly-full case on the project record: KNOWN-GAP, observed and recorded, never a pass. */
async function nearlyFull(browser, vp, freeChars) {
  const spec = specs["project-record"], errors = [], tag = "nearly-full-" + freeChars;
  const { context, page } = await newPage(browser, vp, errors);
  const row = { viewport: vp.name, freeChars, tag };
  try {
    current = { viewport: vp.name, module: tag };
    await boot(page); await ready(page); await pause(page, 2500);
    await spec.prelude(page); await spec.open(page);
    const id = await jobIdOf(page);
    await spec.edit(page, 1);
    let s1 = null; const t0 = Date.now(); while (Date.now() - t0 < 20_000) { s1 = await rawOf(page, JOB_KEY); if (s1 && spec.after(s1, 1)) break; await pause(page, 300); }
    const before = await snapshot(page), textBefore = await page.evaluate(() => document.body.innerText);
    const fill = await fillLeaving(page, freeChars); row.measuredFree = fill.free;
    try { await spec.edit(page, 2); } catch (e) { row.editThrew = clean(e instanceof Error ? e.message : e).slice(0, 200); }
    await pause(page, 1800);
    const textAfter = await page.evaluate(() => document.body.innerText), added = delta(textBefore, textAfter).join(" | ");
    row.sentence = clean(added).slice(0, 500); row.plain = PLAIN.test(added); row.raw = RAW.test(added);
    const mid = await snapshot(page), d = diffSnapshots(before, mid);
    row.previousRecordUnchanged = (await rawOf(page, JOB_KEY)) === s1;
    row.recordsChanged = d;
    row.journalKeysLeft = await page.evaluate(() => Object.keys(localStorage).filter((k) => /recovery-journal|journal/i.test(k)));
    row.chip = clean((textAfter.match(/Not saved[^\n]*|Save needs attention[^\n]*|Saved on this device/g) ?? []).join(" / "));
    await shot(page, "01-nearly-full-refused.png", "the project record refused with " + freeChars + " characters free");
    await freeAll(page);
    const retry = page.getByRole("button", { name: /Retry saving project/ });
    row.retryButtonShown = (await retry.count()) > 0;
    if (row.retryButtonShown) { await retry.first().click(); await pause(page, 2000); } else { try { await spec.edit(page, 2); } catch { /* noted below */ } await pause(page, 1500); }
    const textRetry = await page.evaluate(() => document.body.innerText);
    row.inFlightMessage = /journalled save is already in flight/i.test(textRetry);
    const s2 = await rawOf(page, JOB_KEY);
    row.retryStored = !!s2 && spec.after(s2, 2);
    await shot(page, "02-after-space-freed-retry.png", "after the space was freed and Retry saving project (or the same click) was pressed");
    await page.reload({ waitUntil: "domcontentloaded" });
    try { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 20_000 }); row.afterReloadReady = true; } catch { row.afterReloadReady = false; }
    await pause(page, 2000);
    row.afterReloadPageText = clean((await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ")).slice(0, 400);
    await shot(page, "03-after-reload.png", "the page after a reload with the in-flight journal entry still stored");
    const s3 = await rawOf(page, JOB_KEY);
    row.afterReloadHasEdit2 = !!s3 && spec.after(s3, 2);
    row.afterReloadText = clean(((await page.evaluate(() => document.body.innerText)).match(/Project changes[^\n]*|journal[^\n]*|rolled back[^\n]*|recovered[^\n]*/gi) ?? []).join(" / ")).slice(0, 300);
    // The rows below are the KNOWN-GAP: recorded, never counted as a pass or a failure of this run. They would hold once the recovery-journal fix lands.
    await check(tag + "-previous-record-unchanged", async () => ({ ok: row.previousRecordUnchanged }), { known: true });
    await check(tag + "-says-it-was-not-saved", async () => ({ ok: NOT_SAVED.test(added), detail: row.sentence.slice(0, 200) }), { known: true });
    await check(tag + "-retry-stores-it-once-space-is-free", async () => ({ ok: row.retryStored, detail: row.inFlightMessage ? "Retry answers: a journalled save is already in flight" : "" }), { known: true });
    await check(tag + "-app-opens-after-reload", async () => ({ ok: row.afterReloadReady === true, detail: row.afterReloadReady ? "" : row.afterReloadPageText.slice(0, 200) }), { known: true });
    await check(tag + "-edit-survives-reload", async () => ({ ok: row.afterReloadHasEdit2 }), { known: true });
    evidence.knownGaps.push(row);
  } catch (e) {
    row.aborted = clean(e instanceof Error ? e.message : e).slice(0, 300); evidence.knownGaps.push(row); console.log("   KNOWN-GAP row aborted :: " + row.aborted);
  } finally { evidence.browserErrors.push(...errors.map((e) => vp.name + " " + tag + " " + clean(e))); await context.close(); }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
let browser = null;
try {
  if (expectRed) {
    const spec = BREAKS[expectRed]; assert.ok(spec, "unknown --expect-red layer " + expectRed);
    assert.equal(evidence.source.changes, "", "refusing to start: src has uncommitted changes before the break:\n" + evidence.source.changes);
    assert.equal(evidence.source.changesOutsideFolder, "", "refusing to start: the working tree has changes outside this folder:\n" + evidence.source.changesOutsideFolder);
    assert.equal(await waitServedGuard(spec.file, spec.token, true), true, "before the break the dev server serves the guard");
    applyBreak(expectRed); servedBefore = true;
    evidence.break.servedWithBreak = await waitServedGuard(spec.file, spec.token, false);
    assert.ok(evidence.break.servedWithBreak, "the dev server must serve the module without its guard");
  }
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const modules = expectRed ? selected.filter((m) => BREAKS[expectRed].only.includes(m)) : selected;
  for (const vp of viewports) {
    console.log("[" + vp.name + "]");
    for (const m of modules) { console.log(" " + m); await quotaRun(browser, vp, m); }
    if (!expectRed && (!onlyModules || onlyModules.includes("nearly-full"))) for (const k of [300, 600, 1500, 3000, 6000]) { console.log(" nearly-full " + k); await nearlyFull(browser, vp, k); }
  }
  evidence.checks = checks;
  const failed = checks.filter((c) => !c.ok && !c.known);
  if (expectRed) {
    const redSet = BREAKS[expectRed].red;
    evidence.redSummary = { expected: redSet };
    for (const vp of viewports) {
      const here = failed.filter((c) => c.viewport === vp.name).map((c) => c.name).sort();
      evidence.redSummary[vp.name] = here;
      assert.deepEqual(here, [...redSet].sort(), "at " + vp.name + " exactly the layer's checks must fail with the break in; failed: " + here.join(", "));
    }
    evidence.result = "EXPECTED-RED-CONFIRMED";
  } else if (observe || look) {
    evidence.result = (look ? "LOOK-ONLY: " : "OBSERVED: ") + failed.length + " check(s) not satisfied (none counted)";
  } else {
    evidence.result = failed.length ? "FAIL" : "PASS";
    assert.deepEqual(failed.map((c) => c.viewport + " " + c.module + " " + c.name + " " + c.detail), [], "every check passes");
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser console or page errors");
} catch (error) {
  evidence.result = expectRed ? "EXPECTED-RED-NOT-CONFIRMED" : "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { /* closed */ }
  restoreBreak();
  if (servedBefore) evidence.restore = { ...evidence.restore, servedRestored: await waitServedGuard(BREAKS[expectRed].file, BREAKS[expectRed].token, true) };
  evidence.sourceAfter = sourceState();
  evidence.checks = checks;
  evidence.checkTotals = Object.fromEntries(viewports.map((vp) => [vp.name, { total: checks.filter((c) => c.viewport === vp.name && !c.known).length, passed: checks.filter((c) => c.viewport === vp.name && !c.known && c.ok).length, knownGapRows: checks.filter((c) => c.viewport === vp.name && c.known).length }]));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName + ".json"), JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7F]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
  console.log(evidence.result + " (" + outName + ".json)");
}
