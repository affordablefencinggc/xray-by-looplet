// B-03 "Save As and duplicate": "Copy gets new identity without sharing mutable records."  (wk-b02, 2026-11-06)
//
// One journey, read by an independent reader. The reader dumps EVERYTHING the browser stores for this origin (every localStorage key and value, every IndexedDB database, object store
// and record with its bytes hashed) before and after each step and classifies each record by which project id its key or its text mentions. Nothing here asks the app what it copied.
//   - the copy has a new identity (a new id, the typed name) and no record of the copy mentions the source, and no key is held by both;
//   - after the duplicate every record of the source is byte for byte what it was; after each edit of the copy (name, takeoff item, sheet name, price line, photo, colour) every record
//     of the source is untouched, and the other way round after each edit of the source;
//   - deleting a project permanently leaves every record of the others (localStorage and IndexedDB, drawing and photo bytes included) untouched, in both directions;
//   - ugly cases: empty and blank names, Cancel, a reload with the review open, real full storage (refused in words, nothing left behind, then the same copy works), a double click, a
//     copy named exactly like the source, a 250-character name, a copy of a copy.
//   Edits are real clicks and typed keys; page.evaluate only READS (the dump) and sets up the failure (fills storage).
//
//   node b03-copy-isolation.mjs <base url> [--tag=<label>] [--viewport=desktop|tablet]
//   node b03-copy-isolation.mjs <base url> --expect-red=<variant>       one deliberate one-line break, both sizes, restored byte for byte
//   node b03-copy-isolation.mjs <base url> --look=<folder> --sizes=390x844,820x1180    look-only: the Save a copy review at other sizes, captures kept outside the repository
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { clean, fillLocal, freeLocal, newContext, openPage, squash } from "../../2026-11-05-b13-indexeddb-full/browser/lib.mjs";

const browserDir = dirname(fileURLToPath(import.meta.url));
const packageDir = dirname(browserDir);
const repoRoot = join(packageDir, "..", "..", "..");
const FOLDER = "proof/growth/2026-11-06-b03-save-as-duplicate";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const argv = process.argv.slice(2);
const arg = (name) => (argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8124/";
const variantName = arg("expect-red");
const tag = arg("tag") || "green";
const vpOnly = arg("viewport");
const lookDir = arg("look");
const sizesArg = arg("sizes");
const label = variantName ? `expect-red-${variantName}` : lookDir ? "look" : tag;
const PLAN = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const RATES = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const PNG_A = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const PNG_B = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const allViewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const viewports = (sizesArg ? sizesArg.split(",").map((s) => { const [width, height] = s.split("x").map(Number); return { name: `look-${width}x${height}`, width, height }; }) : allViewports).filter((vp) => !vpOnly || vp.name.startsWith(vpOnly));

// ---------------------------------------------------------------------------------------------------------------------------------
// The deliberate breaks (one single-line anchor each, asserted to occur exactly once, restored byte for byte). The declared predictions are in predicted-red.json.
// ---------------------------------------------------------------------------------------------------------------------------------
const VARIANTS = {
  // Layer: the module copy writes the copy's record into the SOURCE's key as well (the aliasing a shared record would be).
  "copy-writes-source": {
    what: "src/studio/projectDuplicateModules.ts: every copied record is also written under the source's key",
    edits: [{ file: "src/studio/projectDuplicateModules.ts", find: "    storage.setItem(key, text);\n    writtenKeys.push(key);", replace: "    storage.setItem(key, text); globalThis.B03_BREAK = true; storage.setItem(key.split(encodeURIComponent(target.id)).join(encodeURIComponent(source.id)), text);\n    writtenKeys.push(key);", marker: "B03_BREAK" }],
  },
  // Layer: the module copy keeps the source's identity inside the record (the copy would claim to be the source).
  "module-identity-kept": {
    what: "src/studio/projectDuplicateModules.ts: the rewritten record keeps the source's identity",
    edits: [{ file: "src/studio/projectDuplicateModules.ts", find: "    const text = JSON.stringify({ ...record, [field]: target.id });", replace: "    globalThis.B03_BREAK = true; const text = JSON.stringify({ ...record });", marker: "B03_BREAK" }],
  },
  // Layer: the new identity. Every copy gets the same id.
  "identity-fixed": {
    what: "src/studio/ProjectLibrary.tsx: every copy gets the same project id",
    edits: [{ file: "src/studio/ProjectLibrary.tsx", find: "      const id = `job-${crypto.randomUUID()}`;", replace: "      globalThis.B03_BREAK = true; const id = \"job-b03-fixed-copy-id\";", marker: "B03_BREAK" }],
  },
  // Layer: the display of a refused copy. A record that fails its checks is shown as the raw JSON again.
  "display-raw": {
    what: "src/studio/projectFailureText.ts: a record check failure is shown as its raw message again",
    edits: [{ file: "src/studio/projectFailureText.ts", find: "  if (isRecordCheckFailure(failure)) return RECORD_CHECK_SENTENCES[action];", replace: "  globalThis.B03_BREAK = true; if (false && isRecordCheckFailure(failure)) return RECORD_CHECK_SENTENCES[action];", marker: "B03_BREAK" }],
  },
  // Layer: the history restart of the copy (commit 256dcb98c). A renamed project cannot be copied again.
  "registry-history-fix-removed": {
    what: "src/studio/projectRegistry.ts: the kept document workspaces' histories are not restarted",
    edits: [{ file: "src/studio/projectRegistry.ts", find: "    workspace.revisionHistory = [];", replace: "    globalThis.B03_BREAK = true;", marker: "B03_BREAK" }],
  },
  // Layer: the undo of a refused copy. What was already written stays behind.
  "undo-off": {
    what: "src/studio/ProjectLibrary.tsx: a refused copy is not undone",
    edits: [{ file: "src/studio/ProjectLibrary.tsx", find: "      if (cleanup) await cleanup().catch(() => undefined);", replace: "      globalThis.B03_BREAK = true; if (false && cleanup) await cleanup().catch(() => undefined);", marker: "B03_BREAK" }],
  },
};
const PREDICTED = {};
try { Object.assign(PREDICTED, JSON.parse(readFileSync(join(browserDir, "predicted-red.json"), "utf8"))); } catch { /* declared in predicted-red.json before the red runs */ }
if (variantName && !(variantName in PREDICTED)) throw new Error(`no declared prediction for ${variantName} in predicted-red.json`);
if (variantName && !VARIANTS[variantName]) throw new Error(`unknown variant ${variantName}; known: ${Object.keys(VARIANTS).join(", ")}`);

const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const MINE = ["proof/growth/2026-11-06-b02-save-feedback", "proof/growth/2026-11-06-b03-save-as-duplicate", "proof/growth/2026-11-06-b02-journal-ripple", "proof/growth/2026-11-07-libfix-rerun-b03", "proof/growth/2026-11-07-libfix-rerun-b03-derived"];
const outsideChanges = () => git(["status", "--porcelain", "--", ".", ...MINE.map((m) => `:(exclude)${m}`)]) ?? "";
const SOURCE_PATHS = ["src/studio/ProjectLibrary.tsx", "src/studio/projectDuplicateModules.ts", "src/studio/projectRegistry.ts", "src/studio/pricing/projectDuplicatePriceBooks.ts", "src/studio/projectRecycleBin.ts", "src/studio/projectData.ts"];
const evidence = {
  schema: "xray.b03.copy-isolation/v1", mode: variantName ? "expect-red" : lookDir ? "look" : "green", variant: variantName || null, tag, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/b03-copy-isolation.mjs", sha256: sha(readFileSync(fileURLToPath(import.meta.url))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: outsideChanges(), codeChanges: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" },
  fixtures: { plan: sha(readFileSync(join(repoRoot, PLAN))), rates: sha(readFileSync(join(repoRoot, RATES))) },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const resultPath = join(browserDir, `${label}.json`);
const shotRoot = lookDir ? (isAbsolute(lookDir) ? lookDir : join(packageDir, lookDir)) : join(packageDir, `runs-${label}`);
rmSync(shotRoot, { recursive: true, force: true });

// ---------------------------------------------------------------------------------------------------------------------------------
// The independent reader: everything stored for this origin.
// ---------------------------------------------------------------------------------------------------------------------------------
const dumpAll = (page) => page.evaluate(async () => {
  const hex = async (u8) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", u8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const ser = async (v) => {
    if (v instanceof ArrayBuffer) return { ab: await hex(new Uint8Array(v)), n: v.byteLength };
    if (ArrayBuffer.isView(v)) return { view: await hex(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)), n: v.byteLength };
    if (typeof Blob !== "undefined" && v instanceof Blob) return { blob: await hex(new Uint8Array(await v.arrayBuffer())), n: v.size, type: v.type };
    if (Array.isArray(v)) return Promise.all(v.map(ser));
    if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await ser(x); return o; }
    return v;
  };
  const out = { local: {}, idb: {} };
  for (const k of Object.keys(localStorage)) out.local[k] = localStorage.getItem(k);
  for (const { name } of await indexedDB.databases()) {
    const stores = {};
    await new Promise((resolve) => {
      const r = indexedDB.open(name);
      r.onerror = () => resolve();
      r.onsuccess = async () => {
        const db = r.result, names = [...db.objectStoreNames];
        for (const st of names) {
          const rows = await new Promise((res) => { const tx = db.transaction(st, "readonly"), os = tx.objectStore(st), all = os.getAll(), keys = os.getAllKeys(); tx.oncomplete = () => res({ values: all.result, keys: keys.result }); tx.onerror = () => res({ values: [], keys: [] }); });
          const rec = {};
          for (let i = 0; i < rows.keys.length; i += 1) rec[JSON.stringify(rows.keys[i])] = JSON.stringify(await ser(rows.values[i]));
          stores[st] = rec;
        }
        db.close(); resolve();
      };
    });
    out.idb[name] = stores;
  }
  return out;
});
/** Flatten a dump into records {where, key, text}. */
const records = (d) => {
  const out = [];
  for (const [key, text] of Object.entries(d.local)) out.push({ where: "local", key, text });
  for (const [db, stores] of Object.entries(d.idb)) for (const [st, rows] of Object.entries(stores)) for (const [key, text] of Object.entries(rows)) out.push({ where: `idb:${db}/${st}`, key, text });
  return out;
};
const rid = (r) => `${r.where}|${r.key}`;
const mentions = (r, pid) => r.key.includes(pid) || r.key.includes(encodeURIComponent(pid)) || r.text.includes(pid) || r.text.includes(encodeURIComponent(pid));
const UI_PREF = /^xray:(last-pane|top-row|design-mode|sheets-layout|assistant-(rail|panel|tab-ui|project-ui)|next-steps|onboarding|visual-settings|plan-model-split|draftsman-dock)|^xray\.rail-layout|^loglevel|^xray:assistant-project-tabs/;
/** Records that legitimately change when the open project changes: the registry, the active slot, the recovery journal, screen preferences. */
const special = (r) => r.where === "local" && (r.key === "xray:projects:v1" || r.key === "xray:fencing-job:v2" || r.key.startsWith("xray.recovery-journal") || UI_PREF.test(r.key));
const diffRecords = (before, after, keep) => {
  const a = new Map(records(before).filter(keep).map((r) => [rid(r), r.text])), b = new Map(records(after).filter(keep).map((r) => [rid(r), r.text]));
  const out = [];
  for (const [k, t] of a) { if (!b.has(k)) out.push(`removed ${k}`); else if (b.get(k) !== t) out.push(`changed ${k}`); }
  for (const k of b.keys()) if (!a.has(k)) out.push(`added ${k}`);
  return out;
};
const shelfKey = (pid) => `xray:project-shelf:v1:${pid}`;
/** The project record of `pid`: the active slot when it holds that project, else its shelf copy. */
const projectRecord = (d, pid) => { const active = d.local["xray:fencing-job:v2"]; if (active) { try { if (JSON.parse(active).id === pid) return active; } catch { /* not json */ } } return d.local[shelfKey(pid)] ?? null; };
const registryEntries = (d) => { try { return JSON.parse(d.local["xray:projects:v1"]).entries; } catch { return []; } };
const registryIds = (d) => registryEntries(d).map((e) => e.id);
const registryEntry = (d, pid) => registryEntries(d).find((e) => e.id === pid) ?? null;
/** Everything about project `pid` that must not move when another project is copied, edited or deleted. */
const untouched = (before, after, pid) => {
  const d = diffRecords(before, after, (r) => !special(r) && mentions(r, pid) && r.key !== shelfKey(pid));
  const pb = projectRecord(before, pid), pa = projectRecord(after, pid);
  if (pb !== null && pa !== pb) d.push(`changed the project record of ${pid.slice(0, 12)}`);
  return d;
};
const family = (key, pid) => key.split(pid).join("<ID>").split(encodeURIComponent(pid)).join("<ID>");
const familiesOf = (d, pid) => [...new Set(records(d).filter((r) => r.where === "local" && !special(r) && r.key !== shelfKey(pid) && (r.key.includes(pid) || r.key.includes(encodeURIComponent(pid)))).map((r) => family(r.key, pid)))].sort();
const idbCount = (d, pid, match) => records(d).filter((r) => r.where.startsWith("idb:") && match.test(r.where) && (r.key.includes(pid) || r.text.includes(pid))).length;

// ---------------------------------------------------------------------------------------------------------------------------------
// Screen helpers (real clicks and keys)
// ---------------------------------------------------------------------------------------------------------------------------------
async function typeInto(page, locator, text) { await locator.click(); await page.keyboard.press("Control+A"); if (text === "") await page.keyboard.press("Backspace"); else await page.keyboard.type(text); }
const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, imported: j.documents.filter((d) => d.source !== "sample").length, photos: j.photos.length, items: (j.takeoffItems || []).map((i) => i.name) }; });
const readiness = (page) => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { document: s.assetReadiness.document.state, photos: Object.values(s.assetReadiness.photos).map((p) => p.state) }; });
async function waitJob(page, pid) { await page.waitForFunction(async (want) => (await import("/src/studio/store.ts")).useStudio.getState().job.id === want, pid, { timeout: 90000 }); await page.waitForTimeout(2500); }
async function openLibrary(page) {
  if (await page.locator(".project-library").count()) return;
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function closeDialog(page) {
  for (let i = 0; i < 3; i += 1) {
    const closers = page.locator('button[aria-label^="Close "]:visible');
    if (!(await closers.count())) break;
    const names = await closers.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    if (!names.some((n) => /^Close Project/.test(n))) break;
    await closers.last().click();
    await page.waitForTimeout(500);
  }
}
const row = (page, pid) => page.locator(".project-library li", { has: page.locator("code", { hasText: pid }) });
async function renameProject(page, name) {
  await closeDialog(page);
  await page.locator("button.project-name").click();
  const input = page.getByRole("textbox", { name: "Project name" });
  await input.waitFor();
  await typeInto(page, input, name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForTimeout(700);
  await closeDialog(page);
}
async function addItem(page, text) {
  await closeDialog(page);
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.waitForTimeout(1200);
  await typeInto(page, page.getByPlaceholder("e.g. Boundary fence"), text);
  await page.getByRole("button", { name: "Add item" }).click();
  await page.waitForTimeout(900);
}
async function openSheets(page) {
  await closeDialog(page);
  const visible = () => page.locator('button[aria-label^="Rename "]').first().isVisible().catch(() => false);
  if (await visible()) return;
  const controls = page.getByRole("button", { name: "Sheet controls", exact: true });
  if (!(await controls.count())) { await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(600); }
  await controls.first().click();
  await page.locator('button[aria-label^="Rename "]').first().waitFor({ state: "visible" });
}
async function renameSheet(page, to) {
  await openSheets(page);
  await page.locator('button[aria-label^="Rename "]').first().click();
  await typeInto(page, page.getByLabel("Sheet name", { exact: true }), to);
  await page.getByRole("button", { name: "Save name", exact: true }).click();
  await page.waitForTimeout(800);
}
async function addPhoto(page, png, name) {
  await closeDialog(page);
  await page.getByRole("button", { name: "Checks", exact: true }).first().click();
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).click();
  const before = (await jobNow(page)).photos;
  await page.locator('input[aria-label="Choose site evidence photos"]').setInputFiles({ name, mimeType: "image/png", buffer: png });
  await page.waitForFunction(async (n) => (await import("/src/studio/store.ts")).useStudio.getState().job.photos.length === n + 1, before, { timeout: 30000 });
  await page.waitForTimeout(800);
}
async function setColour(page, button) {
  await closeDialog(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
}
async function priceSection(page) {
  await closeDialog(page);
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
  return page.locator('section[aria-label="Project price books"]');
}
async function addPriceLine(page, nth, quantity) {
  const section = await priceSection(page);
  await section.getByRole("button", { name: /^Library/ }).click();
  const card = section.locator("article", { hasText: "QA supplier rates" });
  const use = card.getByRole("button", { name: "Use rate" });
  if (!(await use.first().isVisible().catch(() => false))) { await card.getByText(/^Browse \d+ rates/).click(); await page.waitForTimeout(250); }
  await use.nth(nth).click(); await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(quantity)); await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
}
async function setupSource(page) {
  await renameProject(page, "Isolation source");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "Garden-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.documents.some((d) => d.source !== "sample"), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await renameSheet(page, "Garden site plan");
  await addPhoto(page, PNG_A, "gate-post.png");
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await setColour(page, "Charcoal");
  const section = await priceSection(page);
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, RATES));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-11-06");
  await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-03 isolation fixture");
  await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
  await addPriceLine(page, 0, 2);
  await addItem(page, "Source item");
  await page.waitForTimeout(1500);
}
async function createCopy(page, pid, name, { doubleClick = false } = {}) {
  await openLibrary(page);
  await row(page, pid).getByRole("button", { name: "Duplicate", exact: true }).click();
  const review = page.locator('section[aria-label="Save a copy"]');
  await review.waitFor();
  await typeInto(page, review.getByLabel("Name for the copy"), name);
  const create = review.getByRole("button", { name: "Create copy", exact: true });
  if (doubleClick) await create.dblclick(); else await create.click();
  await page.waitForFunction(async (old) => (await import("/src/studio/store.ts")).useStudio.getState().job.id !== old || document.querySelector(".project-library [role=alert]") !== null, pid, { timeout: 90000 });
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Got it" }).click({ timeout: 2000 }).catch(() => {});
}
async function deletePermanently(page, pid, name) {
  await openLibrary(page);
  await row(page, pid).getByRole("button", { name: "Move to bin", exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole("group", { name: "Project list" }).getByRole("button", { name: "Recycle bin", exact: true }).click();
  await row(page, pid).getByRole("button", { name: "Delete permanently", exact: true }).click();
  const review = page.locator('section[aria-label="Delete project permanently"]');
  await review.waitFor();
  await page.waitForTimeout(800);
  await typeInto(page, review.getByLabel("Type the project name to confirm"), name);
  await review.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await page.waitForTimeout(2500);
  await page.getByRole("group", { name: "Project list" }).getByRole("button", { name: "Active", exact: true }).click();
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The cases
// ---------------------------------------------------------------------------------------------------------------------------------
class GateStop extends Error {}
const cases = [];
const caseOf = (idv, title, fn) => cases.push({ id: idv, title, fn });

caseOf("isolation", "a copy has its own identity and shares no record: duplicate, edit each side, copy of a copy, delete in both directions, odd names and a full browser", async (t) => {
  const { page, check, gate, note, shot } = t;
  await setupSource(page);
  const S = (await jobNow(page)).id;
  const srcName = (await jobNow(page)).name;
  check("setup-source-has-real-work", `source ${S.slice(0, 12)} named ${JSON.stringify(srcName)}: ${JSON.stringify(await jobNow(page))}`, (await jobNow(page)).imported === 1 && (await jobNow(page)).photos === 1 && (await jobNow(page)).items.includes("Source item"));
  const D0 = await dumpAll(page);
  const fam0 = familiesOf(D0, S);
  check("setup-source-families", `${fam0.length} stored record families for the source: ${fam0.map((f) => f.replace("xray", "x")).join(" ").slice(0, 330)}`, ["xray:architect:v1:<ID>", "xray:price-books:v1:<ID>", "xray:project-workspace-settings:v1:<ID>"].every((f) => fam0.includes(f)));
  check("setup-source-idb", `IndexedDB records of the source: plan content ${idbCount(D0, S, /plan-content/)}, photo content ${idbCount(D0, S, /photo-content/)}`, idbCount(D0, S, /plan-content/) >= 1 && idbCount(D0, S, /photo-content/) >= 1);
  const regIds0 = registryIds(D0);

  // ---- the review: empty, blank, Cancel, reload with the review open
  await openLibrary(page);
  await row(page, S).getByRole("button", { name: "Duplicate", exact: true }).click();
  const review = page.locator('section[aria-label="Save a copy"]');
  await review.waitFor();
  const nameBox = review.getByLabel("Name for the copy"), create = review.getByRole("button", { name: "Create copy", exact: true });
  check("review-starts-as-name-copy", `the name starts as ${JSON.stringify(await nameBox.inputValue())}`, (await nameBox.inputValue()) === `${srcName} copy`);
  await typeInto(page, nameBox, "");
  check("review-empty-name-blocked", `Create copy disabled for an empty name: ${await create.isDisabled()}`, await create.isDisabled());
  await typeInto(page, nameBox, "     ");
  check("review-blank-name-blocked", `Create copy disabled for a blank name: ${await create.isDisabled()}`, await create.isDisabled());
  await shot(page, "01-save-a-copy-review-blank", "Save a copy review with a blank name: Create copy is disabled");
  await review.getByRole("button", { name: "Cancel", exact: true }).click();
  const Dcancel = await dumpAll(page);
  check("review-cancel-creates-nothing", `registry ids unchanged ${JSON.stringify(registryIds(Dcancel)) === JSON.stringify(regIds0)}; every record of the source untouched: ${untouched(D0, Dcancel, S).join(", ") || "yes"}`, JSON.stringify(registryIds(Dcancel)) === JSON.stringify(regIds0) && untouched(D0, Dcancel, S).length === 0);
  await row(page, S).getByRole("button", { name: "Duplicate", exact: true }).click();
  await page.locator('section[aria-label="Save a copy"]').waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2500);
  const Dreload = await dumpAll(page);
  check("review-reload-creates-nothing", `after a reload with the review open: registry ids unchanged ${JSON.stringify(registryIds(Dreload)) === JSON.stringify(regIds0)}; source untouched: ${untouched(D0, Dreload, S).join(", ") || "yes"}; open project ${(await jobNow(page)).id === S}`, JSON.stringify(registryIds(Dreload)) === JSON.stringify(regIds0) && untouched(D0, Dreload, S).length === 0 && (await jobNow(page)).id === S);

  // ---- real full storage: refused in words, nothing left behind, then the same copy works
  await openLibrary(page);
  const filled = await fillLocal(page);
  await row(page, S).getByRole("button", { name: "Duplicate", exact: true }).click();
  const review2 = page.locator('section[aria-label="Save a copy"]');
  await review2.waitFor();
  await typeInto(page, review2.getByLabel("Name for the copy"), "Refused copy");
  await review2.getByRole("button", { name: "Create copy", exact: true }).click();
  await page.waitForTimeout(6000);
  const alertText = squash((await page.locator(".project-library [role=alert]").allInnerTexts()).join(" | "));
  const Dfull = await dumpAll(page);
  const stillS = (await jobNow(page)).id === S;
  const isFiller = (r) => r.where === "local" && (r.key.startsWith("xray-proof-filler-") || /^[a-p]$/.test(r.key));
  const fullDiff = diffRecords(D0, Dfull, (r) => !special(r) && !isFiller(r));
  check("full-precondition", `storage filled: slack left ${filled.anySlackLeft}`, filled.anySlackLeft === false);
  check("full-refused-with-a-reason", `alert: ${alertText.slice(0, 220)}`, alertText.length > 0 && /storage|quota|full/i.test(alertText));
  note("observe-full-raw-exception", `OBSERVATION: the refusal shows the browser's own exception text instead of a sentence (the same family as B-13 defect D2): ${/Failed to execute|exceeded the quota/.test(alertText)}`, true);
  check("full-source-still-open", `the source is still the open project: ${stillS}; registry ids unchanged ${JSON.stringify(registryIds(Dfull)) === JSON.stringify(regIds0)}`, stillS && JSON.stringify(registryIds(Dfull)) === JSON.stringify(regIds0));
  check("full-nothing-left-behind", `records added, removed or changed anywhere (localStorage and IndexedDB, filler and screen preferences left out): ${fullDiff.join(", ") || "none"}`, fullDiff.length === 0);
  await shot(page, "02-full-refused", "storage full: the copy is refused in words, the source stays open");
  await freeLocal(page);
  await page.waitForTimeout(500);
  await page.getByRole("group", { name: "Project list" }).getByRole("button", { name: "Active", exact: true }).click();

  // ---- the copy: double click, exactly one
  await createCopy(page, S, "Isolation copy", { doubleClick: true });
  const C = (await jobNow(page)).id;
  const D1 = await dumpAll(page);
  const regIds1 = registryIds(D1);
  gate("copy-new-identity", `copy ${C.slice(0, 12)} named ${JSON.stringify((await jobNow(page)).name)}; new id ${C !== S}; exactly one new registry entry after a double click (the open project is listed once it has been switched away from): ${regIds1.length === new Set([...regIds0, S]).size + 1}`, C !== S && (await jobNow(page)).name === "Isolation copy" && regIds1.length === new Set([...regIds0, S]).size + 1 && regIds1.includes(C) && regIds1.includes(S));
  await shot(page, "03-copy-open", "the copy is open (a note says what was copied)");
  gate("src-untouched-after-duplicate", `every record of the source (localStorage, IndexedDB; registry, active slot, journal and screen preferences left out) as before: ${untouched(D0, D1, S).join(", ") || "yes"}`, untouched(D0, D1, S).length === 0);
  check("src-record-moved-to-shelf-unchanged", `the source's project record on the shelf equals the record it had as the open project: ${D1.local[shelfKey(S)] === D0.local["xray:fencing-job:v2"]}`, D1.local[shelfKey(S)] === D0.local["xray:fencing-job:v2"]);
  const recs1 = records(D1);
  const bothMention = recs1.filter((r) => !special(r) && r.key !== shelfKey(S) && mentions(r, C) && mentions(r, S)).map(rid);
  check("copy-records-never-mention-source", `records that mention both ids (registry, active slot, journal and the source's shelf left out): ${bothMention.join(", ") || "none"}`, bothMention.length === 0);
  const copyKeys = recs1.filter((r) => !special(r) && mentions(r, C)).map(rid), srcKeys = recs1.filter((r) => !special(r) && mentions(r, S)).map(rid);
  const sharedKeys = copyKeys.filter((k) => srcKeys.includes(k));
  check("no-record-held-by-both", `keys held by both projects: ${sharedKeys.join(", ") || "none"}`, sharedKeys.length === 0);
  const orphanedByKeyOnly = recs1.filter((r) => !special(r) && !r.key.includes(C) && !r.key.includes(encodeURIComponent(C)) && r.text.includes(C)).map(rid);
  check("copy-records-are-keyed-by-the-copy", `records that mention the copy only in their text, not in their key: ${orphanedByKeyOnly.join(", ") || "none"}`, orphanedByKeyOnly.length === 0);
  const famC = familiesOf(D1, C), missing = fam0.filter((f) => !famC.includes(f)), extra = famC.filter((f) => !fam0.includes(f));
  const NOT_CARRIED = /architect:history|bom-state|migration-audit|monkey|export-log|model-(view|issues|federation|presentation|revisions)|capabilities|building-appearance|component-location|sheet-references|scale-recovery|typed-rate-draft|model-section|model-visibility/;
  const missingCarried = missing.filter((f) => !NOT_CARRIED.test(f));
  check("copy-has-each-carried-family", `families the source has and the copy lacks that the review says are carried: ${missingCarried.join(", ") || "none"}; not carried (named on screen): ${missing.filter((f) => NOT_CARRIED.test(f)).join(", ") || "none"}; the copy only: ${extra.join(", ") || "none"}`, missingCarried.length === 0);
  check("copy-idb-records", `IndexedDB records of the copy: plan content ${idbCount(D1, C, /plan-content/)} (source ${idbCount(D1, S, /plan-content/)}), photo content ${idbCount(D1, C, /photo-content/)} (source ${idbCount(D1, S, /photo-content/)})`, idbCount(D1, C, /plan-content/) === idbCount(D0, S, /plan-content/) && idbCount(D1, C, /photo-content/) === idbCount(D0, S, /photo-content/) && idbCount(D1, S, /photo-content/) === idbCount(D0, S, /photo-content/));
  const ready = await readiness(page);
  check("copy-assets-ready", `the copy's drawing ${ready.document}, photos ${ready.photos.join(",")}`, ready.document === "ready" && ready.photos.every((p) => p === "ready"));
  const globalChanged = diffRecords(D0, D1, (r) => !special(r) && !mentions(r, S) && !mentions(r, C));
  note("observe-global-records-changed-by-duplicate", `OBSERVATION: records that mention neither project and changed (or appeared) with the duplicate: ${globalChanged.join(", ") || "none"}`, true);
  const copyRec0 = JSON.parse(D1.local["xray:fencing-job:v2"]);
  check("copy-project-record", `the copy's record: id ${copyRec0.id === C}, name ${JSON.stringify(copyRec0.name)}, revision ${copyRec0.revision}, history mentions the source by name: ${JSON.stringify(copyRec0).includes("Duplicated from")}`, copyRec0.id === C && copyRec0.name === "Isolation copy" && JSON.stringify(copyRec0).includes("Duplicated from"));

  // ---- edit the copy through the screen, one record family at a time; the source never moves
  let prev = D1;
  const step = async (name, what, expectChange) => {
    await page.waitForTimeout(700);
    const next = await dumpAll(page);
    const diffS = untouched(prev, next, S);
    gate(`copy-edit-${name}-source-untouched`, `${what}: every record of the source untouched: ${diffS.join(", ") || "yes"}`, diffS.length === 0);
    const changedC = diffRecords(prev, next, (r) => !special(r) && mentions(r, C)), landed = expectChange(prev, next);
    check(`copy-edit-${name}-landed`, `${what}: changed records of the copy ${changedC.join(", ").slice(0, 200) || "none"}; ${landed.text}`, landed.ok);
    prev = next;
  };
  await renameProject(page, "Copy renamed");
  await step("rename", "the copy renamed through the Project dialog", (a, b) => ({ ok: projectRecord(b, C)?.includes("Copy renamed") && !projectRecord(a, C)?.includes("Copy renamed"), text: "its record holds the new name" }));
  await addItem(page, "Copy item");
  await step("takeoff-item", "a takeoff item typed in the copy", (a, b) => ({ ok: projectRecord(b, C)?.includes("Copy item"), text: "its record holds the item" }));
  await renameSheet(page, "Copy only sheet");
  await step("sheet-name", "the copy's sheet renamed", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray.sheet-lifecycle.v1:") && mentions(r, C)).length === 1, text: "its sheet record changed" }));
  await addPriceLine(page, 1, 3);
  await step("price-line", "a second priced line in the copy's price book", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray:price-books:v1:") && mentions(r, C)).length === 1, text: "its price book changed" }));
  await addPhoto(page, PNG_B, "copy-only.png");
  await step("photo", "a second evidence photo added to the copy", (a, b) => ({ ok: idbCount(b, C, /photo-content/) === idbCount(a, C, /photo-content/) + 1, text: `its photo originals ${idbCount(a, C, /photo-content/)} -> ${idbCount(b, C, /photo-content/)}` }));
  await setColour(page, "Cream");
  await step("colour", "the copy's workspace colour set to Cream", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray:project-workspace-settings:v1:") && mentions(r, C)).length === 1, text: "its workspace settings changed" }));
  await shot(page, "04-copy-edited", "the copy after six edits");

  // ---- the same through the source: the copy never moves
  await openLibrary(page);
  await row(page, S).getByRole("button", { name: "Open", exact: true }).click();
  await waitJob(page, S);
  await closeDialog(page);
  const Ds0 = await dumpAll(page);
  check("source-reopened-as-before", `the source's records after reopening: ${diffRecords(D0, Ds0, (r) => !special(r) && mentions(r, S)).join(", ") || "all as before the duplicate"}; its project record equals the one before the duplicate: ${projectRecord(Ds0, S) === D0.local["xray:fencing-job:v2"]}`, diffRecords(D0, Ds0, (r) => !special(r) && mentions(r, S)).length === 0 && projectRecord(Ds0, S) === D0.local["xray:fencing-job:v2"]);
  prev = Ds0;
  const stepS = async (name, what, expectChange) => {
    await page.waitForTimeout(700);
    const next = await dumpAll(page);
    const diffC = untouched(prev, next, C);
    gate(`source-edit-${name}-copy-untouched`, `${what}: every record of the copy untouched: ${diffC.join(", ") || "yes"}`, diffC.length === 0);
    const changedS = diffRecords(prev, next, (r) => !special(r) && mentions(r, S)), landed = expectChange(prev, next);
    check(`source-edit-${name}-landed`, `${what}: changed records of the source ${changedS.join(", ").slice(0, 200) || "none"}; ${landed.text}`, landed.ok);
    prev = next;
  };
  await renameProject(page, "Source renamed");
  await stepS("rename", "the source renamed", (a, b) => ({ ok: projectRecord(b, S)?.includes("Source renamed"), text: "its record holds the new name" }));
  await addItem(page, "Source only item");
  await stepS("takeoff-item", "a takeoff item typed in the source", (a, b) => ({ ok: projectRecord(b, S)?.includes("Source only item"), text: "its record holds the item" }));
  await renameSheet(page, "Source only sheet");
  await stepS("sheet-name", "the source's sheet renamed", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray.sheet-lifecycle.v1:") && mentions(r, S)).length === 1, text: "its sheet record changed" }));
  await addPriceLine(page, 1, 4);
  await stepS("price-line", "a second priced line in the source's price book", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray:price-books:v1:") && mentions(r, S)).length === 1, text: "its price book changed" }));
  await addPhoto(page, PNG_B, "source-only.png");
  await stepS("photo", "a second evidence photo added to the source", (a, b) => ({ ok: idbCount(b, S, /photo-content/) === idbCount(a, S, /photo-content/) + 1, text: `its photo originals ${idbCount(a, S, /photo-content/)} -> ${idbCount(b, S, /photo-content/)}` }));
  await setColour(page, "Cream");
  await stepS("colour", "the source's workspace colour set to Cream", (a, b) => ({ ok: diffRecords(a, b, (r) => r.key.startsWith("xray:project-workspace-settings:v1:") && mentions(r, S)).length === 1, text: "its workspace settings changed" }));
  await shot(page, "05-source-edited", "the source after six edits of its own: the copy's records did not move");

  // ---- a second copy with the source's own name, then a copy of a copy with a 250-character name
  const srcNameNow = (await jobNow(page)).name;
  await createCopy(page, S, srcNameNow);
  const C2 = (await jobNow(page)).id;
  const D2 = await dumpAll(page);
  const names = [S, C, C2].map((pid) => registryEntry(D2, pid)?.name);
  gate("second-copy-new-identity", `second copy ${C2.slice(0, 12)}; ids distinct ${new Set([S, C, C2]).size === 3}; names ${JSON.stringify(names)}`, new Set([S, C, C2]).size === 3 && names[2] === srcNameNow && names[0] === srcNameNow);
  const sNow = untouched(prev, D2, S), cNow = untouched(prev, D2, C);
  check("second-copy-others-untouched", `source untouched: ${sNow.join(", ") || "yes"}; first copy untouched: ${cNow.join(", ") || "yes"}`, sNow.length === 0 && cNow.length === 0);
  await openLibrary(page);
  // the list is read from storage when the library opens: wait for the three entries before counting them (a race seen in two red runs and one green run, both sizes; the earlier selector also matched the list items of the archive limits section, so it did not wait)
  await page.waitForFunction(() => document.querySelectorAll("ul.project-library-list > li").length >= 3, null, { timeout: 8000 }).catch(() => {});
  const rows = await page.locator("ul.project-library-list > li strong").allInnerTexts();
  check("library-lists-same-names-apart", `library rows ${JSON.stringify(rows)}; ids shown`, rows.filter((n) => n === srcNameNow).length === 2);
  await shot(page, "06-same-name-library", "two projects with the same name in the library, told apart by id");
  await closeDialog(page);
  await addItem(page, "Second copy marker");
  const D2b = await dumpAll(page);
  check("same-name-marker-stays-in-its-project", `the marker is in the second copy's record only: copy2 ${projectRecord(D2b, C2)?.includes("Second copy marker")}, source ${projectRecord(D2b, S)?.includes("Second copy marker")}, first copy ${projectRecord(D2b, C)?.includes("Second copy marker")}`, projectRecord(D2b, C2)?.includes("Second copy marker") && !projectRecord(D2b, S)?.includes("Second copy marker") && !projectRecord(D2b, C)?.includes("Second copy marker"));
  const long250 = "0123456789".repeat(25);
  await createCopy(page, C2, long250);
  const C3 = (await jobNow(page)).id;
  const D3 = await dumpAll(page);
  const n3 = registryEntry(D3, C3)?.name ?? "";
  check("long-name-copy-of-a-copy", `copy of a copy ${C3.slice(0, 12)}: typed 250 characters, stored name ${n3.length} characters equal to the first 200 typed: ${n3 === long250.slice(0, 200)}; the marker travelled: ${projectRecord(D3, C3)?.includes("Second copy marker")}`, new Set([S, C, C2, C3]).size === 4 && n3 === long250.slice(0, 200) && projectRecord(D3, C3)?.includes("Second copy marker"));
  const sC3 = untouched(D2b, D3, S), cC3 = untouched(D2b, D3, C), c2C3 = untouched(D2b, D3, C2);
  check("copy-of-a-copy-others-untouched", `source ${sC3.join(", ") || "untouched"}; first copy ${cC3.join(", ") || "untouched"}; second copy ${c2C3.join(", ") || "untouched"}`, sC3.length + cC3.length + c2C3.length === 0);

  // ---- delete the first copy permanently: the others do not move (C3 is the open project)
  await deletePermanently(page, C, "Copy renamed");
  const Dd1 = await dumpAll(page);
  const gone = records(Dd1).filter((r) => mentions(r, C) && !special(r)).map(rid);
  check("delete-first-copy-others-untouched", `source ${untouched(D3, Dd1, S).join(", ") || "untouched"}; second copy ${untouched(D3, Dd1, C2).join(", ") || "untouched"}; copy of a copy ${untouched(D3, Dd1, C3).join(", ") || "untouched"}`, untouched(D3, Dd1, S).length + untouched(D3, Dd1, C2).length + untouched(D3, Dd1, C3).length === 0);
  check("delete-first-copy-leaves-nothing", `records that still mention the deleted copy: ${gone.join(", ") || "none"}; registry lists it: ${registryIds(Dd1).includes(C)}`, gone.length === 0 && !registryIds(Dd1).includes(C));
  const readyAfter = await readiness(page);
  check("delete-first-copy-open-project-ready", `the open project (copy of a copy): drawing ${readyAfter.document}, photos ${readyAfter.photos.join(",")}`, readyAfter.document === "ready" && readyAfter.photos.every((p) => p === "ready"));
  // ---- delete the source permanently: the copies do not move
  await deletePermanently(page, S, srcNameNow);
  const Dd2 = await dumpAll(page);
  const goneS = records(Dd2).filter((r) => mentions(r, S) && !special(r)).map(rid);
  check("delete-source-copies-untouched", `second copy ${untouched(Dd1, Dd2, C2).join(", ") || "untouched"}; copy of a copy ${untouched(Dd1, Dd2, C3).join(", ") || "untouched"}`, untouched(Dd1, Dd2, C2).length + untouched(Dd1, Dd2, C3).length === 0);
  check("delete-source-leaves-nothing", `records that still mention the deleted source: ${goneS.join(", ") || "none"}`, goneS.length === 0);
  check("delete-source-copies-keep-their-bytes", `IndexedDB records after both deletes: second copy plan ${idbCount(Dd2, C2, /plan-content/)} photos ${idbCount(Dd2, C2, /photo-content/)}; copy of a copy plan ${idbCount(Dd2, C3, /plan-content/)} photos ${idbCount(Dd2, C3, /photo-content/)}`, idbCount(Dd2, C2, /plan-content/) >= 1 && idbCount(Dd2, C3, /plan-content/) >= 1 && idbCount(Dd2, C2, /photo-content/) === idbCount(D2b, C2, /photo-content/) && idbCount(Dd2, C3, /photo-content/) === idbCount(D3, C3, /photo-content/));
  await openLibrary(page);
  await row(page, C2).getByRole("button", { name: "Open", exact: true }).click();
  await waitJob(page, C2);
  const readyC2 = await readiness(page), jobC2 = await jobNow(page);
  check("second-copy-opens-with-its-own-work", `after the source is gone: second copy opens with ${jobC2.imported} drawing, ${jobC2.photos} photos, items ${JSON.stringify(jobC2.items)}; drawing ${readyC2.document}, photos ${readyC2.photos.join(",")}`, jobC2.imported === 1 && jobC2.photos === 2 && jobC2.items.includes("Second copy marker") && readyC2.document === "ready" && readyC2.photos.every((p) => p === "ready"));
  await shot(page, "07-second-copy-after-source-deleted", "the second copy opens with its drawing, photos and items after the source was deleted permanently");
});

caseOf("refusal", "a copy refused because a record fails its checks says so in one plain sentence, never the raw JSON, and writes nothing", async (t) => {
  const { page, check, note, shot } = t;
  // Fixture: the page is given projectRegistry.ts WITHOUT the line that restarts the kept document workspaces' histories (the fix of commit 256dcb98c), by a route override in this
  // browser context only (no source file is touched, the committed fix is not weakened). A project that was renamed before its first drawing was opened then fails its record
  // checks on the copy (a ZodError) exactly as it did before that fix, which is the refusal this case needs.
  let served = 0, alreadyAbsent = 0;
  await page.route(/\/src\/studio\/projectRegistry\.ts(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const line = "workspace.revisionHistory = [];";
    if (!body.includes(line)) { alreadyAbsent += 1; await route.fulfill({ response, body }); return; }
    served += 1;
    await route.fulfill({ response, body: body.replace(line, "/* line removed by the harness fixture */") });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2500);
  await renameProject(page, "Refusal source");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "Garden-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.documents.some((d) => d.source !== "sample"), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const S = (await jobNow(page)).id;
  const before = await dumpAll(page);
  await openLibrary(page);
  await row(page, S).getByRole("button", { name: "Duplicate", exact: true }).click();
  const review = page.locator('section[aria-label="Save a copy"]');
  await review.waitFor();
  await typeInto(page, review.getByLabel("Name for the copy"), "Refused copy");
  await review.getByRole("button", { name: "Create copy", exact: true }).click();
  await page.locator(".project-library [role=alert]").first().waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const alertText = squash((await page.locator(".project-library [role=alert]").allInnerTexts()).join(" | "));
  const after = await dumpAll(page);
  const changed = diffRecords(before, after, (r) => !special(r));
  check("refusal-fixture-served", `the page was served the registry module without the history line: removed by the fixture ${served} time(s), already absent from the source ${alreadyAbsent} time(s)`, served + alreadyAbsent >= 1);
  check("refusal-alert-shown", `alert: ${alertText.slice(0, 260)}`, alertText.length > 0);
  check("refusal-plain-sentence", `the alert is exactly the plain sentence for a refused copy: ${alertText === "The copy was not made. This project's saved record did not pass its checks, so nothing was written and the original is unchanged."}`, alertText === "The copy was not made. This project's saved record did not pass its checks, so nothing was written and the original is unchanged.");
  check("refusal-no-raw-json", `no JSON characters or issue words on the screen: brackets/braces/quotes ${/[\[\]{}"]/.test(alertText)}, issue words ${/revisionHistory|"code"|custom|path/.test(alertText)}`, !/[\[\]{}"]/.test(alertText) && !/revisionHistory|custom|documentWorkspaces/.test(alertText));
  check("refusal-nothing-written", `records added, removed or changed anywhere (registry, active slot, journal and screen preferences left out): ${changed.join(", ") || "none"}`, changed.length === 0);
  check("refusal-source-still-open", `the source is still the open project: ${(await jobNow(page)).id === S}; registry ids ${JSON.stringify(registryIds(after)) === JSON.stringify(registryIds(before))}`, (await jobNow(page)).id === S && JSON.stringify(registryIds(after)) === JSON.stringify(registryIds(before)));
  await shot(page, "08-refused-copy-plain-sentence", "a copy refused because a record fails its checks: one plain sentence, no raw JSON");
});

caseOf("look", "look only: the Save a copy review", async (t) => {
  const { page, shot } = t;
  await openLibrary(page);
  await row(page, (await jobNow(page)).id).getByRole("button", { name: "Duplicate", exact: true }).click();
  await page.locator('section[aria-label="Save a copy"]').waitFor();
  await shot(page, "look-save-a-copy", "the Save a copy review at this size");
});

// ---------------------------------------------------------------------------------------------------------------------------------
const served = async (file) => { const res = await fetch(new URL("/" + file, baseUrl)); return res.ok ? await res.text() : ""; };
async function waitServed(file, marker, want) { for (let i = 0; i < 40; i += 1) { if ((await served(file)).includes(marker) === want) return true; await new Promise((r) => setTimeout(r, 500)); } return false; }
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
function restoreBreaks(saved) { return saved.map((s) => { writeFileSync(s.abs, s.bytes); const now = sha(readFileSync(s.abs)); return { file: s.file, sha256Before: s.sha, sha256After: now, restored: now === s.sha }; }); }

async function runViewport(browser, vp) {
  const rec = { name: vp.name, viewport: { width: vp.width, height: vp.height }, cases: [], browserErrors: [] };
  for (const c of cases.filter((x) => (lookDir ? x.id === "look" : x.id !== "look"))) {
    const caseRun = { id: c.id, title: c.title, steps: [], shots: [], seconds: 0 };
    rec.cases.push(caseRun);
    const note = (idv, text, pass = true) => { caseRun.steps.push({ id: idv, pass: !!pass, text: squash(text).slice(0, 700) }); return !!pass; };
    const check = (idv, text, ok) => note(idv, text, !!ok);
    // a gate is a check that stops a RED run at its first failure (everything after it would only repeat the same fault); a green run goes on
    const gate = (idv, text, ok) => { note(idv, text, !!ok); if (!ok && variantName) throw new GateStop(idv); };
    const shot = async (page, name, caption) => {
      await page.waitForTimeout(350);
      const file = `${name}.png`, relative = lookDir ? join(shotRoot, vp.name, file) : `runs-${label}/${vp.name}/${file}`, path = lookDir ? relative : join(packageDir, relative);
      mkdirSync(dirname(path), { recursive: true });
      const bytes = await page.screenshot({ path, fullPage: false });
      evidence.screenshots.push({ caption, file: lookDir ? `(outside the repository) ${vp.name}/${file}` : relative, case: c.id, viewport: vp.name, bytes: bytes.length, sha256: sha(bytes) });
      caseRun.shots.push(file);
    };
    const t0 = Date.now(), ctx = await newContext(browser, vp);
    try {
      const page = await openPage(ctx, baseUrl);
      page.setDefaultTimeout(20000);
      await c.fn({ page, ctx, check, note, gate, shot, caseRun, vp });
    } catch (error) {
      if (error instanceof GateStop) caseRun.stoppedAtGate = error.message; else note("case-error", `${error instanceof Error ? error.message : error}`, false);
    }
    if (ctx.errors.length) note("no-browser-errors", ctx.errors.slice(0, 3).join(" | "), false);
    rec.browserErrors.push(...ctx.errors.slice(0, 5).map(squash));
    await ctx.context.close().catch(() => {});
    caseRun.seconds = Math.round((Date.now() - t0) / 1000);
    const failed = caseRun.steps.filter((s) => !s.pass).map((s) => s.id);
    console.log(`[${vp.name}] ${c.id}: ${failed.length ? "FAIL " + failed.join(", ") : "PASS"} (${caseRun.steps.length} checks, ${caseRun.seconds}s${caseRun.stoppedAtGate ? ", stopped at gate " + caseRun.stoppedAtGate : ""})`);
  }
  return rec;
}

let saved = [], restore = null, browser = null;
const restoreNow = () => { if (saved.length && !restore) restore = restoreBreaks(saved); };
process.on("SIGINT", () => { restoreNow(); process.exit(130); });
for (const kind of ["uncaughtException", "unhandledRejection"]) process.on(kind, (error) => { restoreNow(); console.error(kind, error); process.exit(1); });
try {
  if (!lookDir && evidence.source.changes !== "") throw new Error("refusing to start: the working tree has changes outside this proof folder:\n" + evidence.source.changes);
  const variant = variantName ? VARIANTS[variantName] : null;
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
  browser = await chromium.launch({ headless: true });
  const recs = await Promise.all(viewports.map((vp) => runViewport(browser, vp)));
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
  evidence.summary = evidence.runs.map((r) => ({ run: r.name, checks: r.cases.reduce((a, c) => a + c.steps.length, 0), failed: failedPerRun.find((f) => f.run === r.name).failed, stoppedAtGate: r.cases.map((c) => c.stoppedAtGate).filter(Boolean) }));
  if (!variant) {
    const bad = failedPerRun.filter((f) => f.failed.length);
    evidence.result = bad.length === 0 && evidence.source.changesAfterRun === "" ? "PASS" : "FAIL";
    if (bad.length) evidence.failure = clean(JSON.stringify(bad));
  } else {
    const want = [...PREDICTED[variantName]].sort();
    const verdicts = failedPerRun.map((f) => ({ run: f.run, failed: [...f.failed].sort(), missed: want.filter((x) => !f.failed.includes(x)), unexpected: f.failed.filter((x) => !want.includes(x)) }));
    evidence.expectedRed = want; evidence.verdicts = verdicts;
    const restoredOk = restore.every((r) => r.restored) && evidence.break.diffAfterRestore === "" && evidence.source.changesAfterRun === "";
    evidence.result = verdicts.every((v) => v.missed.length === 0 && v.unexpected.length === 0) && restoredOk ? (want.length ? "EXPECTED-RED-CONFIRMED" : "NO-RED-AS-DECLARED") : "EXPECTED-RED-NOT-AS-DECLARED";
    if (evidence.result !== "EXPECTED-RED-CONFIRMED" && evidence.result !== "NO-RED-AS-DECLARED") evidence.failure = clean(JSON.stringify({ declared: want.length, verdicts: verdicts.map((v) => ({ run: v.run, failed: v.failed, missed: v.missed, unexpected: v.unexpected })), restoredOk }));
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
