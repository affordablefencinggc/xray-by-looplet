// B-02 "Automatic save feedback": "Saved appears only after durable storage succeeds."  (wk-b02, 2026-11-06)
//
// One journey for the PROJECT RECORD (the header chip and the Project dialog's own status line), read by an independent reader:
//   - a recorder in the page samples, on every DOM change of the chip and on a 20 ms tick, (a) what the chip and the dialog status say, (b) the bytes in localStorage
//     (parsed here, not by the app) and (c) the open project in memory. Whenever the chip or the status says "saved", the stored revision, name and takeoff items must equal
//     the open project's. The expected values of every edit come from what this script typed, not from any summary the app prints.
//   - cases: aligned (ordinary edits, empty/blank/200-character/markup names, repeat, reload), full (real full storage), drop (a write silently dropped by the browser),
//     dropreload (the same, then the window is reloaded), droprename, slack (almost full: the journal fits, the record does not), slackfits, window (another window writes
//     a newer record), scope (a price book refused while the header is read: the header boundary, an observation).
//   - edits are made with real clicks and typed keys; page.evaluate only READS state and sets up the failure (fills storage, drops one key's writes, writes as another window).
//
//   node b02-saved-after-storage.mjs <base url> [--tag=<label>] [--only=a,b] [--viewport=desktop|tablet]
//   node b02-saved-after-storage.mjs <base url> --expect-red=<variant>          one deliberate one-line break of the source, both sizes, then restored byte for byte
//   node b02-saved-after-storage.mjs <base url> --look=<folder> --sizes=390x844,820x1180   look-only: aligned and full at other sizes, captures kept outside the repository
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { RAW, clean, fillLocal, freeLocal, newContext, openPage, squash } from "../../2026-11-05-b13-indexeddb-full/browser/lib.mjs";

const browserDir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(browserDir);
const repoRoot = join(packageDir, "..", "..", "..");
const FOLDER = "proof/growth/2026-11-06-b02-save-feedback";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const argv = process.argv.slice(2);
const arg = (name) => (argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const variantName = arg("expect-red") || (argv.includes("--expect-red") ? "writer-readback" : "");
const tag = arg("tag") || "green";
const only = arg("only").split(",").filter(Boolean);
const vpOnly = arg("viewport");
const lookDir = arg("look");
const unfixedJournal = argv.includes("--unfixed-journal");   // run the journey against the journal source as it was before the fix (commit b16dee271), restored byte for byte afterwards
const sizesArg = arg("sizes");
const label = variantName ? `expect-red-${variantName}` : lookDir ? "look" : tag;
const JOB_KEY = "xray:fencing-job:v2";
const JOURNAL_KEY = "xray.recovery-journal/v1";
const BEFORE_KEY = "xray.recovery-journal-before/v1";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic storage source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const FULL_WORDS = "This browser's storage is full";
const PRICE_CSV = "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv";

const allViewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const viewports = (sizesArg
  ? sizesArg.split(",").map((s) => { const [width, height] = s.split("x").map(Number); return { name: `look-${width}x${height}`, width, height }; })
  : allViewports).filter((vp) => !vpOnly || vp.name.startsWith(vpOnly));

// ---------------------------------------------------------------------------------------------------------------------------------
// The deliberate breaks: ONE single-line anchor each (asserted to occur exactly once), restored byte for byte. `expect` is declared before any run, from reading the code.
// ---------------------------------------------------------------------------------------------------------------------------------
const VARIANTS = {
  // Layer: the journal's own read-back (the fix). A dropped record write is no longer noticed inside stageJournalledWrite; persistence.ts still notices it, but the entry stays in flight.
  "journal-readback": {
    what: "src/studio/persistence/recoveryJournal.ts: the read-back inside stageJournalledWrite is skipped",
    edits: [{ file: "src/studio/persistence/recoveryJournal.ts", find: "  if (landed !== input.next) {", replace: "  globalThis.B02_BREAK = true; if (false && landed !== input.next) {", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the journal's undo of a refused step (the fix). A refused before-image leaves the in-flight entry behind again.
  "journal-undo": {
    what: "src/studio/persistence/recoveryJournal.ts: a refused step is no longer undone",
    edits: [{ file: "src/studio/persistence/recoveryJournal.ts", find: "    if (unchanged) undoStaging(input.storage, wrote, earlier);", replace: "    globalThis.B02_BREAK = true; if (false && unchanged) undoStaging(input.storage, wrote, earlier);", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the journal's commit rollback (the fix). A refused commit leaves the new record and the in-flight entry.
  "journal-commit-rollback": {
    what: "src/studio/persistence/recoveryJournal.ts: a refused commit is no longer played back",
    edits: [{ file: "src/studio/persistence/recoveryJournal.ts", find: "    try { recoverStoredJournal(storage); } catch { /* best effort */ }", replace: "    globalThis.B02_BREAK = true; /* rollback removed */", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the project writer's read-back. A write the browser dropped is no longer noticed.
  "writer-readback": {
    what: "src/studio/persistence.ts: the read-back after the write is skipped",
    edits: [{ file: "src/studio/persistence.ts", find: "    if (storage.getItem(FENCING_JOB_STORAGE_KEY) !== serialized)", replace: "    globalThis.B02_BREAK = true; if (false && storage.getItem(FENCING_JOB_STORAGE_KEY) !== serialized)", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the project writer's failure. A refused write (quota) is reported as done.
  "writer-quota-swallowed": {
    what: "src/studio/persistence.ts: a refused write is reported as saved",
    edits: [{ file: "src/studio/persistence.ts", find: "    return { ok: false, error: `Could not save the project: ${messageOf(error)}` };", replace: "    globalThis.B02_BREAK = true; return { ok: true, error: null, raw: null };", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the store's bookkeeping. A failed write still records the revision as the last saved one.
  "store-marks-saved": {
    what: "src/studio/store.ts: a failed project write records the revision as saved",
    edits: [{ file: "src/studio/store.ts", find: "      set({ persistenceError: result.error });", replace: "      globalThis.B02_BREAK = true; set({ persistenceError: null, lastSavedJobRevision: state.job.revision });", marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the chip's rule. A recorded failure no longer turns the chip to Not saved.
  "chip-ignores-error": {
    what: "src/studio/projectIdentity.ts: the chip ignores a recorded project failure",
    edits: [{ file: "src/studio/projectIdentity.ts", find: '  if (error) return { state: "error", label: "Not saved: needs attention"', replace: '  if (globalThis.B02_BREAK = true && false) return { state: "error", label: "Not saved: needs attention"', marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the Project dialog's own status line (a second derivation of the same fact).
  "dialog-status": {
    what: "src/studio/ProjectDetails.tsx: the Project dialog's status line says saved whenever the project is loaded",
    edits: [{ file: "src/studio/ProjectDetails.tsx", find: '    <p role="status" data-project-record-save={hydrated && !persistenceError && savedRevision === job.revision ? "saved" : "unconfirmed"}>', replace: '    <p role="status" data-project-record-save={(globalThis.B02_BREAK = true) && hydrated ? "saved" : "unconfirmed"}>', marker: "B02_BREAK" }],
    expect: [],
  },
  // Layer: the screen. The failure is recorded and then not put in front of the person (no sentence, no Retry button).
  "banner-hidden": {
    what: "src/studio/ProjectRecoveryNotice.tsx: the save-failure notice is never drawn",
    edits: [{ file: "src/studio/ProjectRecoveryNotice.tsx", find: "  if (!error) return null;", replace: "  if (!error || (globalThis.B02_BREAK = true)) return null;", marker: "B02_BREAK" }],
    expect: [],
  },
};
const PREDICTED = {};
try { Object.assign(PREDICTED, JSON.parse(readFileSync(join(browserDir, "predicted-red.json"), "utf8"))); } catch { /* declared in predicted-red.json before the red runs */ }
for (const [name, ids] of Object.entries(PREDICTED)) if (VARIANTS[name]) VARIANTS[name].expect = ids;
if (variantName && !(variantName in PREDICTED)) throw new Error(`no declared prediction for ${variantName} in predicted-red.json`);

// ---------------------------------------------------------------------------------------------------------------------------------
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const MINE = ["proof/growth/2026-11-06-b02-save-feedback", "proof/growth/2026-11-06-b03-save-as-duplicate", "proof/growth/2026-11-06-b02-journal-ripple"];
const outsideChanges = () => git(["status", "--porcelain", "--", ".", ...MINE.map((m) => `:(exclude)${m}`)]) ?? "";
const SOURCE_PATHS = ["src/studio/persistence.ts", "src/studio/persistence/recoveryJournal.ts", "src/studio/store.ts", "src/studio/projectIdentity.ts", "src/studio/saveChip.ts", "src/studio/ProjectDetails.tsx", "src/studio/ProjectRecoveryNotice.tsx", "src/lib/storageErrors.ts"];
const evidence = {
  schema: "xray.b02.saved-after-storage/v1", mode: variantName ? "expect-red" : lookDir ? "look" : "green", variant: variantName || null, tag, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b02-saved-after-storage.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges(), codeChanges: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const resultPath = join(browserDir, `${label}.json`);
const shotRoot = lookDir ? (isAbsolute(lookDir) ? lookDir : join(packageDir, lookDir)) : join(packageDir, `runs-${label}`);
rmSync(shotRoot, { recursive: true, force: true });

// ---------------------------------------------------------------------------------------------------------------------------------
// Readers (independent of the app's own summaries): the stored bytes are read and parsed here.
// ---------------------------------------------------------------------------------------------------------------------------------
const readJob = (page) => page.evaluate((k) => {
  const raw = localStorage.getItem(k);
  if (raw === null) return null;
  try { const j = JSON.parse(raw); return { raw, revision: j.revision, name: j.name, items: (j.takeoffItems || []).map((i) => i.name) }; } catch { return { raw, bad: true }; }
}, JOB_KEY);
const readJournal = (page) => page.evaluate(([jk, bk]) => {
  const raw = localStorage.getItem(jk), before = localStorage.getItem(bk);
  let inFlight = null, entries = null;
  if (raw !== null) { try { const j = JSON.parse(raw); entries = j.entries.length; inFlight = j.entries.filter((e) => e.committedAt === null).length; } catch { inFlight = -1; } }
  return { raw, before, entries, inFlight };
}, [JOURNAL_KEY, BEFORE_KEY]);
const allKeys = (page) => page.evaluate(() => { const out = {}; for (const k of Object.keys(localStorage)) if (!k.startsWith("xray-proof-filler-") && !/^[a-p]$/.test(k)) out[k] = localStorage.getItem(k); return out; });
const hashes = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sha(v)]));
const keyDiff = (before, after) => { const out = []; for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) { if (!(k in after)) out.push(`removed ${k}`); else if (!(k in before)) out.push(`added ${k}`); else if (before[k] !== after[k]) out.push(`changed ${k}`); } return out; };
const readChip = (page) => page.evaluate(() => { const c = document.querySelector(".save-chip"); return c ? { state: c.getAttribute("data-save-state"), label: c.textContent.trim(), title: c.title } : null; });
const bannerText = (page) => page.evaluate(() => Array.from(document.querySelectorAll("[data-project-save], [data-project-recovery]")).map((e) => e.innerText).join(" | ")).then(squash);
const headerBox = (page) => page.evaluate(() => {
  const h = document.querySelector(".studio-header").getBoundingClientRect(), c = document.querySelector(".save-chip").getBoundingClientRect(), a = document.querySelector(".studio-header-actions").getBoundingClientRect();
  return { height: Math.round(h.height), chipRight: Math.round(c.right), chipInside: c.top >= h.top - 1 && c.bottom <= h.bottom + 1, actionsInside: a.top >= h.top - 1 && a.bottom <= h.bottom + 1, vw: innerWidth, noSideScroll: document.documentElement.scrollWidth <= innerWidth };
});
async function installRecorder(page) {
  await page.evaluate(async (KEY) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const rec = (window.__rec = { n: 0, byChip: {}, savedSamples: 0, savedAligned: 0, dialogSaved: 0, violations: [], log: [], last: "", firstErrorAt: null });
    const take = (why) => {
      const chipEl = document.querySelector(".save-chip"), pdEl = document.querySelector("[data-project-record-save]");
      const s = useStudio.getState();
      let stored = null;
      try { const raw = localStorage.getItem(KEY); if (raw !== null) { const j = JSON.parse(raw); stored = { revision: j.revision, name: j.name, items: (j.takeoffItems || []).map((i) => i.name) }; } } catch { stored = { revision: -1, name: "", items: [] }; }
      const mem = { revision: s.job.revision, name: s.job.name, items: (s.job.takeoffItems || []).map((i) => i.name) };
      const chip = chipEl ? chipEl.getAttribute("data-save-state") : null, pd = pdEl ? pdEl.getAttribute("data-project-record-save") : null;
      const same = !!stored && stored.revision === mem.revision && stored.name === mem.name && JSON.stringify(stored.items) === JSON.stringify(mem.items);
      rec.n += 1; rec.byChip[chip] = (rec.byChip[chip] || 0) + 1;
      if (chip === "error" && rec.firstErrorAt === null) rec.firstErrorAt = performance.now();
      if (chip === "saved") { rec.savedSamples += 1; if (same) rec.savedAligned += 1; else if (rec.violations.length < 12) rec.violations.push({ who: "chip", why, t: performance.now(), mem, stored }); }
      if (pd === "saved") { rec.dialogSaved += 1; if (!same && rec.violations.length < 12) rec.violations.push({ who: "dialog", why, t: performance.now(), mem, stored }); }
      const key = `${chip}|${pd}|${mem.revision}|${stored ? stored.revision : null}|${same}`;
      if (key !== rec.last) { rec.last = key; if (rec.log.length < 200) rec.log.push([Math.round(performance.now()), why, chip, pd, mem.revision, stored ? stored.revision : null, same]); }
    };
    new MutationObserver(() => take("dom")).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-save-state", "data-project-record-save", "data-project-save"] });
    window.__recTimer = setInterval(() => take("tick"), 20);
    take("start");
  }, JOB_KEY);
}
const collect = (page) => page.evaluate(() => { const r = window.__rec; if (!r) return null; clearInterval(window.__recTimer); return { n: r.n, byChip: r.byChip, savedSamples: r.savedSamples, savedAligned: r.savedAligned, dialogSaved: r.dialogSaved, violations: r.violations, log: r.log, firstErrorAt: r.firstErrorAt }; });

async function typeInto(page, locator, text) { await locator.click(); await page.keyboard.press("Control+A"); if (text === "") await page.keyboard.press("Backspace"); else await page.keyboard.type(text); }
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
  await page.waitForTimeout(900);
}
async function openDialog(page) { await page.locator("button.project-menu-trigger").click(); await page.locator('section[aria-label="Current project"]').waitFor(); }
async function closeDialog(page) { await page.getByRole("button", { name: "Close Project", exact: true }).click(); await page.locator('section[aria-label="Current project"]').waitFor({ state: "detached" }); }
async function dialogStatus(page) {
  await openDialog(page);
  const el = page.locator("[data-project-record-save]");
  const out = { state: await el.getAttribute("data-project-record-save"), text: squash(await el.innerText()) };
  await closeDialog(page);
  return out;
}
async function reload(page) {
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2500);
}
const dropWrites = (page) => page.evaluate((k) => { const o = Storage.prototype.setItem; window.__drop = true; window.__dropped = 0; Storage.prototype.setItem = function (key, value) { if (key === k && window.__drop) { window.__dropped += 1; return; } return o.call(this, key, value); }; }, JOB_KEY);
const stopDropping = (page) => page.evaluate(() => { window.__drop = false; });
const shrinkFiller = (page, k) => page.evaluate((n) => { const key = "xray-proof-filler-0"; const v = localStorage.getItem(key); localStorage.setItem(key, v.slice(0, v.length - n)); }, k);

// ---------------------------------------------------------------------------------------------------------------------------------
// The cases
// ---------------------------------------------------------------------------------------------------------------------------------
const LONG250 = "0123456789".repeat(25);
const MARKUP = '<i>y</i> & "z"';
const cases = [];
const caseOf = (id, title, fn) => cases.push({ id, title, fn });

caseOf("aligned", "ordinary edits, odd names, repeat, reload: the chip and the stored bytes agree at every sample", async (t) => {
  const { page, check, note, shot } = t;
  await installRecorder(page);
  const header0 = await headerBox(page);
  await toTakeoff(page);
  check("aligned-start-saved", `chip after opening a drawing: ${JSON.stringify(await readChip(page))}`, (await readChip(page)).state === "saved");
  const typed = ["Item A", "Item B", "L".repeat(140), '<b>x</b> & "q"'];
  for (let i = 0; i < typed.length; i += 1) {
    await addItem(page, typed[i]);
    const expected = typed[i].slice(0, 120), job = await readJob(page), chip = await readChip(page);
    check(`item-stored-${i + 1}`, `typed ${typed[i].length} chars, expected stored ${expected.length} chars; stored items ${job.items.length}; chip ${chip.state}`, job.items.includes(expected) && chip.state === "saved");
  }
  const literal = await page.evaluate(() => ({ text: document.body.innerText.includes('<b>x</b> & "q"'), injected: Array.from(document.querySelectorAll("b")).some((b) => b.textContent === "x") }));
  check("item-markup-literal", `markup name shown as text: ${literal.text}; injected element: ${literal.injected}`, literal.text && !literal.injected);
  await shot(page, "01-after-items", "four items added, header says Saved on this device");
  // the project name through the Project dialog
  await page.locator("button.project-name").click();
  const input = page.getByRole("textbox", { name: "Project name" }), save = page.getByRole("button", { name: "Save project name" });
  await input.waitFor();
  const rev0 = (await readJob(page)).revision;
  await typeInto(page, input, "");
  check("name-empty-blocked", `Save project name disabled for an empty name: ${await save.isDisabled()}`, await save.isDisabled());
  await typeInto(page, input, "   ");
  check("name-blank-blocked", `Save project name disabled for a blank name: ${await save.isDisabled()}`, await save.isDisabled());
  check("name-blocked-nothing-written", `stored revision still ${rev0}`, (await readJob(page)).revision === rev0);
  await typeInto(page, input, LONG250);
  const held = await input.inputValue();
  await save.click();
  await page.waitForTimeout(600);
  const msg = squash(await page.locator('section[aria-label="Current project"]').innerText());
  await closeDialog(page);
  let job = await readJob(page), chip = await readChip(page);
  check("name-200-stored", `typed 250 chars, field held ${held.length}; stored name ${job.name.length} chars equal to the first 200 typed: ${job.name === LONG250.slice(0, 200)}; chip ${chip.state}`, held === LONG250.slice(0, 200) && job.name === LONG250.slice(0, 200) && chip.state === "saved" && /Project name saved on this device/.test(msg));
  const box = await headerBox(page);
  check("header-chip-visible", `chip right edge ${box.chipRight} of ${box.vw}, inside the header ${box.chipInside}, header actions inside ${box.actionsInside}, no sideways scroll ${box.noSideScroll}`, box.chipInside && box.actionsInside && box.chipRight <= box.vw && box.noSideScroll);
  note("observe-header-height", `OBSERVATION: with a 200-character name the header is ${box.height}px tall (${header0.height}px at the first look), at ${box.vw} px wide`, true);
  await shot(page, "02-name-200", "a 200-character project name: the header stays one row and says Saved on this device");
  await page.locator("button.project-name").click();
  await typeInto(page, page.getByRole("textbox", { name: "Project name" }), MARKUP);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(600);
  await closeDialog(page);
  job = await readJob(page);
  const mk = await page.evaluate(() => ({ text: document.querySelector("button.project-name span").textContent, injected: !!document.querySelector(".studio-header i, button.project-name i") }));
  check("name-markup-literal", `stored name ${JSON.stringify(job.name)}; header shows ${JSON.stringify(mk.text)}; injected element ${mk.injected}`, job.name === MARKUP && mk.text === MARKUP && !mk.injected);
  // the same name again
  const revBefore = job.revision;
  await page.locator("button.project-name").click();
  await typeInto(page, page.getByRole("textbox", { name: "Project name" }), MARKUP);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(600);
  const status = await dialogStatusInOpen(page);
  await closeDialog(page);
  job = await readJob(page); chip = await readChip(page);
  note("name-repeat-consistent", `same name saved again: stored revision ${revBefore} -> ${job.revision}; chip ${chip.state}; status ${status.state}`, chip.state === "saved" && status.state === "saved" && job.name === MARKUP);
  const rec = await collect(page);
  check("recorder-aligned", `${rec.n} samples, chip saved in ${rec.savedSamples}, dialog saved in ${rec.dialogSaved}, violations ${rec.violations.length}`, rec.violations.length === 0);
  check("recorder-saw-saved", `chip saved samples ${rec.savedSamples} (aligned ${rec.savedAligned})`, rec.savedSamples >= 20 && rec.savedAligned === rec.savedSamples);
  t.caseRun.recorder = { n: rec.n, byChip: rec.byChip, savedSamples: rec.savedSamples, dialogSaved: rec.dialogSaved, violations: rec.violations, transitions: rec.log.slice(0, 60) };
  // reload
  const before = await readJob(page);
  await reload(page);
  await installRecorder(page);
  const after = await readJob(page), chip2 = await readChip(page);
  const mem = await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState().job; return { revision: s.revision, name: s.name, items: (s.takeoffItems || []).map((i) => i.name) }; });
  check("reload-stored-unchanged", `stored bytes after reload equal before: ${before.raw === after.raw}`, before.raw === after.raw);
  check("reload-chip-saved", `chip after reload ${chip2.state}`, chip2.state === "saved");
  check("reload-memory-equals-stored", `open project revision ${mem.revision} items ${mem.items.length} name ok ${mem.name === after.name}`, mem.revision === after.revision && mem.name === after.name && JSON.stringify(mem.items) === JSON.stringify(after.items));
  await page.waitForTimeout(500);
  const rec2 = await collect(page);
  check("reload-recorder-aligned", `after reload ${rec2.n} samples, violations ${rec2.violations.length}`, rec2.violations.length === 0);
});
async function dialogStatusInOpen(page) {
  const el = page.locator("[data-project-record-save]");
  return { state: await el.getAttribute("data-project-record-save"), text: squash(await el.innerText()) };
}

caseOf("full", "real full storage: refused in words, stored bytes untouched, the typed edits kept, Retry stores them", async (t) => {
  const { page, check, note, shot } = t;
  await installRecorder(page);
  await toTakeoff(page);
  await addItem(page, "Before full");
  await page.waitForTimeout(1500);
  const baseline = await allKeys(page), baseJob = await readJob(page);
  const filled = await fillLocal(page);
  await addItem(page, "Typed while full");
  await page.waitForTimeout(1200);
  const chip = await readChip(page), banner = await bannerText(page);
  check("full-precondition", `storage filled: ${filled.chunks} chunks, slack left ${filled.anySlackLeft}`, filled.anySlackLeft === false);
  check("full-chip-error", `chip ${JSON.stringify(chip)}`, chip.state === "error" && chip.label === "Not saved: needs attention");
  check("full-banner-words", `banner: ${banner.slice(0, 200)}`, banner.includes(FULL_WORDS) && /Retry saving project/.test(banner));
  note("observe-full-banner-detail", `OBSERVATION (B-13 defect D2, not B-02): the project banner appends the browser's own detail after the plain sentence: ${RAW.test(banner)}`, true);
  const keys = await allKeys(page), diff = keyDiff(baseline, keys);
  check("full-all-keys-unchanged", `every stored record (${Object.keys(baseline).length}) byte for byte as before; differences: ${diff.join(", ") || "none"}`, diff.length === 0);
  const kept = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.map((i) => i.name));
  check("full-edit-kept", `open project holds ${kept.join(", ")}`, kept.includes("Typed while full"));
  const dlg = await dialogStatus(page);
  check("full-dialog-unconfirmed", `dialog status ${dlg.state}: ${dlg.text}`, dlg.state === "unconfirmed" && /not confirmed/.test(dlg.text));
  await shot(page, "03-full-refused", "storage full: header says Not saved: needs attention, the notice says why and offers Retry saving project");
  await addItem(page, "Second typed while full");
  const j2 = await readJob(page);
  check("full-second-edit-refused", `stored items still ${j2.items.join(", ")}`, JSON.stringify(j2.items) === JSON.stringify(baseJob.items) && (await readChip(page)).state === "error");
  const mid = await collect(page);
  check("full-recorder-aligned", `${mid.n} samples, violations ${mid.violations.length}`, mid.violations.length === 0);
  check("full-recorder-saw-error", `chip samples ${JSON.stringify(mid.byChip)}`, (mid.byChip.error || 0) >= 20);
  t.caseRun.recorder = { n: mid.n, byChip: mid.byChip, violations: mid.violations, transitions: mid.log.slice(0, 60) };
  await freeLocal(page);
  await installRecorder(page);
  await page.getByRole("button", { name: "Retry saving project" }).click();
  await page.waitForTimeout(900);
  const j3 = await readJob(page), chip3 = await readChip(page), dlg3 = await dialogStatus(page);
  check("full-retry-stores-both", `stored items ${j3.items.join(", ")}`, ["Before full", "Typed while full", "Second typed while full"].every((n) => j3.items.includes(n)));
  check("full-retry-chip-saved", `chip ${chip3.state}`, chip3.state === "saved");
  check("full-retry-dialog-saved", `dialog ${dlg3.state}: ${dlg3.text}`, dlg3.state === "saved" && dlg3.text.includes(`revision ${j3.revision}`));
  await shot(page, "04-full-retried", "space freed, Retry saving project pressed: header says Saved on this device and the dialog names the stored revision");
  await reload(page);
  const j4 = await readJob(page);
  check("full-reload-keeps-both", `after reload stored items ${j4.items.length}, chip ${(await readChip(page)).state}`, j4.raw === j3.raw && (await readChip(page)).state === "saved");
  const rec = await collect(page);
  if (rec) check("full-retry-recorder-aligned", `after Retry ${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
});

caseOf("drop", "the browser silently drops the record's write: never Saved, stored bytes untouched, journal put back, Retry stores it", async (t) => {
  const { page, check, shot } = t;
  await toTakeoff(page);
  await addItem(page, "Before drop");
  const baseJob = await readJob(page), baseJournal = await readJournal(page);
  await installRecorder(page);
  await dropWrites(page);
  await addItem(page, "Dropped item");
  const dropped = await page.evaluate(() => window.__dropped);
  const chip = await readChip(page), banner = await bannerText(page), job = await readJob(page), journal = await readJournal(page);
  check("drop-write-was-dropped", `writes to the record that the browser dropped: ${dropped}`, dropped >= 1);
  check("drop-chip-error", `chip ${JSON.stringify(chip)}`, chip.state === "error" && chip.label === "Not saved: needs attention");
  check("drop-banner-unverified", `banner: ${banner.slice(0, 220)}`, /could not be verified/.test(banner) && /Retry saving project/.test(banner));
  check("drop-stored-unchanged", `stored record equals the one before the edit: ${job.raw === baseJob.raw}`, job.raw === baseJob.raw);
  const kept = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.map((i) => i.name));
  check("drop-edit-kept", `open project holds ${kept.join(", ")}`, kept.includes("Dropped item"));
  check("drop-journal-restored", `journal exactly as before the attempt: ${journal.raw === baseJournal.raw}; in flight ${journal.inFlight}; before-image ${journal.before === null ? "absent" : "present"}`, journal.raw === baseJournal.raw && journal.before === baseJournal.before);
  await shot(page, "05-drop-refused", "a dropped write: header says Not saved: needs attention and the notice says the save could not be verified");
  await stopDropping(page);
  await page.getByRole("button", { name: "Retry saving project" }).click();
  await page.waitForTimeout(900);
  const j2 = await readJob(page), chip2 = await readChip(page), journal2 = await readJournal(page), banner2 = await bannerText(page);
  check("drop-retry-stores-it", `after Retry stored items ${j2.items.join(", ")}; banner ${banner2.slice(0, 160)}`, j2.items.includes("Dropped item"));
  check("drop-retry-chip-saved", `chip ${chip2.state}`, chip2.state === "saved");
  check("drop-retry-journal-committed", `entries ${journal2.entries}, in flight ${journal2.inFlight}, before-image ${journal2.before === null ? "absent" : "present"}`, journal2.inFlight === 0 && journal2.before === null);
  await shot(page, "06-drop-retried", "the browser writes again; Retry saving project stores the edit and the header says Saved on this device");
  const rec = await collect(page);
  check("drop-recorder-aligned", `${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
  t.caseRun.recorder = { n: rec.n, byChip: rec.byChip, violations: rec.violations, transitions: rec.log.slice(0, 60) };
});

caseOf("dropreload", "a dropped write, then the window is reloaded (the interrupted flow): the edit is not claimed, nothing is left in flight, the next edit saves", async (t) => {
  const { page, check } = t;
  await toTakeoff(page);
  await addItem(page, "Before drop");
  const baseJob = await readJob(page);
  await dropWrites(page);
  await addItem(page, "Lost on reload");
  check("dropreload-chip-error-first", `chip before the reload ${(await readChip(page)).state}`, (await readChip(page)).state === "error");
  await reload(page);
  await installRecorder(page);
  const chip = await readChip(page), job = await readJob(page), journal = await readJournal(page);
  const text = await page.evaluate(() => document.body.innerText);
  check("dropreload-stored-unchanged", `stored record equals the one before the edit: ${job.raw === baseJob.raw}`, job.raw === baseJob.raw);
  check("dropreload-chip-saved", `chip after reload ${chip.state} for revision ${job.revision}`, chip.state === "saved");
  check("dropreload-edit-not-claimed", `the lost edit appears nowhere on the screen: ${!text.includes("Lost on reload")}`, !text.includes("Lost on reload"));
  check("dropreload-no-in-flight", `journal in flight ${journal.inFlight}, before-image ${journal.before === null ? "absent" : "present"}`, journal.inFlight === 0 && journal.before === null);
  await toTakeoffAgain(page);
  await addItem(page, "After reload");
  const j2 = await readJob(page), chip2 = await readChip(page);
  check("dropreload-next-edit-saves", `stored items ${j2.items.join(", ")}; chip ${chip2.state}`, j2.items.includes("After reload") && chip2.state === "saved");
  const rec = await collect(page);
  check("dropreload-recorder-aligned", `${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
});
async function toTakeoffAgain(page) { await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(1500); }

caseOf("droprename", "a rename while the browser drops writes: no 'Project name saved', stored name unchanged", async (t) => {
  const { page, check } = t;
  await installRecorder(page);
  const baseJob = await readJob(page);
  await dropWrites(page);
  await page.locator("button.project-name").click();
  const input = page.getByRole("textbox", { name: "Project name" });
  await input.waitFor();
  await typeInto(page, input, "Name while dropped");
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(900);
  const dlgText = squash(await page.locator('section[aria-label="Current project"]').innerText());
  const job = await readJob(page);
  check("droprename-no-saved-message", `dialog says: ${dlgText.slice(0, 260)}`, !/Project name saved on this device/.test(dlgText));
  check("droprename-alert", `an alert names the problem: ${/could not be verified/.test(dlgText)}`, /could not be verified/.test(dlgText));
  check("droprename-stored-name-unchanged", `stored name ${JSON.stringify(job.name)} equals ${JSON.stringify(baseJob.name)}`, job.name === baseJob.name && job.raw === baseJob.raw);
  await closeDialog(page);
  check("droprename-chip-error", `chip ${(await readChip(page)).state}`, (await readChip(page)).state === "error");
  const rec = await collect(page);
  check("droprename-recorder-aligned", `${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
});


async function slackBody(t, K, prefix) {
  const { page, check, shot } = t;
  await installRecorder(page);
  await toTakeoff(page);
  await addItem(page, "Item A");
  const baseJob = await readJob(page), baseJournal = await readJournal(page);
  await fillLocal(page);
  await shrinkFiller(page, K);
  await addItem(page, "Item B");
  const chip = await readChip(page), banner = await bannerText(page), job = await readJob(page), journal = await readJournal(page);
  const stored = job.items.includes("Item B");
  if (prefix === "slackfits") {
    check("slackfits-saves", `${K} characters free: stored items ${job.items.join(", ")}`, stored);
    check("slackfits-chip-saved", `chip ${chip.state}`, chip.state === "saved");
    check("slackfits-journal-committed", `in flight ${journal.inFlight}, before-image ${journal.before === null ? "absent" : "present"}`, journal.inFlight === 0 && journal.before === null);
  } else {
    check("slack-precondition", `refused with the record unchanged: ${job.raw === baseJob.raw}; chip ${chip.state}`, job.raw === baseJob.raw && chip.state === "error");
    check("slack-chip-error", `chip ${JSON.stringify(chip)}`, chip.state === "error" && chip.label === "Not saved: needs attention");
    check("slack-banner-words", `banner: ${banner.slice(0, 200)}`, banner.includes(FULL_WORDS));
    check("slack-journal-restored", `journal exactly as before the attempt: ${journal.raw === baseJournal.raw}; in flight ${journal.inFlight}; before-image ${journal.before === null ? "absent" : "present"}`, journal.raw === baseJournal.raw && journal.before === baseJournal.before);
    await shot(page, "07-slack-refused", "almost full: refused in words, header says Not saved: needs attention");
    await freeLocal(page);
    await page.getByRole("button", { name: "Retry saving project" }).click();
    await page.waitForTimeout(900);
    const j2 = await readJob(page), chip2 = await readChip(page), banner2 = await bannerText(page), journal2 = await readJournal(page);
    check("slack-retry-stores-it", `after freeing space and Retry, stored items ${j2.items.join(", ")}; banner ${banner2.slice(0, 160)}`, j2.items.includes("Item B"));
    check("slack-retry-chip-saved", `chip ${chip2.state}`, chip2.state === "saved");
    check("slack-retry-journal-committed", `in flight ${journal2.inFlight}, before-image ${journal2.before === null ? "absent" : "present"}`, journal2.inFlight === 0 && journal2.before === null);
    await shot(page, "08-slack-retried", "space freed and Retry pressed (before the fix this shows the stuck notice: a journalled save is already in flight)");
  }
  const rec = await collect(page);
  check(`${prefix}-recorder-aligned`, `${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
  t.caseRun.recorder = { n: rec.n, byChip: rec.byChip, violations: rec.violations, transitions: rec.log.slice(0, 60) };
}
caseOf("slack", "storage almost full (about 1300 characters free: the journal fits, the record does not): refused, journal put back, Retry stores it", (t) => slackBody(t, 1300, "slack"));
caseOf("slackfits", "storage with 3500 characters free: the save fits and says Saved", (t) => slackBody(t, 3500, "slackfits"));

caseOf("slackcommit", "storage with just too little room for the commit (the journal entry grows by its commit time): the record is put back, the journal is as it was, Retry stores it", async (t) => {
  const { page, check, note, shot } = t;
  await installRecorder(page);
  await toTakeoff(page);
  await addItem(page, "Item A");
  await page.waitForTimeout(1500);
  const baseJob = await readJob(page), baseJournal = await readJournal(page);
  await fillLocal(page);
  const short = { [JOB_KEY]: "job", [JOURNAL_KEY]: "journal", [BEFORE_KEY]: "before" };
  await page.evaluate((names) => { const o = Storage.prototype.setItem; window.__sets = []; Storage.prototype.setItem = function (k, v) { const n = names[k]; try { o.call(this, k, v); if (n) window.__sets.push(n + " ok"); } catch (e) { if (n) window.__sets.push(n + " threw"); throw e; } }; }, short);
  const STEP = 16;
  let freed = 0;
  const give = async (n) => { freed += n; await page.evaluate((k) => { const key = "xray-proof-filler-0"; const v = localStorage.getItem(key); localStorage.setItem(key, v.slice(0, v.length - k)); }, n); };
  await give(1000);
  await addItem(page, "Item B");
  let last = null, attempts = 1, stuck = false, staleSeen = null;
  for (; attempts < 400; attempts += 1) {
    const chip = await readChip(page);
    if (chip.state === "saved") break;
    const banner = await bannerText(page);
    if (/already in flight/.test(banner)) { stuck = true; break; }
    // a refused commit that left the new record behind makes the next attempt's compare-and-swap call the person's own stored record "a newer revision from another window"
    if (/another window|newer revision/i.test(banner)) { stuck = true; staleSeen = banner; break; }
    last = { sets: await page.evaluate(() => { const s = window.__sets.slice(); window.__sets.length = 0; return s; }), job: await readJob(page), journal: await readJournal(page), banner, chip };
    await give(STEP);
    await page.getByRole("button", { name: "Retry saving project" }).click();
    await page.waitForTimeout(120);
  }
  const savedAt = await readChip(page);
  note("sc-search", `${attempts} attempts, ${freed} characters given back before the save fitted (stuck: ${stuck})`, true);
  check("sc-save-fitted-eventually", `chip after the search: ${savedAt.state}; stuck on an in-flight entry or a false stale notice: ${stuck}`, !stuck && savedAt.state === "saved");
  check("sc-last-refusal-was-the-commit", `setItem outcomes of the last refused attempt (the commit is refused, then playback puts the record back and the journal without the entry): ${last ? last.sets.join(", ") : "none seen"}`, !!last && last.sets.join(",") === "journal ok,before ok,job ok,journal threw,job ok,journal ok");
  check("sc-record-as-before", `the stored record equals the one before the attempt: ${!!last && last.job.raw === baseJob.raw}`, !!last && last.job.raw === baseJob.raw);
  check("sc-journal-as-before", `journal exactly as before: ${!!last && last.journal.raw === baseJournal.raw}; before-image ${last && last.journal.before === null ? "absent" : "present"}`, !!last && last.journal.raw === baseJournal.raw && last.journal.before === baseJournal.before);
  check("sc-chip-error", `chip at the last refusal: ${last ? last.chip.state : "none"}`, !!last && last.chip.state === "error");
  check("sc-no-false-newer-revision", `banner at the last refusal: ${last ? last.banner.slice(0, 160) : "none"}; stale notice on the following attempt: ${staleSeen ? staleSeen.slice(0, 120) : "none"}`, !!last && !staleSeen && !/another window|newer revision/i.test(last.banner) && last.banner.includes(FULL_WORDS));
  const j2 = await readJob(page), journal2 = await readJournal(page);
  check("sc-saved-after-room", `stored items ${j2.items.join(", ")}; in flight ${journal2.inFlight}, before-image ${journal2.before === null ? "absent" : "present"}`, j2.items.includes("Item B") && journal2.inFlight === 0 && journal2.before === null && savedAt.state === "saved");
  await shot(page, "11-slackcommit-saved", "after the last refusal (the commit step) the same save fitted once a little more room was given: header says Saved on this device");
  const rec = await collect(page);
  check("slackcommit-recorder-aligned", `${rec.n} samples, violations ${rec.violations.length}`, rec.violations.length === 0);
  t.caseRun.recorder = { n: rec.n, byChip: rec.byChip, violations: rec.violations, transitions: rec.log.slice(0, 60) };
});

caseOf("window", "another window writes a newer record: this window never says Saved afterwards", async (t) => {
  const { page, ctx, check, note, shot } = t;
  await installRecorder(page);
  const base = await readJob(page);
  const other = await ctx.context.newPage();
  await other.route("**/b02-other-window", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>other window</title>" }));
  await other.goto(new URL("/b02-other-window", baseUrl).href);
  const wrote = await other.evaluate((k) => { const j = JSON.parse(localStorage.getItem(k)); j.name = "Written by another window"; j.revision += 1; const raw = JSON.stringify(j); localStorage.setItem(k, raw); return raw; }, JOB_KEY);
  await page.locator('[data-project-recovery="stale"]').waitFor({ timeout: 15000 });
  const chip = await readChip(page), job = await readJob(page);
  check("window-other-wrote-newer", `the other window wrote revision ${base.revision + 1}`, JSON.parse(wrote).revision === base.revision + 1);
  check("window-chip-error", `chip ${JSON.stringify(chip)}`, chip.state === "error" && chip.label === "Not saved: needs attention");
  check("window-stale-notice", `notice: ${(await bannerText(page)).slice(0, 200)}`, /another window/i.test(await bannerText(page)));
  check("window-stored-is-the-other-writers", `stored bytes are the other window's: ${job.raw === wrote}`, job.raw === wrote);
  await shot(page, "09-window-stale", "another window saved a newer revision: this window's header says Not saved: needs attention and the notice offers Reload latest revision");
  await page.getByRole("button", { name: "Reload latest revision" }).click();
  await page.waitForTimeout(1500);
  const chip2 = await readChip(page), job2 = await readJob(page), name = await page.evaluate(() => document.querySelector("button.project-name span").textContent);
  check("window-reload-adopts", `header name ${JSON.stringify(name)}; stored bytes unchanged by the reload: ${job2.raw === wrote}`, name === "Written by another window" && job2.raw === wrote);
  check("window-reload-chip-saved", `chip ${chip2.state}`, chip2.state === "saved");
  const rec = await collect(page);
  // The other window's write reaches this window as a storage event, a moment after the bytes changed. Until it arrives the chip still says saved about this window's own last write
  // (which is durable); that moment is measured and reported. From the event on, the chip must never say saved while the stored bytes are not the open project's.
  const late = rec.violations.filter((v) => rec.firstErrorAt === null || v.t > rec.firstErrorAt), early = rec.violations.filter((v) => !late.includes(v));
  check("window-recorder-aligned", `${rec.n} samples; violations after the storage event arrived: ${late.length}`, late.length === 0);
  note("observe-window-event-latency", `OBSERVATION: samples between the other window's write and the storage event reaching this window, where the chip still said saved about this window's own last (durable) write: ${early.length}, lasting ${early.length ? Math.round(rec.firstErrorAt - early[0].t) : 0} ms`, true);
  t.caseRun.recorder = { n: rec.n, byChip: rec.byChip, violations: rec.violations, transitions: rec.log.slice(0, 60) };
});

caseOf("scope", "the boundary: a price book refused while the header is read (observation, not a pass or fail of the narrow reading)", async (t) => {
  const { page, note, check, shot } = t;
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForTimeout(800);
  const section = page.locator('section[aria-label="Project price books"]');
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, PRICE_CSV));
  await page.waitForTimeout(700);
  await section.getByLabel("Price book name", { exact: true }).fill("Scope book");
  await section.getByLabel("Supplier", { exact: true }).fill("Synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill("AUD");
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-11-06");
  await section.getByLabel("Source reference", { exact: true }).fill("Synthetic scope walk");
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await page.waitForTimeout(1500);
  const keysBefore = await allKeys(page);
  await fillLocal(page);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(1200);
  const panel = squash(await section.innerText()), chip = await readChip(page), keysAfter = await allKeys(page);
  check("scope-panel-refuses-in-words", `panel: ${panel.slice(0, 220)}`, /Not confirmed saved\./.test(panel) && panel.includes(FULL_WORDS) && /Your previous saved copy is unchanged/.test(panel));
  const scopeDiff = keyDiff(keysBefore, keysAfter);
  check("scope-price-book-stored-unchanged", `every stored record byte for byte as before; differences: ${scopeDiff.join(", ") || "none"}`, scopeDiff.length === 0);
  note("observe-header-says", `OBSERVATION (the owner's boundary): with the price book write refused, the header chip says ${JSON.stringify(chip.label)} (state ${chip.state}); its hover text says ${JSON.stringify(chip.title)}`, true);
  await section.getByText(/Not confirmed saved\./).first().scrollIntoViewIfNeeded();
  await shot(page, "10-scope-price-book", "a price book refused while storage is full: the panel says Not confirmed saved, the header chip says Saved on this device");
  await freeLocal(page);
  await section.getByRole("button", { name: "Retry save" }).click();
  await section.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 15000 });
  check("scope-retry-stores-the-book", "Retry save stored the book (Library (1))", true);
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Break, run, restore
// ---------------------------------------------------------------------------------------------------------------------------------
const served = async (file) => { const res = await fetch(new URL("/" + file, baseUrl)); return res.ok ? await res.text() : ""; };
async function waitServed(file, marker, wantPresent) {
  for (let i = 0; i < 40; i += 1) { if ((await served(file)).includes(marker) === wantPresent) return true; await new Promise((r) => setTimeout(r, 500)); }
  return false;
}
function applyBreaks(variant) {
  const saved = [];
  for (const e of variant.edits) {
    const abs = join(repoRoot, e.file);
    let entry = saved.find((s) => s.file === e.file);
    const bytes = entry ? entry.bytes : readFileSync(abs);
    if (!entry) { entry = { file: e.file, abs, bytes, sha: sha(bytes) }; saved.push(entry); }
    const text = readFileSync(abs, "utf8"), count = text.split(e.find).length - 1;
    if (count !== 1) throw new Error(`${e.file}: the text to break occurs ${count} times (need exactly 1): ${e.find}`);
    writeFileSync(abs, text.replace(e.find, () => e.replace));
  }
  return saved;
}
function restoreBreaks(saved) {
  const report = [];
  for (const s of saved) { writeFileSync(s.abs, s.bytes); const now = sha(readFileSync(s.abs)); report.push({ file: s.file, sha256Before: s.sha, sha256After: now, restored: now === s.sha }); }
  return report;
}

async function runViewport(browser, vp) {
  const rec = { name: vp.name, viewport: { width: vp.width, height: vp.height }, cases: [], browserErrors: [] };
  const ids = lookDir ? ["aligned", "full"] : cases.map((c) => c.id);
  for (const c of cases.filter((x) => ids.includes(x.id) && (!only.length || only.includes(x.id)))) {
    const caseRun = { id: c.id, title: c.title, steps: [], shots: [], recorder: null, seconds: 0 };
    rec.cases.push(caseRun);
    const note = (id, text, pass = true) => { caseRun.steps.push({ id, pass: !!pass, text: squash(text).slice(0, 600) }); return !!pass; };
    const check = (id, text, ok) => note(id, text, !!ok);
    const shot = async (page, name, caption) => {
      await page.evaluate(() => { const b = document.querySelector("[data-project-save], [data-project-recovery]"); if (b) b.scrollIntoView({ block: "center" }); });
      await page.waitForTimeout(350);
      const file = `${name}.png`;
      const relative = lookDir ? join(shotRoot, vp.name, file) : `runs-${label}/${vp.name}/${file}`, path = lookDir ? relative : join(packageDir, relative);
      mkdirSync(dirname(path), { recursive: true });
      const bytes = await page.screenshot({ path, fullPage: false });
      evidence.screenshots.push({ caption, file: lookDir ? `(outside the repository) ${vp.name}/${file}` : relative, case: c.id, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
      caseRun.shots.push(file);
    };
    const t0 = Date.now(), ctx = await newContext(browser, vp);
    try {
      const page = await openPage(ctx, baseUrl);
      page.setDefaultTimeout(12000);
      await c.fn({ page, ctx, check, note, shot, caseRun, vp });
    } catch (error) { note("case-error", `${error instanceof Error ? error.message : error}`, false); }
    if (ctx.errors.length) note("no-browser-errors", ctx.errors.slice(0, 3).join(" | "), false);
    rec.browserErrors.push(...ctx.errors.slice(0, 5).map(squash));
    await ctx.context.close().catch(() => {});
    caseRun.seconds = Math.round((Date.now() - t0) / 1000);
    const failed = caseRun.steps.filter((s) => !s.pass).map((s) => s.id);
    console.log(`[${vp.name}] ${c.id}: ${failed.length ? "FAIL " + failed.join(", ") : "PASS"} (${caseRun.steps.length} checks, ${caseRun.seconds}s)`);
  }
  return rec;
}

let saved = [], restore = null, browser = null;
const restoreNow = () => { if (saved.length && !restore) restore = restoreBreaks(saved); };
process.on("SIGINT", () => { restoreNow(); process.exit(130); });
try {
  if (!lookDir && evidence.source.changes !== "") throw new Error("refusing to start: the working tree has changes outside this proof folder:\n" + evidence.source.changes);
  const variant = variantName ? VARIANTS[variantName] : null;
  if (variantName && !variant) throw new Error("unknown variant " + variantName + "; known: " + Object.keys(VARIANTS).join(", "));
  if (variant) {
    saved = applyBreaks(variant);
    evidence.break = { variant: variantName, what: variant.what, edits: variant.edits.map((e) => ({ file: e.file, replaced: e.find, with: e.replace })), diffWhileBroken: git(["diff", "--stat", "--", "src"]) };
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, true))) throw new Error(`the dev server does not serve the break for ${e.file}`);
    evidence.break.servedBroken = true;
  }
  if (argv.includes("--dry")) {
    if (!variant) throw new Error("--dry needs --expect-red=<variant>");
    restore = restoreBreaks(saved);
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, false))) throw new Error("still served broken: " + e.file);
    console.log("dry run ok:", variantName, JSON.stringify(restore.map((r) => ({ file: r.file, restored: r.restored }))));
    process.exit(0);
  }
  let unfixed = null;
  if (unfixedJournal) {
    const file = "src/studio/persistence/recoveryJournal.ts", abs = join(repoRoot, file), bytes = readFileSync(abs);
    unfixed = { file, abs, bytes, sha: sha(bytes) };
    writeFileSync(abs, execFileSync("git", ["show", `b16dee271:${file}`], { cwd: repoRoot, encoding: "buffer", maxBuffer: 1 << 24 }));
    evidence.unfixedJournal = { from: "b16dee271", file, fixedSha256: unfixed.sha, unfixedSha256: sha(readFileSync(abs)) };
    if (!(await waitServed(file, "function undoStaging", false))) throw new Error("the dev server still serves the fixed journal");
    saved = [unfixed]; // so that an error or a signal restores it
  }
  browser = await chromium.launch({ headless: true });
  const recs = await Promise.all(viewports.map((vp) => runViewport(browser, vp)));
  if (unfixed) { writeFileSync(unfixed.abs, unfixed.bytes); evidence.unfixedJournal.restored = sha(readFileSync(unfixed.abs)) === unfixed.sha; saved = []; if (!(await waitServed(unfixed.file, "function undoStaging", true))) throw new Error("the dev server does not serve the fixed journal again"); }
  for (const rec of recs) { evidence.runs.push(rec); evidence.browserErrors.push(...rec.browserErrors.map((e) => `${rec.name}: ${e}`)); }
  await browser.close(); browser = null;
  if (variant) {
    restore = restoreBreaks(saved);
    evidence.break.restore = restore;
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, false))) throw new Error(`the dev server still serves the break for ${e.file}`);
    evidence.break.servedRestored = true;
    evidence.break.diffAfterRestore = git(["diff", "--stat", "--", "src"]) ?? "";
  }
  evidence.source.changesAfterRun = lookDir ? "" : outsideChanges();
  evidence.finishedAt = new Date().toISOString();
  const failedPerRun = evidence.runs.map((r) => ({ run: r.name, failed: r.cases.flatMap((c) => c.steps.filter((s) => !s.pass).map((s) => `${c.id}:${s.id}`)) }));
  evidence.summary = evidence.runs.map((r) => ({ run: r.name, checks: r.cases.reduce((a, c) => a + c.steps.length, 0), failed: failedPerRun.find((f) => f.run === r.name).failed }));
  if (!variant) {
    const bad = failedPerRun.filter((f) => f.failed.length);
    evidence.result = bad.length === 0 && evidence.source.changesAfterRun === "" ? "PASS" : "FAIL";
    if (bad.length) evidence.failure = clean(JSON.stringify(bad));
  } else {
    const want = [...variant.expect].sort();
    const verdicts = failedPerRun.map((f) => { const ids = f.failed; return { run: f.run, failed: [...ids].sort(), missed: want.filter((id) => !ids.includes(id)), unexpected: ids.filter((id) => !want.includes(id)) }; });
    evidence.expectedRed = want; evidence.verdicts = verdicts;
    const restoredOk = restore.every((r) => r.restored) && evidence.break.diffAfterRestore === "" && evidence.source.changesAfterRun === "";
    evidence.result = verdicts.every((v) => v.missed.length === 0 && v.unexpected.length === 0) && restoredOk ? (want.length ? "EXPECTED-RED-CONFIRMED" : "NO-RED-AS-DECLARED") : "EXPECTED-RED-NOT-AS-DECLARED";
    if (evidence.result !== "EXPECTED-RED-CONFIRMED") evidence.failure = clean(JSON.stringify({ declared: want.length, verdicts: verdicts.map((v) => ({ run: v.run, failed: v.failed, missed: v.missed, unexpected: v.unexpected })), restoredOk }));
  }
} catch (error) {
  evidence.result = "ERROR"; evidence.failure = clean(error instanceof Error ? error.stack ?? error.message : error);
  try { await browser?.close(); } catch { /* ignore */ }
  restoreNow();
  if (restore) evidence.break = { ...(evidence.break ?? {}), restore, diffAfterRestore: git(["diff", "--stat", "--", "src"]) ?? "" };
  console.error(evidence.failure);
} finally {
  restoreNow();
  mkdirSync(dirname(resultPath), { recursive: true });
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  const total = evidence.runs.reduce((a, r) => a + r.cases.reduce((b, c) => b + c.steps.length, 0), 0);
  const red = evidence.runs.reduce((a, r) => a + r.cases.reduce((b, c) => b + c.steps.filter((s) => !s.pass).length, 0), 0);
  console.log(`${evidence.schema} ${evidence.result}: ${evidence.runs.length} size(s), ${total} checks, ${red} red, ${evidence.screenshots.length} captures${evidence.failure ? " | " + evidence.failure.slice(0, 700) : ""}`);
  process.exitCode = ["PASS", "EXPECTED-RED-CONFIRMED", "NO-RED-AS-DECLARED"].includes(evidence.result) ? 0 : 1;
}
