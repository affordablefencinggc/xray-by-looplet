// B-13 closing journey (wk-b13, 2026-11-05): "Full disk/quota error preserves previous data and supports retry."
//
// Phase I (IndexedDB, a REAL browser-enforced quota error): a drawing's original bytes (plan content), a site photo and the project material register are each written
//   while Chromium's quota manager has no room (DevTools protocol Storage.overrideQuotaForOrigin, writes abort with a genuine QuotaExceededError). For each: a plain sentence on
//   the screen, no raw exception text, every stored record byte for byte as before (SHA-256 of every record in every IndexedDB database), nothing half stored (every drawing and
//   photo the project lists has its bytes in storage, bytes SHA-256 equal to the project's), then the space is freed, the same action is repeated (the equivalent of Retry) and a reload keeps it.
// Phase L (localStorage, filled to its real 5 MB quota): the source takeoff's inventory (first save), a counted group (update of a stored record) and a material line (update of a
//   stored record) are saved through the UI: refusal sentence beside the button, SHA-256 of every localStorage record unchanged, typed work kept, Retry after the space is freed, reload.
// Phase W (self-walk, green run only): an empty file, a duplicate, a huge file under the limit while full, a file over the limit, a drawing already stored while full.
//
//   node b13-idb-full.mjs <base url> green [--viewport=desktop|tablet] [--no-self-walk]
//   node b13-idb-full.mjs <base url> --expect-red[=variant] [--viewport=desktop|tablet]
//
// Checks are soft (a failed check is recorded and the journey continues) and every check reads page text or stored state. The red mode applies ONE named break of the source (a few
// edits that mask the same fault at different layers), runs the journey at both sizes, requires exactly the declared checks to fail, then restores every edited file byte for byte.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { RAW, SVG, bareColon, clean, fillLocal, freeLocal, goFreeIdb, goFullIdb, newContext, openDrawing, openPage, readLocal, squash, storeState, viewports } from "./lib.mjs";
import { makePng, recipes } from "./recipes.mjs";

const browserDir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(browserDir);
const repoRoot = join(packageDir, "..", "..", "..");
const FOLDER = "proof/growth/2026-11-05-b13-indexeddb-full";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8126/";
const redArg = argv.find((a) => a.startsWith("--expect-red"));
const variantName = redArg ? (redArg.includes("=") ? redArg.split("=")[1] : "sentence-lost") : null;
const only = (argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const selfWalk = !variantName && !argv.includes("--no-self-walk");
const label = variantName ? `expect-red-${variantName}` : "green";
const PLAIN = /This browser's storage is full, so nothing was saved\. Free some space/;
const UNCHANGED = /Your previous saved copy is unchanged/;

// ---------------------------------------------------------------------------------------------------------------------------------
// The deliberate breaks. Every edit replaces ONE single-line anchor (asserted to occur exactly once) with text that carries `marker`;
// the served module is read back from the dev server to prove the break is live, and again after the restore to prove it is gone.
// ---------------------------------------------------------------------------------------------------------------------------------
const VARIANTS = {
  // Layer: the shared classifier. A quota error is no longer recognised as "the browser is full", so every store that relies on it loses the plain sentence.
  "sentence-lost": {
    what: "src/lib/storageFailure.ts: isStorageFullFailure() always answers no",
    edits: [{ file: "src/lib/storageFailure.ts", find: "  if (isQuotaError(error)) return true;", replace: "  globalThis.B13_BREAK = true; if (error !== undefined) return false;\n  if (isQuotaError(error)) return true;", marker: "B13_BREAK" }],
    expect: ["plan-says-so-in-words", "photo-says-so-in-words", "materials-says-so-in-words"],
  },
  // Layer: the display guard the localStorage source takeoff relies on (its own message is the raw exception). Raw text reaches the screen at all four of its display sites.
  "raw-shown": {
    what: "src/lib/storageFailure.ts: plainStorageMessage() hands every message through unchanged",
    edits: [{ file: "src/lib/storageFailure.ts", find: '  if (text === "") return fallback;', replace: '  if (text === "") return fallback;\n  globalThis.B13_BREAK = true; if (text !== "\\u0000") return text;', marker: "B13_BREAK" }],
    expect: ["inventory-says-so-in-words", "inventory-no-raw-exception", "group-says-so-in-words", "group-no-raw-exception", "material-says-so-in-words", "material-no-raw-exception"],
  },
  // Layer: the writers' own message. The three IndexedDB writers put the browser's exception name and store name on the screen instead of the plain sentence.
  "idb-raw-message": {
    what: "src/studio/documents.ts, src/studio/evidence.ts and src/studio/projectMaterialsPersistence.ts: the refusal message carries the raw exception and the store name",
    edits: [
      { file: "src/studio/documents.ts", find: 'new Error(storageWriteFailure("The drawing", transaction.error))', replace: "new Error(\"Failed to execute 'add' on 'IDBObjectStore': \" + String(transaction.error?.name) + \" (xray-plan-content-v1) B13_BREAK\")", marker: "B13_BREAK" },
      { file: "src/studio/evidence.ts", find: 'new Error(storageWriteFailure("The photo", transaction.error))', replace: "new Error(\"Failed to execute 'add' on 'IDBObjectStore': \" + String(transaction.error?.name) + \" (xray-photo-content-v2) B13_BREAK\")", marker: "B13_BREAK" },
      { file: "src/studio/projectMaterialsPersistence.ts", find: 'storageWriteFailure("The material inventory", e),', replace: "\"Failed to execute 'put' on 'IDBObjectStore': \" + String(e instanceof Error ? e.name : e) + \" (xray-project-materials-v1) B13_BREAK\",", marker: "B13_BREAK" },
    ],
    expect: [],
  },
  // Layer: the writers. The three IndexedDB writers answer "done" when the transaction aborts, so the app believes bytes were stored that were not.
  "idb-writers-swallow": {
    what: "src/studio/documents.ts, src/studio/evidence.ts and src/studio/projectMaterialsPersistence.ts: an aborted write is reported as done",
    edits: [
      { file: "src/studio/documents.ts", find: "      transaction.onabort = fail;", replace: "      transaction.onabort = () => { globalThis.B13_BREAK = true; if (!failed) { failed = true; resolve(result); } };", marker: "B13_BREAK" },
      { file: "src/studio/documents.ts", find: "      transaction.onerror = fail;", replace: "      transaction.onerror = () => { globalThis.B13_BREAK = true; };", marker: "B13_BREAK" },
      { file: "src/studio/evidence.ts", find: "      transaction.onabort = fail;", replace: "      transaction.onabort = () => { globalThis.B13_BREAK = true; if (!failed) { failed = true; resolve(result); } };", marker: "B13_BREAK" },
      { file: "src/studio/evidence.ts", find: "      transaction.onerror = fail;", replace: "      transaction.onerror = () => { globalThis.B13_BREAK = true; };", marker: "B13_BREAK" },
      { file: "src/studio/projectMaterialsPersistence.ts", find: "      tx.onabort = () =>", replace: "      tx.onabort = () => { globalThis.B13_BREAK = true; resolve(); }; const unusedB13Abort = () =>", marker: "B13_BREAK" },
      { file: "src/studio/projectMaterialsPersistence.ts", find: "      tx.onerror = () => reject(tx.error);", replace: "      tx.onerror = () => { globalThis.B13_BREAK = true; };", marker: "B13_BREAK" },
    ],
    expect: [],
  },
  // Layer: the localStorage writer. setItem's failure is caught and the save is reported as done.
  "takeoff-writer-swallows": {
    what: "src/studio/construction/altitudeTakeoff.ts: persistTakeoff() ignores a failed setItem and reports the save as done",
    edits: [{ file: "src/studio/construction/altitudeTakeoff.ts", find: "    storage.setItem(takeoffKey(parsed.projectId), raw);", replace: "    try { storage.setItem(takeoffKey(parsed.projectId), raw); } catch { globalThis.B13_BREAK = true; }", marker: "B13_BREAK" }],
    expect: [],
  },
  // Layer: the write order. The stored record is removed before the new one is written, so a refused write loses the previous copy.
  "non-atomic-takeoff-write": {
    what: "src/studio/construction/altitudeTakeoff.ts: persistTakeoff() removes the stored record before writing the new one",
    edits: [{ file: "src/studio/construction/altitudeTakeoff.ts", find: "    storage.setItem(takeoffKey(parsed.projectId), raw);", replace: "    globalThis.B13_BREAK = true; storage.removeItem(takeoffKey(parsed.projectId)); storage.setItem(takeoffKey(parsed.projectId), raw);", marker: "B13_BREAK" }],
    expect: [],
  },
  // Layer: retry. A refused save leaves the module blocked, so the same save cannot be repeated once space is free.
  "retry-blocked": {
    what: "src/studio/construction/altitudeTakeoff.ts and projectMaterialsPersistence.ts: a refused save leaves the module blocked",
    edits: [
      { file: "src/studio/construction/altitudeTakeoff.ts", find: "    return { ...session, error: `Takeoff was not saved: ${e instanceof Error ? e.message : String(e)}` };", replace: "    return { ...session, blocked: (globalThis.B13_BREAK = true), error: `Takeoff was not saved: ${e instanceof Error ? e.message : String(e)}` };", marker: "B13_BREAK" },
      { file: "src/studio/projectMaterialsPersistence.ts", find: "      blocked: session.blocked || conflict,", replace: "      blocked: (globalThis.B13_BREAK = true),", marker: "B13_BREAK" },
    ],
    expect: [],
  },
  // Layer: the screen. The message is built correctly and then never shown (the drawing import handler, the photo store action, the material panel).
  "errors-not-shown": {
    what: "src/studio/Studio.tsx, src/studio/store.ts, src/studio/PhotoEvidencePanel.tsx, src/studio/ProjectMaterialsPanel.tsx: the refusal is built and then not put on the screen (the photo message has two paths to the screen, the store and the panel, so both are cut)",
    edits: [
      { file: "src/studio/Studio.tsx", find: "          documentError: err instanceof Error ? err.message : String(err),", replace: "          documentError: (globalThis.B13_BREAK = true) && null,", marker: "B13_BREAK" },
      { file: "src/studio/store.ts", find: "      set({ photoError: message });", replace: "      set({ photoError: (globalThis.B13_BREAK = true) && null });", marker: "B13_BREAK" },
      { file: "src/studio/PhotoEvidencePanel.tsx", find: '          ? "Wait for the project change to finish before adding photos."', replace: '          ? "Wait for the project change to finish before adding photos." : (globalThis.B13_BREAK = true) ? null', marker: "B13_BREAK" },
      { file: "src/studio/ProjectMaterialsPanel.tsx", find: "      {activeSession.error && (", replace: "      {(globalThis.B13_BREAK = true) && false && activeSession.error && (", marker: "B13_BREAK" },
    ],
    expect: [],
  },
};
// The checks each break must turn red. Declared before any run, from reading the code (see README: What I ran); a run is EXPECTED-RED-CONFIRMED only when exactly these fail.
const PREDICTED = {
  "idb-raw-message": ["plan-says-so-in-words", "plan-no-raw-exception", "photo-says-so-in-words", "photo-no-raw-exception", "materials-says-so-in-words", "materials-no-raw-exception"],
  "idb-writers-swallow": [
    "plan-refused", "plan-says-so-in-words", "plan-screen-does-not-claim-saved", "plan-nothing-half-stored", "plan-nothing-half-stored-after-retry", "plan-survives-reload",
    "photo-refused", "photo-says-so-in-words", "photo-screen-does-not-claim-saved", "photo-nothing-half-stored", "photo-nothing-half-stored-after-retry", "photo-survives-reload",
    "materials-refused", "materials-says-so-in-words", "materials-screen-does-not-claim-saved", "materials-typed-work-kept", "materials-retry-stores-it", "materials-survives-reload",
  ],
  "takeoff-writer-swallows": [
    "inventory-says-so-in-words", "inventory-screen-does-not-claim-saved", "inventory-retry-stores-it", "inventory-survives-reload",
    "group-says-so-in-words", "group-screen-does-not-claim-saved", "group-retry-stores-it", "group-survives-reload",
    "material-says-so-in-words", "material-screen-does-not-claim-saved", "material-typed-work-kept", "material-retry-stores-it", "material-survives-reload",
  ],
  "non-atomic-takeoff-write": ["group-previous-records-unchanged", "group-retry-stores-it", "group-survives-reload", "material-previous-records-unchanged", "material-retry-stores-it", "material-survives-reload"],
  "retry-blocked": ["inventory-retry-stores-it", "inventory-survives-reload", "group-retry-stores-it", "group-survives-reload", "material-retry-stores-it", "material-survives-reload", "materials-retry-stores-it", "materials-survives-reload"],
  "errors-not-shown": ["plan-says-so-in-words", "photo-says-so-in-words", "materials-refused", "materials-says-so-in-words"],
};
for (const [name, ids] of Object.entries(PREDICTED)) VARIANTS[name].expect = ids;

// ---------------------------------------------------------------------------------------------------------------------------------
// Evidence and source provenance
// ---------------------------------------------------------------------------------------------------------------------------------
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const outsideChanges = () => git(["status", "--porcelain", "--", ".", `:(exclude)${FOLDER}`]) ?? "";
const evidence = {
  schema: "xray.b13.idb-full-and-modules/v1", mode: variantName ? "expect-red" : "green", variant: variantName, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b13-idb-full.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges() },
  quotaMethod: null, runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const resultPath = join(browserDir, `${label}.json`);
const shotRoot = `runs-${label}`;
rmSync(join(packageDir, shotRoot), { recursive: true, force: true }); // this run writes its own captures only

// ---------------------------------------------------------------------------------------------------------------------------------
// Helpers that read stored state
// ---------------------------------------------------------------------------------------------------------------------------------
/** SHA-256 of every record in every IndexedDB database of the origin (the probe database is left out); records that hold an ArrayBuffer also carry the SHA-256 of those bytes. */
const idbHashes = (page) => page.evaluate(async () => {
  const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const enc = new TextEncoder();
  const out = {};
  const dbs = (await indexedDB.databases()).filter((d) => d.name && d.name !== "xray-proof-probe");
  for (const info of dbs) {
    const db = await new Promise((resolve, reject) => { const r = indexedDB.open(info.name); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error("blocked")); });
    for (const name of Array.from(db.objectStoreNames)) {
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(name, "readonly"), os = tx.objectStore(name), vals = os.getAll(), keys = os.getAllKeys();
        tx.oncomplete = () => resolve(keys.result.map((k, i) => [k, vals.result[i]])); tx.onerror = () => reject(tx.error);
      });
      for (const [k, v] of rows) {
        let bytesSha = null, bytesLen = null, canon;
        if (typeof v === "string") canon = v;
        else {
          const copy = {};
          for (const [f, x] of Object.entries(v ?? {})) {
            if (x instanceof ArrayBuffer || ArrayBuffer.isView(x)) { const buf = x instanceof ArrayBuffer ? x : x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength); bytesSha = await hex(buf); bytesLen = buf.byteLength; copy[f] = "bytes:" + bytesSha; }
            else copy[f] = x;
          }
          canon = JSON.stringify(copy);
        }
        out[info.name + "/" + name + "/" + JSON.stringify(k)] = { sha256: await hex(enc.encode(canon)), bytesSha256: bytesSha, bytes: bytesLen };
      }
    }
    db.close();
  }
  return out;
});
/** SHA-256 of every localStorage record except the harness's own filler. */
const localHashes = (page) => page.evaluate(async () => {
  const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = {};
  for (const k of Object.keys(localStorage)) { if (k.startsWith("xray-proof-filler-") || /^[a-p]$/.test(k)) continue; const v = localStorage.getItem(k) ?? ""; out[k] = { sha256: await hex(new TextEncoder().encode(v)), chars: v.length }; }
  return out;
});
const projectState = (page) => storeState(page, (s) => ({
  jobId: s.job.id,
  documents: s.job.documents.map((d) => ({ id: d.id, name: d.name, sha256: d.sha256 })),
  // photos belong to the drawing that was open when they were added: the active drawing's list plus the lists the other drawings keep
  photos: (() => { const all = new Map(); for (const p of s.job.photos) all.set(p.id, { id: p.id, name: p.name, sha256: p.sha256 }); for (const w of Object.values(s.job.documentWorkspaces ?? {})) for (const p of (w.photos ?? [])) if (!all.has(p.id)) all.set(p.id, { id: p.id, name: p.name, sha256: p.sha256 }); return [...all.values()]; })(),
  activePhotoCount: s.job.photos.length,
  photoError: s.photoError, documentError: s.documentError ?? null,
}));
const diffMaps = (a, b) => ({
  added: Object.keys(b).filter((k) => !(k in a)), removed: Object.keys(a).filter((k) => !(k in b)),
  changed: Object.keys(a).filter((k) => k in b && a[k].sha256 !== b[k].sha256),
});
const isSame = (d) => d.added.length + d.removed.length + d.changed.length === 0;
const describeDiff = (d) => (isSame(d) ? "every record byte for byte as before" : `added ${d.added.length}, removed ${d.removed.length}, changed ${d.changed.length}: ${[...d.added.map((k) => "+" + k), ...d.removed.map((k) => "-" + k), ...d.changed.map((k) => "~" + k)].join("; ").slice(0, 400)}`);
/** Everything the project lists (drawings with a SHA-256, photos) must have its bytes in IndexedDB, with the same SHA-256. */
function halfStored(project, idb, kind = "both") {
  const problems = [];
  for (const d of kind === "photo" ? [] : project.documents) {
    if (!d.sha256) continue;
    const rec = idb[`xray-plan-content-v1/projectDocuments/${JSON.stringify([project.jobId, d.id])}`];
    if (!rec) problems.push(`drawing ${d.name} is listed but has no stored bytes`);
    else if (rec.bytesSha256 !== d.sha256) problems.push(`drawing ${d.name}: stored bytes differ from the project's SHA-256`);
  }
  for (const p of kind === "drawing" ? [] : project.photos) {
    const rec = idb[`xray-photo-content-v2/project-photo-content/${JSON.stringify([project.jobId, p.id])}`];
    if (!rec) problems.push(`photo ${p.name} is listed but has no stored bytes`);
    else if (p.sha256 && rec.bytesSha256 !== p.sha256) problems.push(`photo ${p.name}: stored bytes differ from the project's SHA-256`);
  }
  return problems;
}
const probeIdb = (page) => page.evaluate(() => new Promise((resolve) => {
  const r = indexedDB.open("xray-proof-probe", 1); r.onupgradeneeded = () => r.result.createObjectStore("s");
  r.onsuccess = () => { const db = r.result, tx = db.transaction("s", "readwrite"), b = new Uint8Array(40000); crypto.getRandomValues(b); tx.objectStore("s").put(b, "k" + Math.random());
    tx.oncomplete = () => { db.close(); resolve({ outcome: "complete" }); }; tx.onabort = () => { db.close(); resolve({ outcome: "abort", name: tx.error && tx.error.name, message: tx.error && tx.error.message }); }; };
  r.onerror = () => resolve({ outcome: "open-error", name: r.error && r.error.name });
}));
const texts = async (loc) => { const n = await loc.count(); const out = []; for (let i = 0; i < n; i++) { const t = squash(await loc.nth(i).innerText().catch(() => "")); if (t) out.push(t); } return out.join(" | "); };
const buttonNames = async (loc) => { const n = await loc.count(); const out = []; for (let i = 0; i < n; i++) out.push(squash(await loc.nth(i).innerText().catch(() => ""))); return out.filter(Boolean); };
const filler = (n, seed = 7) => { let s = seed >>> 0, out = ""; const abc = "abcdefghijklmnopqrstuvwxyz0123456789"; while (out.length < n) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out += abc[(s >>> 24) % abc.length]; } return out; };
const planSvg = (tag, kb) => '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>' + tag + "</title><desc>" + filler(kb * 1024, 11) + '</desc><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';

// ---------------------------------------------------------------------------------------------------------------------------------
// One real-click action per store (the same selectors the earlier storage harness proved)
// ---------------------------------------------------------------------------------------------------------------------------------
/** Open drawing > choose the file. Returns "imported" | "notice" | "no-visible-outcome". */
async function addDrawing(page, name, svg) {
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(700);
  const before = await storeState(page, (s) => s.job.documents.length);
  const staleNotice = (await page.locator(".integrity-notice,.building-error").count()) > 0;
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
  await chooser.setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
  const t0 = Date.now();
  for (;;) {
    if ((await storeState(page, (s) => s.job.documents.length)) > before) return "imported";
    const notice = (await page.locator(".integrity-notice,.building-error").count()) > 0;
    if (notice && !staleNotice) return "notice";
    if (Date.now() - t0 > (staleNotice ? 9000 : 30000)) return notice ? "notice" : "no-visible-outcome";
    await page.waitForTimeout(150);
  }
}
async function gotoPhotos(page) {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
  await page.locator("section.photo-evidence-panel").waitFor(); await page.locator("section.photo-evidence-panel").scrollIntoViewIfNeeded();
}
/** Add site photos > choose the file. Returns "added" | "alert" | "no-visible-outcome". */
async function addPhoto(page, name, bytes) {
  await gotoPhotos(page);
  const section = page.locator("section.photo-evidence-panel");
  const before = await section.locator("article.photo-evidence-card").count();
  const stale = (await section.locator('[role="alert"].photo-evidence-error').count()) > 0;
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), section.getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]);
  await chooser.setFiles({ name, mimeType: "image/png", buffer: bytes });
  const t0 = Date.now();
  for (;;) {
    if ((await section.locator("article.photo-evidence-card").count()) > before) return "added";
    const alert = (await section.locator(".photo-evidence-error").count()) > 0;
    if (alert && !stale) return "alert";
    if (Date.now() - t0 > (stale ? 9000 : 30000)) return alert ? "alert" : "no-visible-outcome";
    await page.waitForTimeout(150);
  }
}
const takeoffRegion = (page) => page.getByRole("region", { name: "Altitude source takeoff" });
const tryClick = async (loc) => { try { await loc.click({ timeout: 4000 }); return true; } catch { return false; } };
const claimsSaved = (t) => /saved to this project|inventory saved|material saved|drawing added|photo added/i.test(t) && !PLAIN.test(t);

// ---------------------------------------------------------------------------------------------------------------------------------
// The journey at one viewport
// ---------------------------------------------------------------------------------------------------------------------------------
async function journey(browser, vp) {
  const rec = { name: vp.name, viewport: { width: vp.width, height: vp.height }, steps: [], checks: [], shots: [], browserErrors: [] };
  const W = vp.width;
  const step = (id, text) => { rec.steps.push({ id, text: squash(text).slice(0, 900) }); console.log(`[${vp.name}] ${id}: ${squash(text).slice(0, 160)}`); };
  const check = (id, text, ok) => { rec.checks.push({ id, pass: !!ok, text: squash(text).slice(0, 900) }); if (!ok) console.log(`[${vp.name}] RED ${id}: ${squash(text).slice(0, 220)}`); return !!ok; };
  const shot = async (page, file, caption, locator, block = "center") => {
    if (locator && (await locator.count())) await locator.first().evaluate((el, b) => el.scrollIntoView({ block: b }), block).catch(() => {});
    await page.waitForTimeout(300);
    const relative = `${shotRoot}/${vp.name}/${file}`, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false });
    evidence.screenshots.push({ kind: caption, file: relative, viewport: rec.viewport, bytes: bytes.length, sha256: sha(bytes) });
    rec.shots.push(relative);
  };
  const guard = async (id, fn) => { try { await fn(); } catch (error) { check(`${id}-journey-error`, `${error instanceof Error ? error.message : error}`, false); } };

  // ================= Phase I: IndexedDB full (three modules, each in its own fresh browser profile with its own previous data, its own full period and its own reload, so one module's fault cannot colour the next) =================
  /** A profile whose IndexedDB quota the harness controls, with the app open and the synthetic drawing A stored while there is room. */
  async function openIdbProfile(id) {
    const ctx = await newContext(browser, vp, { idb: true });
    const page = await openPage(ctx, baseUrl, { name: id });
    const drawingA = await addDrawing(page, `b13-plan-A-${W}.svg`, SVG);
    return { ctx, page, drawingA };
  }
  const snap = async (page) => ({ idb: await idbHashes(page), project: await projectState(page) });
  /** The browser's quota manager is given a 1 byte limit for the origin; waits until a probe write really aborts with the browser's own QuotaExceededError. */
  async function goFull(id, ctx, page) {
    const seconds = await goFullIdb(ctx, page);
    const probe = await probeIdb(page);
    evidence.quotaMethod ??= { kind: "Chrome DevTools Protocol Storage.overrideQuotaForOrigin (browser-enforced origin quota, no filler data)", origin: ctx.idb.origin, quotaBytes: 1, perProfile: {} };
    (evidence.quotaMethod.perProfile[`${vp.name}/${id}`] ??= []).push({ secondsUntilEnforced: seconds, probeWrite40000Bytes: probe });
    step(`${id}-storage-full`, `IndexedDB quota 1 byte, enforced after ${seconds} s; a 40000-byte probe write ends: ${JSON.stringify(probe)}`);
    check(`${id}-quota-error-is-real`, `a probe write to IndexedDB aborts with the browser's own error: ${JSON.stringify(probe)}`, probe.outcome === "abort" && probe.name === "QuotaExceededError");
  }
  /** The override is cleared (a call without quotaSize resets the origin to its default quota) before the throwaway profile is discarded. */
  async function closeIdbProfile(ctx) {
    try { await ctx.idb.cdp.send("Storage.overrideQuotaForOrigin", { origin: ctx.idb.origin }); if (evidence.quotaMethod) evidence.quotaMethod.clearedAfterwards = true; } catch { if (evidence.quotaMethod) evidence.quotaMethod.clearedAfterwards = false; }
    rec.browserErrors.push(...ctx.errors.map(squash));
    await ctx.context.close().catch(() => {});
  }
  const reloadIdb = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500); };
  const keepsOld = (before, after, prefix, exceptRewritten = false) => {
    const oldKeys = Object.keys(before).filter((k) => k.startsWith(prefix));
    const moved = oldKeys.filter((k) => !(k in after) || (!exceptRewritten && after[k].sha256 !== before[k].sha256));
    return { oldKeys, moved };
  };

  // ---- I1: a drawing's original bytes (plan content) ----
  await guard("plan", async () => {
    const { ctx, page, drawingA } = await openIdbProfile("plan");
    try {
      const svgB = planSvg(`b13-plan-B-${W}`, 40);
      const before = await snap(page);
      check("plan-previous-data-stored", `drawing A ${drawingA}; ${Object.keys(before.idb).filter((k) => k.startsWith("xray-plan-content-v1/")).length} stored drawing record(s); half-stored before: ${JSON.stringify(halfStored(before.project, before.idb, "drawing"))}`, drawingA === "imported" && halfStored(before.project, before.idb, "drawing").length === 0 && Object.keys(before.idb).some((k) => k.startsWith("xray-plan-content-v1/")));
      step("plan-before-snapshot", `${Object.keys(before.idb).length} IndexedDB records hashed; project lists ${before.project.documents.length} drawings (one is the sample)`);
      await goFull("plan", ctx, page);

      const outcome = await addDrawing(page, `b13-plan-B-${W}.svg`, svgB);
      const text = await recipes.plan.failureText(page);
      const during = await snap(page);
      const diff = diffMaps(before.idb, during.idb);
      check("plan-refused", `choosing drawing B ends: ${outcome}`, outcome !== "imported");
      check("plan-says-so-in-words", `the drawing screen says: "${text}"`, PLAIN.test(text) && UNCHANGED.test(text));
      check("plan-no-raw-exception", `no exception text, empty reason or bare colon in: "${text}"`, !RAW.test(text) && !bareColon(text));
      check("plan-screen-does-not-claim-saved", `drawing list after the refusal: ${JSON.stringify(during.project.documents.map((d) => d.name))}`, !during.project.documents.some((d) => d.name.includes("plan-B")) && !claimsSaved(text));
      check("plan-previous-records-unchanged", `IndexedDB after the refused drawing: ${describeDiff(diff)}`, isSame(diff));
      const half = halfStored(during.project, during.idb, "drawing");
      check("plan-nothing-half-stored", `every drawing the project lists has its bytes in storage: ${half.length ? half.join("; ") : "yes"}`, half.length === 0 && during.project.documents.length === before.project.documents.length);
      step("plan-buttons", `buttons in the drawing notice: ${JSON.stringify(await buttonNames(page.locator(".integrity-notice button,.building-error button")))}`);
      await shot(page, "01-idb-plan-refused.png", "IndexedDB full: the second drawing is refused in words, the first is untouched", page.locator(".integrity-notice,.building-error"));

      await goFreeIdb(ctx, page);
      const retry = await addDrawing(page, `b13-plan-B-${W}.svg`, svgB);
      const after = await snap(page);
      const fresh = Object.keys(after.idb).filter((k) => !(k in before.idb) && k.startsWith("xray-plan-content-v1/projectDocuments/"));
      check("plan-retry-stores-it", `choosing drawing B again ends: ${retry}; new drawing records in storage: ${fresh.length}; bytes SHA-256 equals the file's: ${fresh.map((k) => after.idb[k].bytesSha256 === sha(Buffer.from(svgB))).join(",")}`, retry === "imported" && fresh.length === 1 && after.idb[fresh[0]].bytesSha256 === sha(Buffer.from(svgB)));
      const old = keepsOld(before.idb, after.idb, "xray-plan-content-v1/");
      check("plan-previous-records-intact-after-retry", `${old.oldKeys.length} record(s) stored before the full period: ${old.moved.length ? "CHANGED or lost: " + old.moved.join("; ") : "each still present with the same SHA-256"}`, old.moved.length === 0);
      const halfAfter = halfStored(after.project, after.idb, "drawing");
      check("plan-nothing-half-stored-after-retry", `every listed drawing has its bytes in storage: ${halfAfter.length ? halfAfter.join("; ") : "yes"}`, halfAfter.length === 0);
      await shot(page, "05-idb-plan-retried.png", "space freed: drawing B chosen again is imported (SHA-256 shown is the file's)");

      if (selfWalk) {
        const emptyOutcome = await addDrawing(page, `b13-empty-${W}.svg`, "");
        const emptyText = await recipes.plan.failureText(page);
        const emptyStore = await snap(page);
        check("self-empty-drawing-refused-in-words", `a 0-byte drawing ends: ${emptyOutcome}; the notice says: "${emptyText}"; records: ${describeDiff(diffMaps(after.idb, emptyStore.idb))}`, emptyOutcome !== "imported" && emptyText !== "" && !RAW.test(emptyText) && isSame(diffMaps(after.idb, emptyStore.idb)));
        await goFull("plan-again", ctx, page);
        const sameOutcome = await addDrawing(page, `b13-plan-A-${W}.svg`, SVG);
        const sameText = await recipes.plan.failureText(page);
        const sameStore = await snap(page);
        step("self-stored-drawing-again-while-full", `drawing A (already stored) chosen again while full ends: ${sameOutcome}; notice: "${sameText}"; drawings listed ${emptyStore.project.documents.length} -> ${sameStore.project.documents.length}`);
        check("self-stored-drawing-again-while-full-consistent", `records after: ${describeDiff(diffMaps(emptyStore.idb, sameStore.idb))}; half stored: ${JSON.stringify(halfStored(sameStore.project, sameStore.idb, "drawing"))}; raw text: ${RAW.test(sameText)}`, isSame(diffMaps(emptyStore.idb, sameStore.idb)) && halfStored(sameStore.project, sameStore.idb, "drawing").length === 0 && !RAW.test(sameText));
        await goFreeIdb(ctx, page);
      }
      const settled = await snap(page);
      await reloadIdb(page);
      const reloaded = await snap(page);
      const reloadHalf = halfStored(reloaded.project, reloaded.idb, "drawing");
      check("plan-survives-reload", `after a reload the project lists ${reloaded.project.documents.map((d) => d.name).join(", ")}; both drawings' bytes are in storage with the project's SHA-256: ${reloadHalf.length ? reloadHalf.join("; ") : "yes"}`, ["plan-A", "plan-B"].every((n) => reloaded.project.documents.some((d) => d.name.includes(n))) && reloadHalf.length === 0);
      check("plan-reload-changed-no-record", `IndexedDB across the reload: ${describeDiff(diffMaps(settled.idb, reloaded.idb))}`, isSame(diffMaps(settled.idb, reloaded.idb)));
      step("plan-readiness-after-reload", await storeState(page, (s) => JSON.stringify({ document: s.assetReadiness.document })));
    } finally { await closeIdbProfile(ctx); }
  });

  // ---- I2: a site photo ----
  await guard("photo", async () => {
    const { ctx, page, drawingA } = await openIdbProfile("photo");
    try {
      const pngOne = await makePng(100, 100, 5), pngTwo = await makePng(140, 140, 6);
      const one = await addPhoto(page, `b13-photo-one-${W}.png`, pngOne);
      const before = await snap(page);
      check("photo-previous-data-stored", `drawing A ${drawingA}, photo one ${one}; ${Object.keys(before.idb).filter((k) => k.startsWith("xray-photo-content-v2/project-photo-content/")).length} stored photo record(s); half-stored before: ${JSON.stringify(halfStored(before.project, before.idb, "photo"))}`, one === "added" && halfStored(before.project, before.idb, "photo").length === 0 && Object.keys(before.idb).some((k) => k.startsWith("xray-photo-content-v2/project-photo-content/")));
      step("photo-before-snapshot", `${Object.keys(before.idb).length} IndexedDB records hashed; project lists ${before.project.photos.length} photo`);
      await goFull("photo", ctx, page);

      const outcome = await addPhoto(page, `b13-photo-two-${W}.png`, pngTwo);
      const text = await recipes.photo.failureText(page);
      const during = await snap(page);
      const diff = diffMaps(before.idb, during.idb);
      const cards = await page.locator("section.photo-evidence-panel article.photo-evidence-card").count();
      check("photo-refused", `adding photo two ends: ${outcome}; photo cards on screen: ${cards}`, outcome !== "added" && cards === before.project.activePhotoCount);
      check("photo-says-so-in-words", `the photo panel says: "${text}"`, PLAIN.test(text) && UNCHANGED.test(text));
      check("photo-no-raw-exception", `no exception text, empty reason or bare colon in: "${text}"`, !RAW.test(text) && !bareColon(text));
      check("photo-screen-does-not-claim-saved", `photos the project lists: ${JSON.stringify(during.project.photos.map((p) => p.name))}`, during.project.photos.length === before.project.photos.length && !claimsSaved(text));
      check("photo-previous-records-unchanged", `IndexedDB after the refused photo: ${describeDiff(diff)}`, isSame(diff));
      const half = halfStored(during.project, during.idb, "photo");
      check("photo-nothing-half-stored", `every photo the project lists has its bytes in storage: ${half.length ? half.join("; ") : "yes"}`, half.length === 0);
      step("photo-buttons", `buttons in the photo alert: ${JSON.stringify(await buttonNames(page.locator("section.photo-evidence-panel .photo-evidence-error button")))}`);
      await shot(page, "02-idb-photo-refused.png", "IndexedDB full: the second photo is refused in words, photo one is untouched", page.locator("section.photo-evidence-panel"));

      await goFreeIdb(ctx, page);
      const retry = await addPhoto(page, `b13-photo-two-${W}.png`, pngTwo);
      const after = await snap(page);
      const fresh = Object.keys(after.idb).filter((k) => !(k in before.idb) && k.startsWith("xray-photo-content-v2/project-photo-content/"));
      check("photo-retry-stores-it", `choosing photo two again ends: ${retry}; new photo records in storage: ${fresh.length}; photo bytes SHA-256 equals the file's: ${fresh.map((k) => after.idb[k].bytesSha256 === sha(pngTwo)).join(",")}`, retry === "added" && fresh.length === 1 && after.idb[fresh[0]].bytesSha256 === sha(pngTwo));
      const old = keepsOld(before.idb, after.idb, "xray-photo-content-v2/");
      check("photo-previous-records-intact-after-retry", `${old.oldKeys.length} record(s) stored before the full period: ${old.moved.length ? "CHANGED or lost: " + old.moved.join("; ") : "each still present with the same SHA-256"}`, old.moved.length === 0);
      const halfAfter = halfStored(after.project, after.idb, "photo");
      check("photo-nothing-half-stored-after-retry", `every listed photo has its bytes in storage: ${halfAfter.length ? halfAfter.join("; ") : "yes"}`, halfAfter.length === 0);
      await shot(page, "06-idb-photo-retried.png", "space freed: photo two chosen again is stored next to photo one", page.locator("section.photo-evidence-panel"), "start");

      if (selfWalk) {
        const emptyOutcome = await addPhoto(page, `b13-empty-${W}.png`, Buffer.alloc(0));
        const emptyText = await recipes.photo.failureText(page);
        const emptyStore = await snap(page);
        check("self-empty-photo-refused-in-words", `a 0-byte photo ends: ${emptyOutcome}; the panel says: "${emptyText}"; records: ${describeDiff(diffMaps(after.idb, emptyStore.idb))}`, emptyOutcome !== "added" && emptyText !== "" && !RAW.test(emptyText) && isSame(diffMaps(after.idb, emptyStore.idb)));
        const hugeOutcome = await addPhoto(page, `b13-huge-${W}.png`, Buffer.concat([pngTwo, Buffer.alloc(26 * 1024 * 1024)]));
        const hugeText = await recipes.photo.failureText(page);
        const hugeStore = await snap(page);
        check("self-over-limit-photo-refused-in-words", `a 26 MB photo ends: ${hugeOutcome}; the panel says: "${hugeText.slice(0, 200)}"; records: ${describeDiff(diffMaps(after.idb, hugeStore.idb))}`, hugeOutcome !== "added" && hugeText !== "" && !RAW.test(hugeText) && isSame(diffMaps(after.idb, hugeStore.idb)));
        const dupOutcome = await addPhoto(page, `b13-photo-one-${W}.png`, pngOne);
        const dupStore = await snap(page);
        const dupHalf = halfStored(dupStore.project, dupStore.idb, "photo");
        step("self-duplicate-photo", `the same photo chosen again ends: ${dupOutcome}; photos listed ${after.project.photos.length} -> ${dupStore.project.photos.length}; records ${describeDiff(diffMaps(after.idb, dupStore.idb))}`);
        check("self-duplicate-photo-consistent", `a duplicate photo leaves every listed photo with its stored bytes: ${dupHalf.length ? dupHalf.join("; ") : "yes"}`, dupHalf.length === 0);
        await goFull("photo-again", ctx, page);
        const bigOutcome = await addPhoto(page, `b13-big-${W}.png`, await makePng(700, 1400, 9));
        const bigText = await recipes.photo.failureText(page);
        const bigStore = await snap(page);
        check("self-huge-photo-full-refused-in-words", `a ~3 MB photo while full ends: ${bigOutcome}; says: "${bigText}"; records: ${describeDiff(diffMaps(dupStore.idb, bigStore.idb))}`, bigOutcome !== "added" && PLAIN.test(bigText) && !RAW.test(bigText) && isSame(diffMaps(dupStore.idb, bigStore.idb)) && halfStored(bigStore.project, bigStore.idb, "photo").length === 0);
        await shot(page, "07-self-huge-photo-full.png", "self-walk: a ~3 MB photo while full is refused in words", page.locator("section.photo-evidence-panel .photo-evidence-error"), "start");
        await goFreeIdb(ctx, page);
      }
      const settled = await snap(page);
      await reloadIdb(page);
      const reloaded = await snap(page);
      const reloadHalf = halfStored(reloaded.project, reloaded.idb, "photo");
      check("photo-survives-reload", `after a reload the project lists ${reloaded.project.photos.map((p) => p.name).join(", ")}; their bytes are in storage with the project's SHA-256: ${reloadHalf.length ? reloadHalf.join("; ") : "yes"}`, ["photo-one", "photo-two"].every((n) => reloaded.project.photos.some((p) => p.name.includes(n))) && reloadHalf.length === 0);
      check("photo-reload-changed-no-record", `IndexedDB across the reload: ${describeDiff(diffMaps(settled.idb, reloaded.idb))}`, isSame(diffMaps(settled.idb, reloaded.idb)));
      step("photo-readiness-after-reload", await storeState(page, (s) => JSON.stringify({ photos: s.assetReadiness.photos })));
      await gotoPhotos(page);
      const cardsAfter = await page.locator("section.photo-evidence-panel article.photo-evidence-card").count();
      check("photo-cards-after-reload", `photo cards on screen after the reload: ${cardsAfter} (the open drawing lists ${reloaded.project.activePhotoCount})`, cardsAfter === reloaded.project.activePhotoCount && cardsAfter >= 2);
      await shot(page, "08-idb-photo-after-reload.png", "after a reload the photos are listed and stored", page.locator("section.photo-evidence-panel"), "start");
    } finally { await closeIdbProfile(ctx); }
  });

  // ---- I3: the project material register ----
  await guard("materials", async () => {
    const { ctx, page } = await openIdbProfile("materials");
    try {
      await recipes.materials.setup(page);
      const panel = page.locator('section[aria-label="Project material takeoff"]');
      const matTag = `b13-material-${W}`;
      const before = await snap(page);
      check("materials-previous-data-stored", `the material register was created (Register active drawing): ${Object.keys(before.idb).filter((k) => k.startsWith("xray-project-materials-v1/")).length} stored record(s)`, Object.keys(before.idb).some((k) => k.startsWith("xray-project-materials-v1/")));
      step("materials-before-snapshot", `${Object.keys(before.idb).length} IndexedDB records hashed`);
      await goFull("materials", ctx, page);

      const outcome = await recipes.materials.edit(page, matTag);
      const text = await recipes.materials.failureText(page);
      const panelText = squash(await panel.innerText());
      const during = await snap(page);
      const diff = diffMaps(before.idb, during.idb);
      check("materials-refused", `saving the physical material ends: ${outcome}`, outcome === "alert");
      check("materials-says-so-in-words", `the material panel says: "${text}"`, PLAIN.test(text) && UNCHANGED.test(text));
      check("materials-no-raw-exception", `no exception text, empty reason or bare colon in: "${text}"`, !RAW.test(text) && !bareColon(text));
      check("materials-screen-does-not-claim-saved", `the panel after the refusal ${/Project material inventory saved\./.test(panelText) ? "still says the inventory is saved" : "does not say the inventory is saved"}`, !/Project material inventory saved\./.test(panelText));
      check("materials-previous-records-unchanged", `IndexedDB after the refused material: ${describeDiff(diff)}`, isSame(diff));
      const kept = await recipes.materials.typedKept(page, matTag);
      check("materials-typed-work-kept", `the description typed before the refusal is still in the form: ${kept}`, kept);
      step("materials-buttons", `buttons in the material panel alert: ${JSON.stringify(await buttonNames(panel.locator('[role="alert"] button')))}; Save physical material present: ${(await panel.getByRole("button", { name: "Save physical material", exact: true }).count()) > 0}`);
      await shot(page, "03-idb-materials-refused.png", "IndexedDB full: the material register save is refused in words", panel.locator('[role="alert"]'), "start");
      await shot(page, "03b-idb-materials-typed-work-kept.png", "IndexedDB full: the material typed before the refusal is still in the form, ready to be saved again", panel.getByLabel("Description", { exact: true }), "center");

      await goFreeIdb(ctx, page);
      const clicked = await tryClick(panel.getByRole("button", { name: "Save physical material", exact: true }));
      await page.waitForTimeout(1500);
      const stored = await recipes.materials.stored(page);
      const applied = recipes.materials.applied(stored, matTag);
      check("materials-retry-stores-it", `after space is freed, Save physical material pressed again (clickable: ${clicked}) stores the material: ${applied}`, applied);
      const after = await snap(page);
      const old = keepsOld(before.idb, after.idb, "xray-project-materials-v1/", true);
      check("materials-previous-records-intact-after-retry", `${old.oldKeys.length} register record(s) stored before the full period: ${old.moved.length ? "lost: " + old.moved.join("; ") : "still present (the register itself is rewritten by the retried save)"}`, old.moved.length === 0);
      await shot(page, "04-idb-materials-retried.png", "space freed: the same material saved with the same button", panel.getByText("KEY-" + matTag).first(), "start");

      const settled = await snap(page);
      await reloadIdb(page);
      const reloaded = await snap(page);
      const matReload = recipes.materials.applied(await recipes.materials.stored(page), matTag);
      check("materials-survives-reload", `after a reload the material register holds ${matTag}: ${matReload}`, matReload);
      check("materials-reload-changed-no-record", `IndexedDB across the reload: ${describeDiff(diffMaps(settled.idb, reloaded.idb))}`, isSame(diffMaps(settled.idb, reloaded.idb)));
    } finally { await closeIdbProfile(ctx); }
  });

  // ================= Phase L: localStorage full, the source takeoff (three modules, each in its own fresh browser profile so one module's refusal cannot colour the next) =================
  /** A fresh profile with the synthetic drawing open and the source takeoff mounted; the first save (Save inventory) is made with room when `seed` says so. */
  async function mountTakeoff(id, seed) {
    const ctx = await newContext(browser, vp, {});
    const page = await openPage(ctx, baseUrl, { name: id });
    await openDrawing(page, `b13-local-${id}-${W}.svg`);
    await recipes.srctakeoff.setup(page);
    const r = takeoffRegion(page);
    if (seed) { await r.getByRole("button", { name: "Save inventory", exact: true }).click(); await page.waitForTimeout(900); }
    return { ctx, page, r };
  }
  const takeoffKeys = (page) => readLocal(page, "xray:source-takeoff:v1:");
  const hashesOf = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, sha(v)]));
  const statusOf = async (r) => squash(await r.locator("p.takeoff-save-status").innerText().catch(() => ""));
  const reloadReady = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary !== null, null, { timeout: 60000 }); await page.waitForTimeout(2500); };

  // ---- L1: inventory, the first save (nothing stored yet) ----
  await guard("inventory", async () => {
    const { ctx, page, r } = await mountTakeoff("inventory", false);
    try {
      step("inventory-mounted", `status: "${await statusOf(r)}"; stored source takeoff records: ${Object.keys(await takeoffKeys(page)).length}`);
      const before = await localHashes(page);
      const fill = await fillLocal(page);
      step("inventory-local-full", `localStorage filled: ${fill.chunks} chunks, writes that grow a record can still fit: ${fill.anySlackLeft}`);
      check("local-storage-is-full", `a write that grows a record cannot fit: ${!fill.anySlackLeft}`, !fill.anySlackLeft);
      await r.getByRole("button", { name: "Save inventory", exact: true }).click(); await page.waitForTimeout(900);
      const status = await statusOf(r), alert = await texts(r.locator("div.takeoff-notice[role=alert]"));
      const diff = diffMaps(before, await localHashes(page));
      check("inventory-says-so-in-words", `beside the button: "${status}"; in the alert: "${alert}"`, PLAIN.test(status) && PLAIN.test(alert) && UNCHANGED.test(status));
      check("inventory-no-raw-exception", `no exception text, storage key, empty reason or bare colon in: "${status} | ${alert}"`, !RAW.test(`${status} ${alert}`) && !/xray:/.test(`${status} ${alert}`) && !bareColon(status));
      check("inventory-screen-does-not-claim-saved", `status after the refusal: "${status}"`, !claimsSaved(status));
      check("inventory-previous-records-unchanged", `every localStorage record: ${describeDiff(diff)}; source takeoff records stored: ${Object.keys(await takeoffKeys(page)).length}`, isSame(diff) && Object.keys(await takeoffKeys(page)).length === 0);
      step("inventory-buttons", `buttons in the alert: ${JSON.stringify(await buttonNames(r.locator("div.takeoff-notice[role=alert] button")))}; Save inventory enabled: ${await r.getByRole("button", { name: "Save inventory", exact: true }).isEnabled()}`);
      await shot(page, "09-local-inventory-refused.png", "localStorage full: Save inventory is refused in words, nothing is stored", r.locator("p.takeoff-save-status"));
      await freeLocal(page);
      const clicked = await tryClick(r.getByRole("button", { name: "Save inventory", exact: true })); await page.waitForTimeout(900);
      const stored = await takeoffKeys(page), after = await statusOf(r);
      check("inventory-retry-stores-it", `Save inventory pressed again (clickable: ${clicked}); stored source takeoff records: ${Object.keys(stored).length}; status: "${after}"`, Object.keys(stored).length === 1 && /Saved to this project/.test(after));
      await reloadReady(page);
      const reloaded = await takeoffKeys(page);
      check("inventory-survives-reload", `after a reload the stored source takeoff exists (${Object.keys(reloaded).length} record) and is the last saved copy: ${JSON.stringify(hashesOf(reloaded)) === JSON.stringify(hashesOf(stored))}`, Object.keys(reloaded).length === 1 && JSON.stringify(hashesOf(reloaded)) === JSON.stringify(hashesOf(stored)));
      rec.browserErrors.push(...ctx.errors.map(squash));
    } finally { await ctx.context.close().catch(() => {}); }
  });

  // ---- L2: a counted group (an update of the stored record) ----
  await guard("group", async () => {
    const { ctx, page, r } = await mountTakeoff("group", true);
    try {
      const previous = await takeoffKeys(page), previousHash = hashesOf(previous);
      step("group-previous", `a first save was made with room: ${Object.keys(previous).length} stored source takeoff record, status "${await statusOf(r)}"`);
      const noteField = r.getByLabel("Count / review note", { exact: true });
      const noteTag = `b13-group-note-${W}`;
      await noteField.scrollIntoViewIfNeeded(); await noteField.click(); await noteField.fill(noteTag);
      const before = await localHashes(page);
      await fillLocal(page);
      await r.getByRole("button", { name: "Save group", exact: true }).click(); await page.waitForTimeout(900);
      const beside = await texts(r.getByTestId("takeoff-group-save-failure")), status = await statusOf(r);
      const diff = diffMaps(before, await localHashes(page));
      const now = await takeoffKeys(page);
      check("group-says-so-in-words", `beside the button: "${beside}"; status: "${status}"`, PLAIN.test(beside) && PLAIN.test(status) && UNCHANGED.test(beside));
      check("group-no-raw-exception", `no exception text, storage key, empty reason or bare colon in: "${beside} | ${status}"`, !RAW.test(`${beside} ${status}`) && !/xray:/.test(`${beside} ${status}`) && !bareColon(status));
      check("group-screen-does-not-claim-saved", `status after the refusal: "${status}"`, !claimsSaved(status));
      check("group-previous-records-unchanged", `every localStorage record: ${describeDiff(diff)}; the stored takeoff is the one saved before (SHA-256 ${Object.values(now).map((v) => sha(v).slice(0, 12)).join(",") || "none"} vs ${Object.values(previousHash).map((h) => h.slice(0, 12)).join(",")})`, isSame(diff) && Object.keys(now).length === 1 && Object.entries(now).every(([k, v]) => previousHash[k] === sha(v)));
      check("group-typed-work-kept", `the note typed before the refusal is still in the box: ${await noteField.inputValue()}`, (await noteField.inputValue()) === noteTag);
      await shot(page, "10-local-group-refused.png", "localStorage full: Save group is refused in words, the stored takeoff is untouched, the typed note is kept", r.getByTestId("takeoff-group-save-failure"));
      await freeLocal(page);
      const clicked = await tryClick(r.getByRole("button", { name: "Save group", exact: true })); await page.waitForTimeout(900);
      const stored = await takeoffKeys(page);
      check("group-retry-stores-it", `Save group pressed again (clickable: ${clicked}); the stored takeoff holds the note: ${Object.values(stored).some((v) => v.includes(noteTag))}; status: "${await statusOf(r)}"`, Object.values(stored).some((v) => v.includes(noteTag)));
      await reloadReady(page);
      await recipes.srctakeoff.setup(page);
      const r2 = takeoffRegion(page);
      const noteBack = await r2.getByLabel("Count / review note", { exact: true }).inputValue().catch(() => "");
      const reloaded = await takeoffKeys(page);
      check("group-survives-reload", `after a reload the stored takeoff holds the note (${Object.values(reloaded).some((v) => v.includes(noteTag))}) and the screen shows it: "${noteBack}"`, Object.values(reloaded).some((v) => v.includes(noteTag)) && noteBack === noteTag);
      await shot(page, "11-local-group-after-reload.png", "after a reload the saved group note is back in the box", r2.getByLabel("Count / review note", { exact: true }));
      rec.browserErrors.push(...ctx.errors.map(squash));
    } finally { await ctx.context.close().catch(() => {}); }
  });

  // ---- L3: a material line (another update of the stored record) ----
  await guard("material", async () => {
    const { ctx, page, r } = await mountTakeoff("material", true);
    try {
      const previous = await takeoffKeys(page), previousHash = hashesOf(previous);
      step("material-previous", `a first save was made with room: ${Object.keys(previous).length} stored source takeoff record`);
      await r.getByRole("button", { name: "Materials & storage", exact: true }).click(); await page.waitForTimeout(500);
      await r.getByRole("button", { name: /Add material/ }).click(); await page.waitForTimeout(400);
      const matTag = `b13-line-${W}`;
      await r.getByLabel("Stock code / order line").fill(`SC-${W}`);
      await r.getByLabel("Material description").fill(matTag);
      await r.getByLabel("Stock quantity").fill("4");
      await r.getByLabel("Schedule / order / supplier reference").fill("Synthetic schedule line");
      const before = await localHashes(page);
      await fillLocal(page);
      await r.getByRole("button", { name: "Save material", exact: true }).click(); await page.waitForTimeout(900);
      const alert = await texts(r.locator("form.material-editor [role=alert]"));
      const diff = diffMaps(before, await localHashes(page));
      const now = await takeoffKeys(page);
      const panelText = squash(await r.locator("section.material-register").innerText());
      check("material-says-so-in-words", `in the material form: "${alert}"`, PLAIN.test(alert) && UNCHANGED.test(alert));
      check("material-no-raw-exception", `no exception text, storage key, empty reason or bare colon in: "${alert}"`, !RAW.test(alert) && !/xray:/.test(alert) && !bareColon(alert));
      check("material-screen-does-not-claim-saved", `the register after the refusal ${/Material saved to this project/.test(panelText) ? "says the material was saved" : "does not say the material was saved"}; lines listed: ${await r.locator(".material-line").count()}`, !/Material saved to this project/.test(panelText) && (await r.locator(".material-line").count()) === 0);
      check("material-previous-records-unchanged", `every localStorage record: ${describeDiff(diff)}; the stored takeoff is the one saved before (SHA-256 ${Object.values(now).map((v) => sha(v).slice(0, 12)).join(",") || "none"} vs ${Object.values(previousHash).map((h) => h.slice(0, 12)).join(",")})`, isSame(diff) && Object.keys(now).length === 1 && Object.entries(now).every(([k, v]) => previousHash[k] === sha(v)));
      const kept = await r.getByLabel("Material description").inputValue().catch(() => "(form gone)");
      check("material-typed-work-kept", `the description typed before the refusal is still in the form: ${kept}`, kept === matTag);
      await shot(page, "12-local-material-refused.png", "localStorage full: Save material is refused in words, the stored takeoff is untouched, the typed line is kept", r.locator("form.material-editor [role=alert]"), "end");
      await freeLocal(page);
      const clicked = await tryClick(r.getByRole("button", { name: "Save material", exact: true })); await page.waitForTimeout(900);
      const stored = await takeoffKeys(page);
      check("material-retry-stores-it", `Save material pressed again (clickable: ${clicked}); the stored takeoff holds the line: ${Object.values(stored).some((v) => v.includes(matTag))}`, Object.values(stored).some((v) => v.includes(matTag)));
      await reloadReady(page);
      await recipes.srctakeoff.setup(page);
      const r2 = takeoffRegion(page);
      await r2.getByRole("button", { name: "Materials & storage", exact: true }).click(); await page.waitForTimeout(500);
      const lines = await texts(r2.locator(".material-line"));
      const reloaded = await takeoffKeys(page);
      check("material-survives-reload", `after a reload the stored takeoff holds the line (${Object.values(reloaded).some((v) => v.includes(matTag))}) and the screen lists "${lines.slice(0, 120)}"`, Object.values(reloaded).some((v) => v.includes(matTag)) && lines.includes(matTag));
      await shot(page, "13-local-material-after-reload.png", "after a reload the saved material line is listed", r2.locator("section.material-register"));
      rec.browserErrors.push(...ctx.errors.map(squash));
    } finally { await ctx.context.close().catch(() => {}); }
  });
  rec.result = rec.checks.every((c) => c.pass) ? "PASS" : "FAIL";
  return rec;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Break and restore
// ---------------------------------------------------------------------------------------------------------------------------------
const served = async (file) => { const res = await fetch(new URL("/" + file, baseUrl)); return res.ok ? await res.text() : ""; };
async function waitServed(file, marker, wantPresent) {
  for (let i = 0; i < 40; i++) { if ((await served(file)).includes(marker) === wantPresent) return true; await new Promise((r) => setTimeout(r, 500)); }
  return false;
}
function applyBreaks(variant) {
  const saved = [];
  for (const e of variant.edits) {
    const abs = join(repoRoot, e.file);
    let entry = saved.find((s) => s.file === e.file);
    const bytes = entry ? entry.bytes : readFileSync(abs);
    if (!entry) { entry = { file: e.file, abs, bytes, sha: sha(bytes) }; saved.push(entry); }
    const text = readFileSync(abs, "utf8");
    const count = text.split(e.find).length - 1;
    if (count !== 1) throw new Error(`${e.file}: the text to break occurs ${count} times (need exactly 1): ${e.find}`);
    writeFileSync(abs, text.replace(e.find, () => e.replace));
  }
  return saved;
}
function restoreBreaks(saved) {
  const report = [];
  for (const s of saved) { writeFileSync(s.abs, s.bytes); report.push({ file: s.file, sha256Before: s.sha, sha256After: sha(readFileSync(s.abs)), restored: sha(readFileSync(s.abs)) === s.sha }); }
  return report;
}

// ---------------------------------------------------------------------------------------------------------------------------------
let saved = [], restore = null, browser = null;
const restoreNow = () => { if (saved.length && !restore) restore = restoreBreaks(saved); };
process.on("SIGINT", () => { restoreNow(); process.exit(130); });
try {
  if (evidence.source.changes !== "") throw new Error("refusing to start: the working tree has changes outside this proof folder:\n" + evidence.source.changes);
  const variant = variantName ? VARIANTS[variantName] : null;
  if (variantName && !variant) throw new Error("unknown variant " + variantName + "; known: " + Object.keys(VARIANTS).join(", "));
  if (variant) {
    saved = applyBreaks(variant);
    evidence.break = { variant: variantName, what: variant.what, edits: variant.edits.map((e) => ({ file: e.file, replaced: e.find, with: e.replace })), diffWhileBroken: git(["diff", "--stat", "--", "src"]) };
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, true))) throw new Error(`the dev server does not serve the break for ${e.file}`);
    evidence.break.servedBroken = true;
  }
  if (argv.includes("--dry")) {
    // anchors found exactly once, the break served by the dev server, then restored and served restored: no browser, no evidence file
    if (!variant) throw new Error("--dry needs --expect-red=<variant>");
    restore = restoreBreaks(saved);
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, false))) throw new Error("still served broken: " + e.file);
    console.log("dry run ok:", variantName, JSON.stringify(restore.map((r) => ({ file: r.file, restored: r.restored }))));
    process.exit(0);
  }
  browser = await chromium.launch({ headless: true });
  // the two sizes run side by side, each in its own browser profiles
  const recs = await Promise.all(viewports.filter((vp) => !only || vp.name.startsWith(only)).map((vp) => journey(browser, vp)));
  for (const rec of recs) {
    evidence.runs.push(rec);
    evidence.browserErrors.push(...rec.browserErrors.map((e) => `${rec.name}: ${e}`));
    console.log(`[${rec.name}] ${rec.result}: ${rec.checks.filter((c) => c.pass).length}/${rec.checks.length} checks`);
  }
  await browser.close(); browser = null;
  if (variant) {
    restore = restoreBreaks(saved);
    evidence.break.restore = restore;
    for (const e of variant.edits) if (!(await waitServed(e.file, e.marker, false))) throw new Error(`the dev server still serves the break for ${e.file}`);
    evidence.break.servedRestored = true;
    evidence.break.diffAfterRestore = git(["diff", "--stat", "--", "src"]) ?? "";
  }
  evidence.source.changesAfterRun = outsideChanges();
  evidence.finishedAt = new Date().toISOString();
  const failedPerRun = evidence.runs.map((r) => ({ run: r.name, failed: r.checks.filter((c) => !c.pass).map((c) => c.id) }));
  if (!variant) {
    const bad = failedPerRun.filter((f) => f.failed.length);
    evidence.result = bad.length === 0 && evidence.source.changesAfterRun === "" ? "PASS" : "FAIL";
    if (bad.length) evidence.failure = clean(JSON.stringify(bad));
    if (evidence.browserErrors.length) { evidence.result = "FAIL"; evidence.failure = clean("browser errors: " + evidence.browserErrors.slice(0, 3).join(" | ")); }
  } else {
    const want = [...variant.expect].sort();
    const verdicts = failedPerRun.map((f) => ({ run: f.run, failed: [...f.failed].sort(), missed: want.filter((id) => !f.failed.includes(id)), unexpected: f.failed.filter((id) => !want.includes(id)) }));
    evidence.expectedRed = want; evidence.verdicts = verdicts;
    const restoredOk = restore.every((r) => r.restored) && evidence.break.diffAfterRestore === "" && evidence.source.changesAfterRun === "";
    evidence.result = verdicts.every((v) => v.missed.length === 0 && v.unexpected.length === 0) && restoredOk ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-AS-DECLARED";
    if (evidence.result !== "EXPECTED-RED-CONFIRMED") evidence.failure = clean(JSON.stringify({ verdicts: verdicts.map((v) => ({ run: v.run, missed: v.missed, unexpected: v.unexpected })), restoredOk }));
  }
} catch (error) {
  evidence.result = "ERROR"; evidence.failure = clean(error instanceof Error ? error.stack ?? error.message : error);
  try { await browser?.close(); } catch { /* ignore */ }
  restoreNow();
  if (restore) { evidence.break = { ...(evidence.break ?? {}), restore, diffAfterRestore: git(["diff", "--stat", "--", "src"]) ?? "" }; }
  console.error(evidence.failure);
} finally {
  restoreNow();
  mkdirSync(dirname(resultPath), { recursive: true });
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  const total = evidence.runs.reduce((a, r) => a + r.checks.length, 0), failed = evidence.runs.reduce((a, r) => a + r.checks.filter((c) => !c.pass).length, 0);
  console.log(`${evidence.schema} ${evidence.result}: ${evidence.runs.length} size(s), ${total} checks, ${failed} red, ${evidence.screenshots.length} captures${evidence.failure ? " | " + evidence.failure.slice(0, 600) : ""}`);
  process.exitCode = evidence.result === "PASS" || evidence.result === "EXPECTED-RED-CONFIRMED" ? 0 : 1;
}
