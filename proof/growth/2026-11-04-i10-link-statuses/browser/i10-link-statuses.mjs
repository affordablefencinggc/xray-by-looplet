// I-10 referenced file management: four linked source kinds, every link status, every export refusal, and the expected-red layers.
// Usage: node i10-link-statuses.mjs <baseUrl> [green|--expect-red[=variant]] [--only=desktop|tablet] [--serial]
// Checks are soft: a failed check is recorded and the journey continues, so a deliberate break turns exactly the named checks red.
// Application source is never edited except by --expect-red, which restores each file from the bytes it read first and compares SHA-256.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, ftruncateSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, openDesignWorkspace, repoRootOf, SYNTHETIC_PDF, SYNTHETIC_SVG, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const argv = process.argv.slice(2);
const baseUrl = argv.find((arg) => /^https?:/.test(arg)) ?? "http://127.0.0.1:8125/";
const redArg = argv.find((arg) => arg === "--expect-red" || arg.startsWith("--expect-red="));
const variant = redArg ? (redArg.split("=")[1] ?? "guard-open") : null;
const only = (argv.find((arg) => arg.startsWith("--only=")) ?? "").split("=")[1] ?? null;
const serial = argv.includes("--serial");
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const packageRel = "proof/growth/2026-11-04-i10-link-statuses";
const mode = variant ? `expected-red:${variant}` : "green";
const tag = variant ? `expect-red-${variant}` : "green";
const runsDir = join(packageDir, variant ? `runs-expect-red-${variant}` : "runs-green");
const resultPath = join(import.meta.dirname, `${tag}.json`);
const tmpRoot = join(repoRoot, "node_modules", ".cache", "w-tmp");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();

// ---------------------------------------------------------------- fixtures (synthetic only)
const dxfText = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nEOF\n";
const dxfChangedText = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0.0\n20\n0.0\n11\n1000.0\n21\n0.0\n0\nENDSEC\n0\nEOF\n";
const FILES = [
  { key: "dxf", name: "Synthetic-External-CAD-Reference.dxf", mime: "application/dxf", bytes: Buffer.from(dxfText) },
  { key: "pdf", name: "Synthetic-External-Plan.pdf", mime: "application/pdf", bytes: readFileSync(join(repoRoot, SYNTHETIC_PDF)) },
  { key: "svg", name: "Synthetic-External-Site.svg", mime: "image/svg+xml", bytes: Buffer.from(SYNTHETIC_SVG) },
  { key: "dwg", name: "Synthetic-External-Detail.dwg", mime: "application/acad", bytes: Buffer.concat([Buffer.from("AC1015"), Buffer.alloc(58, 0)]) },
];
for (const file of FILES) file.sha256 = sha(file.bytes);
const changedDxf = Buffer.from(dxfChangedText);
const LONG_NAME = "Synthetic-Duplicate-Of-The-Same-DXF-Bytes-" + "very-long-name-".repeat(11) + "end.dxf";
const byKey = Object.fromEntries(FILES.map((f) => [f.key, f]));
const EXPORTS = ["sheet-pdf", "issue-pdf", "dxf", "ifc", "geojson"];

// ---------------------------------------------------------------- expected-red variants (one deliberate break each)
const SRC = {
  refs: "src/studio/architect/externalReferences.ts",
  sheets: "src/studio/architect/ArchitectSheets.tsx",
  cad: "src/studio/architect/ArchitectCadExchange.tsx",
  panel: "src/studio/architect/ArchitectExternalReferences.tsx",
};
const VARIANTS = {
  // The central guard every export calls no longer throws. The panel still classifies correctly, so only the refusals can go red.
  "guard-open": { note: "assertArchitectExternalReferencesReady no longer throws when a link is unavailable", edits: [
    { file: SRC.refs, re: /if \(report\.unavailable\.length\) \{(\r?\n\s*const details)/, to: "if (false && report.unavailable.length) {$1" }] },
  // One status is classified as present. Every layer below the classification (guard, call sites) is intact, so it is the classification alone that fails.
  "stale-as-present": { note: "a stored copy whose bytes no longer hash to the saved revision is reported present", edits: [
    { file: SRC.refs, re: /(\} catch \{\r?\n\s*)return "stale";(\r?\n\s*\}\r?\n\s*return "present";)/, to: '$1return "present";$2' }] },
  "missing-as-present": { note: "a stored copy that is absent is reported present", edits: [
    { file: SRC.refs, re: /if \(!content\) return "missing";/, to: 'if (!content) return "present";' }] },
  "unreadable-as-present": { note: "a stored copy whose read throws is reported present", edits: [
    { file: SRC.refs, re: /(\} catch \{\r?\n\s*)return "unreadable";(\r?\n\s*\}\r?\n\s*if \(!content\))/, to: '$1return "present";$2' }] },
  // The panel draws every status as present while the guard still refuses: the panel checks read the rendered text.
  "panel-shows-present": { note: "the panel draws every status word as present (classification and guard intact)", edits: [
    { file: SRC.panel, re: /\{check\?\.status \?\? "Checking"\}/, to: '{"present"}' }] },
  // One export loses its own call to the guard (the guard and the other five call sites intact).
  "ungate-sheet-pdf": { note: "the sheet PDF export no longer calls the readiness guard", edits: [
    { file: SRC.sheets, re: /await assertArchitectExternalReferencesReady\(projectSnapshot\);(\r?\n\s*if \(issueSnapshot && sheetId\))/, to: "void 0;$1" }] },
  "ungate-issue-pdf": { note: "the issue PDF export no longer calls the readiness guard", edits: [
    { file: SRC.sheets, re: /await assertArchitectExternalReferencesReady\(projectSnapshot\);(\r?\n\s*const saved = savedCalloutData\(projectSnapshot\);)/, to: "void 0;$1" }] },
  "ungate-dxf": { note: "the DXF export no longer calls the readiness guard", edits: [
    { file: SRC.cad, re: /await assertArchitectExternalReferencesReady\(project\);(\r?\n\s*assertOperationCurrent\(scope, signal\);\r?\n\s*return exportDxf\(project\);)/, to: "void 0;$1" }] },
  "ungate-ifc": { note: "the IFC export no longer calls the readiness guard", edits: [
    { file: SRC.cad, re: /await assertArchitectExternalReferencesReady\(project\);(\r?\n\s*assertOperationCurrent\(scope, signal\);\r?\n\s*const ifc = exportIfc\(project\);)/, to: "void 0;$1" }] },
  "ungate-geojson": { note: "the GeoJSON export no longer calls the readiness guard", edits: [
    { file: SRC.cad, re: /await assertArchitectExternalReferencesReady\(snapshot\);/, to: "void 0;" }] },
};
if (variant && !VARIANTS[variant]) { console.error("Unknown variant " + variant + ". Known: " + Object.keys(VARIANTS).join(", ")); process.exit(2); }

// The checks a variant must turn red, decided from what each break removes (not from a first run).
function expectedRed(name) {
  const m = name.match(/^(stale|missing|unreadable|allbad)\/(refused-sentence|nothing-produced)\/(.+)$/);
  const phase = m?.[1], kind = m?.[2], exp = m?.[3];
  const panelOf = (p) => name === p + "/panel-names-each-file-and-status";
  const refusal = (p, kinds = ["refused-sentence", "nothing-produced"]) => !!m && phase === p && kinds.includes(kind);
  const finalCount = name === "final/downloads-folder-holds-every-allowed-export-and-no-refused-one";
  const afterReloadDxf = name === "allbad/after-reload-refusal-names-stale-and-missing";
  const partialIfc = name === "allbad/refusal-after-partial-repair-names-only-the-pdf";
  switch (variant) {
    case "guard-open": return !!m || finalCount || afterReloadDxf || partialIfc;
    case "stale-as-present": return panelOf("stale") || refusal("stale") || name === "stale/reload-keeps-stale" || panelOf("allbad") || refusal("allbad", ["refused-sentence"]) || name === "allbad/reload-keeps-stale-and-missing-clears-fault" || afterReloadDxf || finalCount;
    case "missing-as-present": return panelOf("missing") || refusal("missing") || panelOf("allbad") || refusal("allbad", ["refused-sentence"]) || name === "allbad/reload-keeps-stale-and-missing-clears-fault" || afterReloadDxf || name === "allbad/repairing-the-dxf-leaves-only-the-pdf-named" || partialIfc || finalCount;
    case "unreadable-as-present": return panelOf("unreadable") || refusal("unreadable") || panelOf("allbad") || refusal("allbad", ["refused-sentence"]) || name === "unreadable/relink-under-fault-is-refused-and-stays-unreadable" || finalCount;
    case "panel-shows-present": return panelOf("stale") || panelOf("missing") || panelOf("unreadable") || panelOf("allbad") || name === "stale/reload-keeps-stale" || name === "allbad/reload-keeps-stale-and-missing-clears-fault" || name === "allbad/repairing-the-dxf-leaves-only-the-pdf-named" || name === "unreadable/relink-under-fault-is-refused-and-stays-unreadable";
    default:
      if (variant?.startsWith("ungate-")) {
        const which = variant.slice("ungate-".length);
        return (!!m && exp === which) || finalCount || (which === "dxf" && afterReloadDxf) || (which === "ifc" && partialIfc);
      }
      return false;
  }
}

// ---------------------------------------------------------------- source guard and restore
const proofPathspec = [":(exclude)" + packageRel];
function sourceChanges() {
  const tracked = git(["status", "--porcelain", "--untracked-files=no", "--", ".", ...proofPathspec]);
  const untrackedInSrc = git(["status", "--porcelain", "--", "src"]);
  return [tracked, untrackedInSrc].filter(Boolean).join("\n");
}
const preExistingUntracked = git(["status", "--porcelain"]).split("\n").filter((l) => l.startsWith("??")).length;
const harnessSha = sha(readFileSync(import.meta.filename));
const evidence = {
  schema: "xray.i10.link-statuses/v1", mode, variant, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  harness: { file: "browser/i10-link-statuses.mjs", sha256: harnessSha },
  fixtures: Object.fromEntries(FILES.map((f) => [f.key, { name: f.name, bytes: f.bytes.length, sha256: f.sha256 }])),
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: sourceChanges(), preExistingUntrackedEntriesOutsideThisWork: preExistingUntracked },
  runs: [], result: "RUNNING",
};
if (evidence.source.changes) { console.error("Refusing to start: tracked changes outside this proof folder, or untracked files under src:\n" + evidence.source.changes); process.exit(2); }

const originals = new Map();
function restoreSource() {
  const report = [];
  for (const [file, original] of originals) {
    writeFileSync(join(repoRoot, file), original.bytes);
    const after = sha(readFileSync(join(repoRoot, file)));
    report.push({ file, sha256Before: original.sha, sha256AfterRestore: after, identical: after === original.sha });
  }
  return report;
}
async function served(file) {
  const url = new URL("/" + file, baseUrl).href;
  const res = await fetch(url, { headers: { "cache-control": "no-cache" } });
  return res.text();
}
async function waitServed(file, predicate, what, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const text = await served(file).catch(() => "");
    if (predicate(text)) return text;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error("The dev server did not serve " + what + " within " + timeoutMs + " ms");
}
const servedBefore = {};
if (variant) {
  for (const edit of VARIANTS[variant].edits) {
    const full = join(repoRoot, edit.file);
    if (!originals.has(edit.file)) { const bytes = readFileSync(full); originals.set(edit.file, { bytes, sha: sha(bytes) }); servedBefore[edit.file] = await served(edit.file); }
  }
  process.on("exit", () => { try { restoreSource(); } catch { /* the explicit restore below reports */ } });
  for (const edit of VARIANTS[variant].edits) {
    const full = join(repoRoot, edit.file);
    const text = readFileSync(full, "utf8");
    const matches = text.match(new RegExp(edit.re.source, "g")) ?? [];
    if (matches.length !== 1) { restoreSource(); console.error(`Break for ${variant} matched ${matches.length} times in ${edit.file}, need exactly 1`); process.exit(2); }
    writeFileSync(full, text.replace(edit.re, edit.to));
  }
  evidence.break = { note: VARIANTS[variant].note, files: [...originals.keys()], diffWhileBroken: git(["diff", "--stat", "--", "src"]) };
  for (const edit of VARIANTS[variant].edits) await waitServed(edit.file, (t) => t !== servedBefore[edit.file], "the broken " + edit.file);
  evidence.break.servedChanged = true;
}

// ---------------------------------------------------------------- page helpers
const PANEL = "section.arch-external-references";
function makeShot(run) {
  return async function shot(page, file, kind, locator) {
    await page.waitForTimeout(250);
    const rel = (variant ? `runs-expect-red-${variant}/` : "runs-green/") + run.name + "/" + file, path = join(packageDir, rel);
    mkdirSync(dirname(path), { recursive: true });
    // Centre the element first so the sticky "Report a problem" bar at the bottom of the window does not sit over its last row.
    if (locator) { await locator.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(250); }
    const bytes = locator ? await locator.screenshot({ path }) : await page.screenshot({ path, fullPage: false });
    run.captures.push({ kind, file: rel, bytes: bytes.length, sha256: sha(bytes) });
  };
}

async function readPanel(page) {
  return page.evaluate((sel) => {
    const p = document.querySelector(sel);
    if (!p) return null;
    const rows = [...p.querySelectorAll("ul.arch-external-list > li")].map((li) => ({
      name: li.querySelector(".arch-external-metadata strong")?.textContent?.trim() ?? null,
      meta: [...li.querySelectorAll(".arch-external-metadata small")].map((s) => s.textContent.trim()),
      status: li.querySelector(".arch-external-status")?.textContent?.trim() ?? null,
      statusClass: li.querySelector(".arch-external-status")?.className ?? "",
    }));
    const statusLines = [...p.querySelectorAll('[role="status"]')].map((e) => ({ text: e.textContent.trim(), note: e.classList.contains("arch-note") }));
    const alerts = [...p.querySelectorAll('[role="alert"]')].map((e) => e.textContent.trim());
    return { rows, summary: statusLines.find((s) => !s.note && !/^Checking/.test(s.text))?.text ?? null, notice: statusLines.find((s) => s.note)?.text ?? null, alerts, overflow: { scrollWidth: p.scrollWidth, clientWidth: p.clientWidth } };
  }, PANEL);
}
// Settled = no check running, "Check again" enabled, no row says Checking, and the same readout for 700 ms (a re-check starts one render after a notice).
async function waitSettled(page, timeout = 30000) {
  const read = () => page.evaluate((sel) => {
    const p = document.querySelector(sel);
    if (!p) return null;
    const running = [...p.querySelectorAll('[role="status"]')].some((e) => /Checking linked source files/.test(e.textContent));
    const btn = [...p.querySelectorAll("button")].find((x) => x.textContent.trim() === "Check again");
    const st = [...p.querySelectorAll(".arch-external-status")].map((e) => e.textContent.trim());
    return { ok: !running && !!btn && !btn.disabled && st.every((s) => !/checking/i.test(s)), key: JSON.stringify([st, p.querySelector('[role="status"]')?.textContent ?? ""]) };
  }, PANEL);
  const end = Date.now() + timeout;
  let last = null, since = 0;
  while (Date.now() < end) {
    const s = await read();
    if (s?.ok) {
      if (last === s.key) { if (Date.now() - since >= 700) return; } else { last = s.key; since = Date.now(); }
    } else last = null;
    await page.waitForTimeout(120);
  }
  throw Error("The external references panel did not settle within " + timeout + " ms");
}
async function waitNotice(page, text) {
  await page.waitForFunction(([sel, t]) => (document.querySelector(sel + " .arch-note")?.textContent ?? "").includes(t), [PANEL, text], { timeout: 30000 }).catch(() => {});
  await waitSettled(page);
}
async function checkAgain(page) {
  await page.waitForFunction((sel) => { const b = [...document.querySelectorAll(sel + " button")].find((x) => x.textContent.trim() === "Check again"); return !!b && !b.disabled; }, PANEL, { timeout: 30000 });
  await page.locator(PANEL).getByRole("button", { name: "Check again", exact: true }).click();
  await page.waitForTimeout(500);
  await waitSettled(page);
}
async function readSaved(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { architectKey } = await import("/src/studio/architect/persistence.ts");
    const { readExportLog } = await import("/src/studio/exportLog.ts");
    const job = useStudio.getState().job;
    const saved = JSON.parse(localStorage.getItem(architectKey(job.id)) ?? "null");
    return {
      jobId: job.id, savedDesign: !!saved, refs: saved?.externalReferences ?? [], issues: saved?.issues?.length ?? 0, lines: saved?.lines?.length ?? 0,
      revision: saved?.revision ?? null, exportLog: readExportLog(localStorage, job.id).map((e) => e.kind + ":" + e.filename),
    };
  });
}
async function readRows(page) {
  return page.evaluate(async () => {
    const jobId = (await import("/src/studio/store.ts")).useStudio.getState().job.id;
    // Never create or upgrade the application's database from here: open the existing one at its current version, or report no rows.
    if (!(await indexedDB.databases()).some((d) => d.name === "xray-plan-content-v1")) return [];
    const db = await new Promise((res, rej) => { const r = indexedDB.open("xray-plan-content-v1"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    if (!db.objectStoreNames.contains("projectDocuments")) { db.close(); return []; }
    const rows = await new Promise((res, rej) => { const rq = db.transaction("projectDocuments", "readonly").objectStore("projectDocuments").getAll(); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    db.close();
    const out = [];
    for (const row of rows.filter((r) => r.projectId === jobId)) {
      const digest = await crypto.subtle.digest("SHA-256", row.bytes);
      out.push({ documentId: row.documentId, name: row.name, kind: row.kind, size: row.bytes.byteLength, fieldSha: row.sha256, bytesSha: [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("") });
    }
    return out;
  });
}
async function idbWrite(page, docId, action) {
  return page.evaluate(async ({ docId, action }) => {
    const jobId = (await import("/src/studio/store.ts")).useStudio.getState().job.id;
    const db = await new Promise((res, rej) => { const r = indexedDB.open("xray-plan-content-v1"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => {
      const tx = db.transaction("projectDocuments", "readwrite"), store = tx.objectStore("projectDocuments");
      if (action === "delete") store.delete([jobId, docId]);
      else {
        const rq = store.getAll();
        rq.onsuccess = () => {
          const row = rq.result.find((r) => r.projectId === jobId && r.documentId === docId);
          if (!row) return rej(new Error("The stored source row was not found for the tamper fixture."));
          const bytes = new Uint8Array(row.bytes); bytes[bytes.length - 1] ^= 1; row.bytes = bytes.buffer; store.put(row);
        };
      }
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error ?? new Error("aborted"));
    });
    db.close();
    return { jobId, docId, action };
  }, { docId, action });
}
// A read fault for one stored document, injected below the application at the IndexedDB API: every get() of that key throws, as a failing disk read would.
async function readFault(page, docId, on) {
  return page.evaluate(({ docId, on }) => {
    const w = window;
    if (!w.__i10Fault) {
      w.__i10Fault = { keys: new Set(), original: IDBObjectStore.prototype.get, hits: 0 };
      IDBObjectStore.prototype.get = function patched(key) {
        if (this.name === "projectDocuments" && Array.isArray(key) && w.__i10Fault.keys.has(key[1])) { w.__i10Fault.hits += 1; throw new DOMException("Injected read fault for the I-10 proof", "UnknownError"); }
        return w.__i10Fault.original.apply(this, arguments);
      };
    }
    if (on) w.__i10Fault.keys.add(docId); else w.__i10Fault.keys.delete(docId);
    return { keys: [...w.__i10Fault.keys], hits: w.__i10Fault.hits };
  }, { docId, on });
}
async function faultHits(page) { return page.evaluate(() => window.__i10Fault?.hits ?? 0); }

async function chooseFile(page, trigger, payload) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), trigger.click()]);
  await chooser.setFiles(payload);
}
async function linkFile(page, file) { await chooseFile(page, page.locator(PANEL).getByText("Link external source", { exact: true }), { name: file.name, mimeType: file.mime, buffer: file.bytes }); }
function rowOf(page, name) { return page.locator(PANEL + " ul.arch-external-list > li").filter({ has: page.getByText(name, { exact: true }) }); }
async function relinkFile(page, name, payload) { await chooseFile(page, rowOf(page, name).getByText("Verify / relink / reload", { exact: true }), payload); }
async function dismissBanner(page) {
  const x = page.getByRole("button", { name: "Dismiss drafting error" });
  for (let i = 0; i < 4 && (await x.count()); i++) { await x.first().click(); await page.waitForTimeout(150); }
}
async function reloadToWorkspace(page) {
  await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
  await page.waitForTimeout(900);
  await page.locator(PANEL).waitFor({ timeout: 30000 });
  await waitSettled(page);
}

// ---------------------------------------------------------------- expected strings (computed here, not read from the app)
const WORD = { present: "present", missing: "missing", stale: "stale", unreadable: "unreadable" };
function expectedPanel(statusByKey, refs) {
  const entries = refs.map((r) => ({ name: r.name, status: statusByKey[r.key] ?? "present" }));
  const bad = entries.filter((e) => e.status !== "present");
  const summary = bad.length
    ? `${bad.length} of ${entries.length} linked external source file${entries.length === 1 ? "" : "s"} cannot be verified: ${bad.map((e) => `${e.name} (${e.status})`).join("; ")}.`
    : entries.length === 1 ? "The linked external source is stored in this browser and matches its saved revision." : `All ${entries.length} linked external source files are stored in this browser and match their saved revisions.`;
  const sentence = bad.length ? `Cannot export or issue this design until its linked source files are available and current: ${bad.map((e) => `${e.name} is ${WORD[e.status]}`).join("; ")}. Re-link the exact source or reload the intended revision.` : null;
  return { entries, summary, sentence, blocked: bad.length > 0 };
}
const BLOCKED_NOTE = "Sheet PDF exports and issue creation are blocked until every linked source is current. Re-link the matching source or reload the intended revision.";

// ---------------------------------------------------------------- the journey for one viewport
async function journey(vp) {
  const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], captures: [], downloads: [], notes: {} };
  evidence.runs.push(run);
  const errors = [];
  const check = (name, ok, detail) => { run.checks.push({ name, ok: !!ok, detail: clean(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1400) }); };
  const dlDir = join(tmpRoot, `i10-dl-${tag}-${vp.name}`);
  rmSync(dlDir, { recursive: true, force: true }); mkdirSync(dlDir, { recursive: true });
  const listDl = () => readdirSync(dlDir).filter((f) => statSync(join(dlDir, f)).isFile()).sort();
  const browser = await chromium.launch({ headless: true, downloadsPath: dlDir });
  run.browser = { channel: "chromium", headless: true, version: browser.version() };
  let context = null, page = null;
  const shot = makeShot(run);
  try {
    ({ context, page } = await boot(browser, vp, baseUrl, errors));
    page.on("download", (d) => run.downloads.push({ filename: d.suggestedFilename(), at: Date.now() }));
    await openDesignWorkspace(page);
    await page.locator(PANEL).waitFor({ timeout: 30000 });
    await waitSettled(page);
    await page.locator(PANEL).scrollIntoViewIfNeeded();

    // -------- setup and the self-walk inputs (empty, hostile, huge)
    let panel = await readPanel(page), saved = await readSaved(page), rows0 = await readRows(page);
    check("setup/no-links-initially-says-so", panel.rows.length === 0 && panel.summary === "This design has no linked external source files." && /No external sources are linked to this design\./.test(await page.locator(PANEL).innerText()) && saved.refs.length === 0, { rows: panel.rows.length, summary: panel.summary, refs: saved.refs.length });

    await linkFile(page, { name: "Synthetic-Empty.dxf", mime: "application/dxf", bytes: Buffer.alloc(0) });
    await page.waitForTimeout(1200);
    panel = await readPanel(page); saved = await readSaved(page);
    check("setup/empty-file-refused-no-link-added", /Choose a non-empty external source/.test(panel.alerts.join(" ")) && saved.refs.length === 0 && panel.rows.length === 0, { alerts: panel.alerts, refs: saved.refs.length });
    await dismissBanner(page);

    await linkFile(page, { name: "Synthetic-Not-A-Drawing.dxf", mime: "application/dxf", bytes: Buffer.from("this is plain text and not a DXF drawing") });
    await page.waitForTimeout(1500);
    panel = await readPanel(page); saved = await readSaved(page); const rowsHostile = await readRows(page);
    check("setup/non-drawing-file-refused-nothing-stored", panel.alerts.join(" ").length > 0 && saved.refs.length === 0 && rowsHostile.length === rows0.length, { alerts: panel.alerts, refs: saved.refs.length, storedRows: rowsHostile.length });
    await dismissBanner(page);

    mkdirSync(tmpRoot, { recursive: true });
    const hugePath = join(tmpRoot, `i10-huge-${vp.name}.dxf`);
    const fd = openSync(hugePath, "w"); ftruncateSync(fd, 100 * 1024 * 1024 + 1); closeSync(fd);
    await chooseFile(page, page.locator(PANEL).getByText("Link external source", { exact: true }), hugePath);
    await page.waitForTimeout(1500);
    panel = await readPanel(page); saved = await readSaved(page);
    check("setup/over-limit-file-refused-nothing-stored", /no larger than 100 MB/.test(panel.alerts.join(" ")) && saved.refs.length === 0, { alerts: panel.alerts, refs: saved.refs.length });
    rmSync(hugePath, { force: true });
    await dismissBanner(page);

    // -------- a reference line so the GeoJSON export has something to export (real pointer events on the plan)
    await page.getByRole("button", { name: "Line", exact: true }).click();
    await page.getByRole("button", { name: "Fit", exact: true }).click();
    await page.waitForTimeout(500);
    const pts = await page.evaluate(async () => {
      const svg = document.querySelector('svg[aria-label="Editable architectural plan"]');
      svg.scrollIntoView({ block: "center" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const m = svg.getScreenCTM(), at = (x, y) => { const p = new DOMPoint(x, y).matrixTransform(m); return { x: p.x, y: p.y }; };
      return { a: at(2000, 3000), b: at(5000, 3000), box: svg.getBoundingClientRect().toJSON(), vb: svg.getAttribute("viewBox") };
    });
    for (const p of [pts.a, pts.b]) { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); }
    await page.getByRole("button", { name: "Select", exact: true }).click().catch(() => {});
    await page.waitForTimeout(600);
    saved = await readSaved(page);
    check("setup/reference-line-drawn-for-geojson", saved.lines === 1, { lines: saved.lines, revision: saved.revision, points: pts });

    // -------- link four kinds (DXF, PDF, SVG, DWG), one after another
    for (const file of FILES) {
      await page.locator(PANEL).scrollIntoViewIfNeeded();
      const before = (await readPanel(page)).rows.length;
      await linkFile(page, file);
      await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel + " ul.arch-external-list > li").length === n, [PANEL, before + 1], { timeout: 60000 });
      await waitSettled(page);
    }
    panel = await readPanel(page); saved = await readSaved(page); let rows = await readRows(page);
    const linkedOk = saved.refs.length === 4 && FILES.every((f, i) => {
      const r = saved.refs[i];
      return r?.revision?.name === f.name && r.revision.kind === f.key && r.revision.sha256 === f.sha256 && r.sizeBytes === f.bytes.length && rows.some((row) => row.documentId === r.revision.id && row.bytesSha === f.sha256 && row.fieldSha === f.sha256 && row.size === f.bytes.length);
    });
    check("link/four-kinds-saved-with-exact-hash-size-and-stored-bytes", linkedOk, { refs: saved.refs.map((r) => [r.revision.name, r.revision.kind, r.sizeBytes, r.revision.sha256.slice(0, 12)]), storedRows: rows.length });
    const expAll = expectedPanel({}, FILES);
    const metaOk = FILES.every((f, i) => panel.rows[i]?.name === f.name && panel.rows[i].status === "present" && panel.rows[i].meta[0]?.startsWith(f.key.toUpperCase() + " ") && panel.rows[i].meta[0].includes(f.bytes.length.toLocaleString("en-US") + " bytes") && panel.rows[i].meta[0].includes("SHA-256 " + f.sha256.slice(0, 16)));
    check("link/panel-names-each-file-with-kind-hash-and-present", metaOk && panel.summary === expAll.summary && panel.alerts.length === 0, { rows: panel.rows.map((r) => [r.name, r.status, r.meta[0]]), summary: panel.summary });
    await shot(page, "01-four-sources-linked-and-current.png", "four linked originals (DXF, PDF, SVG, DWG) all present", page.locator(PANEL));

    // -------- export machinery
    async function ensureSheets() {
      const btn = page.getByRole("button", { name: "Export sheet as PDF", exact: true });
      if (!(await btn.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await btn.waitFor({ timeout: 30000 }); }
    }
    async function enabled(locator) {
      for (let i = 0; i < 80; i++) { if (await locator.isEnabled().catch(() => false)) return; await page.waitForTimeout(250); }
      throw Error("button stayed disabled");
    }
    async function prepareIssueReview(purpose) {
      await ensureSheets();
      const issueSet = page.locator("details.arch-issue-set");
      if (!(await issueSet.evaluate((el) => el.open))) await issueSet.locator("summary").click();
      const cb = issueSet.locator("ol.arch-issue-list li input[type=checkbox]").first();
      if (!(await cb.isChecked())) await cb.check();
      await issueSet.getByLabel("Issue purpose", { exact: true }).fill(purpose);
      const reviewBtn = issueSet.getByRole("button", { name: "Review issue", exact: true });
      if ((await reviewBtn.count()) && (await reviewBtn.isEnabled())) await reviewBtn.click();
      const review = issueSet.locator('[aria-label="Review drawing issue"]');
      await review.waitFor({ timeout: 30000 });
      return review;
    }
    const click = {
      "sheet-pdf": async () => { await ensureSheets(); const b = page.getByRole("button", { name: "Export sheet as PDF", exact: true }); await enabled(b); await b.click(); },
      "issue-pdf": async () => { const review = await prepareIssueReview("For tender - linked sources check"); const b = review.getByRole("button", { name: "Export issue PDF", exact: true }); await enabled(b); await b.click(); },
      dxf: async () => { const b = page.getByRole("button", { name: "Export DXF", exact: true }); await enabled(b); await b.click(); },
      ifc: async () => { const b = page.getByRole("button", { name: "Export IFC", exact: true }); await enabled(b); await b.click(); },
      geojson: async () => {
        const d = page.locator("details.arch-geojson-exchange");
        if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click();
        const lon = d.getByLabel("Anchor longitude (WGS84 degrees)"), lat = d.getByLabel("Anchor latitude (WGS84 degrees)");
        if (!(await lon.inputValue())) { await lon.click(); await lon.fill("153.4"); await lat.click(); await lat.fill("-27.9"); }
        const b = d.getByRole("button", { name: "Export GeoJSON", exact: true }); await enabled(b); await b.click();
      },
    };
    async function snapshot() { return { files: listDl(), events: run.downloads.length, saved: await readSaved(page) }; }
    // One export attempt. expectKind "ok": a download arrives; "refuse": the refusal sentence arrives and nothing is produced.
    async function attempt(id, expectKind) {
      await dismissBanner(page);
      const before = await snapshot();
      await click[id]();
      const out = { id, alert: null, downloaded: false, file: null };
      if (expectKind === "ok") {
        const end = Date.now() + 45000;
        while (Date.now() < end && run.downloads.length === before.events) await page.waitForTimeout(250);
        out.downloaded = run.downloads.length > before.events;
        await page.waitForTimeout(800);
      } else {
        const alert = page.locator(".arch-error").filter({ hasText: /Cannot export or issue this design/ });
        await alert.first().waitFor({ timeout: 12000 }).catch(() => {});
        await page.waitForTimeout(1800);
        out.alert = (await alert.count()) ? clean(await alert.first().innerText()) : null;
        out.downloaded = run.downloads.length > before.events;
      }
      const after = await snapshot();
      out.before = before; out.after = after;
      out.newFiles = after.files.filter((f) => !before.files.includes(f));
      out.issueDelta = after.saved.issues - before.saved.issues;
      out.logDelta = after.saved.exportLog.length - before.saved.exportLog.length;
      out.designSame = JSON.stringify(after.saved.refs) === JSON.stringify(before.saved.refs) && after.saved.revision === before.saved.revision;
      return out;
    }
    async function readLatestDownload(out) {
      if (!out.newFiles.length) return null;
      return readFileSync(join(dlDir, out.newFiles[0]));
    }
    // refuse: all five exports against an expected status map
    async function refuseAll(phase, expected) {
      for (const id of EXPORTS) {
        const out = await attempt(id, "refuse");
        const text = out.alert ?? "";
        check(`${phase}/refused-sentence/${id}`, expected.sentence && text.includes(expected.sentence), { expected: expected.sentence, got: text.slice(0, 600) });
        check(`${phase}/nothing-produced/${id}`, !out.downloaded && out.newFiles.length === 0 && out.issueDelta === 0 && out.logDelta === 0 && out.designSame, { downloadEvent: out.downloaded, newFilesInDownloadsFolder: out.newFiles.length, issueRecordsAdded: out.issueDelta, exportLogEntriesAdded: out.logDelta, designUnchanged: out.designSame, downloadsFolderFiles: out.after.files.length });
      }
    }
    async function okExport(phase, id, validate) {
      const out = await attempt(id, "ok");
      const bytes = await readLatestDownload(out);
      const detail = { downloaded: out.downloaded, newFiles: out.newFiles.length, suggested: run.downloads[run.downloads.length - 1]?.filename, bytes: bytes?.length, issueDelta: out.issueDelta, logDelta: out.logDelta };
      check(`${phase}/export-allowed/${id}`, out.downloaded && out.newFiles.length === 1 && bytes && validate(bytes, out), detail);
      return out;
    }
    const validators = {
      "sheet-pdf": (b, o) => b.subarray(0, 5).toString("ascii") === "%PDF-" && o.logDelta === 1 && o.after.saved.exportLog[0]?.startsWith("sheet-pdf:"),
      "issue-pdf": (b, o) => b.subarray(0, 5).toString("ascii") === "%PDF-" && o.issueDelta === 1,
      dxf: (b, o) => /SECTION[\s\S]*EOF/.test(b.toString("utf8")) && o.logDelta === 1 && o.after.saved.exportLog[0]?.startsWith("architect-dxf:"),
      ifc: (b, o) => b.toString("utf8").startsWith("ISO-10303-21;") && o.logDelta === 1 && o.after.saved.exportLog[0]?.startsWith("architect-ifc:"),
      geojson: (b, o) => { try { const j = JSON.parse(b.toString("utf8")); return j.type === "FeatureCollection" && j.features?.length >= 1 && o.logDelta === 1 && o.after.saved.exportLog[0]?.startsWith("architect-geojson:"); } catch { return false; } },
    };
    async function allExportsAllowed(phase) { for (const id of EXPORTS) await okExport(phase, id, validators[id]); }

    const dwgBtn = page.getByRole("button", { name: "Export DWG", exact: true });
    run.notes.dwgExportButton = { disabled: await dwgBtn.isDisabled().catch(() => null), title: await dwgBtn.getAttribute("title").catch(() => null) };

    // -------- all current: every export works (so a refusal later is a change, not a button that never worked)
    check("base/downloads-folder-empty-before-first-export", listDl().length === 0 && run.downloads.length === 0, { files: listDl().length });
    await allExportsAllowed("base");
    check("base/downloads-folder-holds-five-files", listDl().length === 5, { files: listDl().length });

    // -------- one phase = inject a fault, Check again, read the panel, refuse five exports
    async function panelPhase(phase, statusByKey, shotName, shotKind) {
      await checkAgain(page);
      const exp = expectedPanel(statusByKey, FILES);
      const p = await readPanel(page);
      const rowsOk = FILES.every((f, i) => p.rows[i]?.name === f.name && p.rows[i].status === (statusByKey[f.key] ?? "present") && p.rows[i].statusClass.includes("arch-external-status-" + (statusByKey[f.key] ?? "present")));
      check(`${phase}/panel-names-each-file-and-status`, rowsOk && p.summary === exp.summary && (exp.blocked ? p.alerts.includes(BLOCKED_NOTE) : p.alerts.length === 0), { rows: p.rows.map((r) => [r.name, r.status]), summary: p.summary, alerts: p.alerts.map((a) => a.slice(0, 80)), expectedSummary: exp.summary });
      await page.locator(PANEL).scrollIntoViewIfNeeded();
      await shot(page, shotName, shotKind, page.locator(PANEL));
      return exp;
    }
    function docIdOf(key) { return saved.refs.find((r) => r.revision.name === byKey[key].name)?.revision.id; }
    async function injectedFacts(phase, expectByKey) {
      saved = await readSaved(page); rows = await readRows(page);
      const faultKeys = await page.evaluate(() => [...(window.__i10Fault?.keys ?? [])]);
      const facts = FILES.map((f) => {
        const ref = saved.refs.find((r) => r.revision.name === f.name), id = ref?.revision.id, row = rows.find((r) => r.documentId === id);
        const want = expectByKey[f.key] ?? "present";
        const ok = want === "present" ? !!row && row.bytesSha === ref.revision.sha256 && !faultKeys.includes(id)
          : want === "stale" ? !!row && row.bytesSha !== ref.revision.sha256 && row.fieldSha === ref.revision.sha256
          : want === "missing" ? !row
          : !!row && row.bytesSha === ref.revision.sha256 && faultKeys.includes(id);
        return { key: f.key, want, rowPresent: !!row, bytesMatchSavedHash: row ? row.bytesSha === ref.revision.sha256 : null, faultInjected: faultKeys.includes(id), ok };
      });
      check(`${phase}/stored-facts-match-what-was-done`, facts.every((f) => f.ok), facts);
    }

    // ================= STALE: the DXF's stored bytes change by one bit
    saved = await readSaved(page);
    await page.locator(PANEL).scrollIntoViewIfNeeded();
    await idbWrite(page, docIdOf("dxf"), "corrupt");
    let exp = await panelPhase("stale", { dxf: "stale" }, "02-stale-dxf-panel.png", "DXF stale, three others present, blocked notice");
    await injectedFacts("stale", { dxf: "stale" });
    await refuseAll("stale", exp);
    await dismissBanner(page);
    // The same state after a reload: the saved design and the stored bytes decide, not a remembered check.
    await reloadToWorkspace(page);
    panel = await readPanel(page);
    check("stale/reload-keeps-stale", panel.rows[0]?.status === "stale" && panel.rows.slice(1).every((r) => r.status === "present") && panel.summary === exp.summary, { rows: panel.rows.map((r) => [r.name, r.status]), summary: panel.summary });
    // Repair by choosing the exact original bytes again.
    const dxfIdBefore = docIdOf("dxf"), dxfShaBefore = byKey.dxf.sha256;
    await relinkFile(page, byKey.dxf.name, { name: byKey.dxf.name, mimeType: byKey.dxf.mime, buffer: byKey.dxf.bytes });
    await waitNotice(page, "Repaired the stored Synthetic-External-CAD-Reference.dxf");
    panel = await readPanel(page); saved = await readSaved(page); rows = await readRows(page);
    const dxfRef = saved.refs.find((r) => r.revision.name === byKey.dxf.name);
    check("stale/relink-exact-bytes-restores-present", panel.rows.every((r) => r.status === "present") && /Repaired the stored Synthetic-External-CAD-Reference\.dxf source/.test(panel.notice ?? "") && dxfRef.revision.sha256 === dxfShaBefore && dxfRef.revision.id !== dxfIdBefore && rows.some((r) => r.documentId === dxfIdBefore && r.bytesSha !== dxfShaBefore) && rows.some((r) => r.documentId === dxfRef.revision.id && r.bytesSha === dxfShaBefore) && panel.alerts.length === 0, { notice: panel.notice, statuses: panel.rows.map((r) => r.status), sameHash: dxfRef.revision.sha256 === dxfShaBefore, newDocumentId: dxfRef.revision.id !== dxfIdBefore, conflictingRowKept: rows.some((r) => r.documentId === dxfIdBefore) });
    await shot(page, "03-stale-repaired-by-exact-relink.png", "after re-linking the exact bytes all four are present", page.locator(PANEL));
    await okExport("stale-repaired", "dxf", validators.dxf);

    // ================= MISSING: the PDF's stored document is deleted
    await page.locator(PANEL).scrollIntoViewIfNeeded();
    const pdfId = docIdOf("pdf") ?? (saved = await readSaved(page), docIdOf("pdf"));
    await idbWrite(page, pdfId, "delete");
    exp = await panelPhase("missing", { pdf: "missing" }, "04-missing-pdf-panel.png", "PDF missing, three others present, blocked notice");
    await injectedFacts("missing", { pdf: "missing" });
    await refuseAll("missing", exp);
    await dismissBanner(page);
    const pdfRevisionBefore = saved.refs.find((r) => r.revision.name === byKey.pdf.name).revision.id;
    await relinkFile(page, byKey.pdf.name, { name: byKey.pdf.name, mimeType: byKey.pdf.mime, buffer: byKey.pdf.bytes });
    await waitNotice(page, "Verified Synthetic-External-Plan.pdf");
    panel = await readPanel(page); saved = await readSaved(page); rows = await readRows(page);
    const pdfRef = saved.refs.find((r) => r.revision.name === byKey.pdf.name);
    check("missing/relink-exact-bytes-restores-present", panel.rows.every((r) => r.status === "present") && /Verified Synthetic-External-Plan\.pdf against the exact saved revision/.test(panel.notice ?? "") && pdfRef.revision.id === pdfRevisionBefore && rows.some((r) => r.documentId === pdfRevisionBefore && r.bytesSha === byKey.pdf.sha256), { notice: panel.notice, statuses: panel.rows.map((r) => r.status), rowRestored: rows.some((r) => r.documentId === pdfRevisionBefore) });
    await okExport("missing-repaired", "dxf", validators.dxf);

    // ================= UNREADABLE: one stored read fails (an injected IndexedDB read fault for the SVG's key; the stored bytes themselves are fine)
    await page.locator(PANEL).scrollIntoViewIfNeeded();
    const svgId = docIdOf("svg");
    await readFault(page, svgId, true);
    exp = await panelPhase("unreadable", { svg: "unreadable" }, "05-unreadable-svg-panel.png", "SVG unreadable (injected read fault), three others present, blocked notice");
    await injectedFacts("unreadable", { svg: "unreadable" });
    await refuseAll("unreadable", exp);
    await dismissBanner(page);
    // Choosing the exact bytes while the read still fails must not claim success.
    const hitsBefore = await faultHits(page);
    await relinkFile(page, byKey.svg.name, { name: byKey.svg.name, mimeType: byKey.svg.mime, buffer: byKey.svg.bytes });
    await page.waitForTimeout(2500);
    await waitSettled(page);
    panel = await readPanel(page);
    const svgRow = panel.rows.find((r) => r.name === byKey.svg.name);
    check("unreadable/relink-under-fault-is-refused-and-stays-unreadable", svgRow?.status === "unreadable" && panel.alerts.some((a) => /Could not (save|read) plan content/.test(a)) && (await faultHits(page)) > hitsBefore && !/Verified/.test(panel.notice ?? ""), { svgStatus: svgRow?.status, alerts: panel.alerts.map((a) => a.slice(0, 160)), notice: panel.notice, faultHitsAdded: (await faultHits(page)) - hitsBefore });
    await dismissBanner(page);
    await readFault(page, svgId, false);
    await relinkFile(page, byKey.svg.name, { name: byKey.svg.name, mimeType: byKey.svg.mime, buffer: byKey.svg.bytes });
    await waitNotice(page, "Verified Synthetic-External-Site.svg");
    panel = await readPanel(page);
    check("unreadable/relink-exact-bytes-after-read-works-restores-present", panel.rows.every((r) => r.status === "present") && /Verified Synthetic-External-Site\.svg against the exact saved revision/.test(panel.notice ?? "") && panel.alerts.length === 0, { notice: panel.notice, statuses: panel.rows.map((r) => r.status) });
    await okExport("unreadable-repaired", "dxf", validators.dxf);

    // ================= ALL THREE BAD AT ONCE: DXF stale, PDF missing, SVG unreadable; the DWG stays present and must not be named
    await page.locator(PANEL).scrollIntoViewIfNeeded();
    saved = await readSaved(page);
    await idbWrite(page, docIdOf("dxf"), "corrupt");
    await idbWrite(page, docIdOf("pdf"), "delete");
    await readFault(page, docIdOf("svg"), true);
    const allBad = { dxf: "stale", pdf: "missing", svg: "unreadable" };
    exp = await panelPhase("allbad", allBad, "06-three-bad-at-once-panel.png", "DXF stale, PDF missing, SVG unreadable, DWG present");
    await injectedFacts("allbad", allBad);
    // refuse the five exports; the DXF refusal is also captured on screen
    for (const id of EXPORTS) {
      const out = await attempt(id, "refuse");
      const text = out.alert ?? "";
      check(`allbad/refused-sentence/${id}`, exp.sentence && text.includes(exp.sentence) && !text.includes(byKey.dwg.name), { expected: exp.sentence, got: text.slice(0, 700) });
      check(`allbad/nothing-produced/${id}`, !out.downloaded && out.newFiles.length === 0 && out.issueDelta === 0 && out.logDelta === 0 && out.designSame, { downloadEvent: out.downloaded, newFilesInDownloadsFolder: out.newFiles.length, issueRecordsAdded: out.issueDelta, exportLogEntriesAdded: out.logDelta, designUnchanged: out.designSame, downloadsFolderFiles: out.after.files.length });
      if (id === "dxf") { await page.locator(".arch-error").first().scrollIntoViewIfNeeded().catch(() => {}); await shot(page, "07-three-bad-dxf-export-refused.png", "DXF export refused, the alert names all three files and their statuses"); }
    }
    await dismissBanner(page);
    run.notes.downloadsFolderAfterAllBad = listDl().length;
    // Reload: the injected read fault is gone, the stored facts (changed bytes, deleted document) are not.
    await reloadToWorkspace(page);
    panel = await readPanel(page);
    check("allbad/reload-keeps-stale-and-missing-clears-fault", panel.rows[0]?.status === "stale" && panel.rows[1]?.status === "missing" && panel.rows[2]?.status === "present" && panel.rows[3]?.status === "present" && panel.summary === expectedPanel({ dxf: "stale", pdf: "missing" }, FILES).summary, { rows: panel.rows.map((r) => [r.name, r.status]), summary: panel.summary });
    await shot(page, "08-after-reload-stale-and-missing-remain.png", "after a reload the changed and deleted copies are still reported, the injected fault is gone", page.locator(PANEL));
    const afterReloadExp = expectedPanel({ dxf: "stale", pdf: "missing" }, FILES);
    {
      const out = await attempt("dxf", "refuse");
      check("allbad/after-reload-refusal-names-stale-and-missing", afterReloadExp.sentence && (out.alert ?? "").includes(afterReloadExp.sentence) && !out.downloaded && out.newFiles.length === 0 && out.logDelta === 0, { got: (out.alert ?? "").slice(0, 500) });
      await dismissBanner(page);
    }
    // Repair one at a time: after the first the sentence names only what is left.
    saved = await readSaved(page);
    await relinkFile(page, byKey.dxf.name, { name: byKey.dxf.name, mimeType: byKey.dxf.mime, buffer: byKey.dxf.bytes });
    await waitNotice(page, "Repaired the stored Synthetic-External-CAD-Reference.dxf");
    panel = await readPanel(page);
    const halfExp = expectedPanel({ pdf: "missing" }, FILES);
    check("allbad/repairing-the-dxf-leaves-only-the-pdf-named", panel.rows.map((r) => r.status).join(",") === "present,missing,present,present" && panel.summary === halfExp.summary, { rows: panel.rows.map((r) => [r.name, r.status]), summary: panel.summary });
    {
      const out = await attempt("ifc", "refuse");
      check("allbad/refusal-after-partial-repair-names-only-the-pdf", halfExp.sentence && (out.alert ?? "").includes(halfExp.sentence) && !out.downloaded && out.logDelta === 0, { got: (out.alert ?? "").slice(0, 400) });
      await dismissBanner(page);
    }
    await relinkFile(page, byKey.pdf.name, { name: byKey.pdf.name, mimeType: byKey.pdf.mime, buffer: byKey.pdf.bytes });
    await waitNotice(page, "Verified Synthetic-External-Plan.pdf");
    panel = await readPanel(page);
    check("allbad/repairing-the-pdf-too-restores-all-four-present", panel.rows.every((r) => r.status === "present") && panel.summary === expectedPanel({}, FILES).summary && panel.alerts.length === 0, { rows: panel.rows.map((r) => [r.name, r.status]), summary: panel.summary });
    await shot(page, "09-all-repaired-present.png", "after the last exact re-link all four are present again", page.locator(PANEL));

    // ================= A CHANGED FILE needs a confirm; declining changes nothing
    saved = await readSaved(page); rows = await readRows(page);
    const refsBefore = JSON.stringify(saved.refs), rowsBefore = JSON.stringify(rows.map((r) => [r.documentId, r.bytesSha]).sort());
    const dxfNow = saved.refs.find((r) => r.revision.name === byKey.dxf.name);
    await relinkFile(page, byKey.dxf.name, { name: byKey.dxf.name, mimeType: byKey.dxf.mime, buffer: changedDxf });
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ timeout: 30000 });
    const dialogText = clean(await dialog.innerText());
    check("changed/different-bytes-ask-for-confirmation-naming-the-file", /Synthetic-External-CAD-Reference\.dxf has different contents or identity from the saved Synthetic-External-CAD-Reference\.dxf revision/.test(dialogText) && /Reload this linked reference as a new revision/.test(dialogText), dialogText);
    await shot(page, "10-changed-file-confirmation.png", "the changed file waits for a decision");
    await page.getByRole("button", { name: "Cancel change", exact: true }).click();
    await page.waitForTimeout(1500);
    await waitSettled(page);
    saved = await readSaved(page); rows = await readRows(page); panel = await readPanel(page);
    check("changed/declining-changes-nothing", JSON.stringify(saved.refs) === refsBefore && JSON.stringify(rows.map((r) => [r.documentId, r.bytesSha]).sort()) === rowsBefore && panel.rows.every((r) => r.status === "present") && panel.alerts.length === 0 && !(await page.getByRole("dialog").count()), { sameSavedReferences: JSON.stringify(saved.refs) === refsBefore, sameStoredRows: JSON.stringify(rows.map((r) => [r.documentId, r.bytesSha]).sort()) === rowsBefore, statuses: panel.rows.map((r) => r.status) });
    await relinkFile(page, byKey.dxf.name, { name: byKey.dxf.name, mimeType: byKey.dxf.mime, buffer: changedDxf });
    await page.getByRole("dialog").waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Confirm design change", exact: true }).click();
    await waitNotice(page, "Reloaded Synthetic-External-CAD-Reference.dxf as SHA-256");
    saved = await readSaved(page); rows = await readRows(page); panel = await readPanel(page);
    const dxfNew = saved.refs.find((r) => r.revision.name === byKey.dxf.name), changedSha = sha(changedDxf);
    check("changed/confirming-stores-a-new-revision-and-keeps-the-old", dxfNew.id === dxfNow.id && dxfNew.revision.sha256 === changedSha && dxfNew.revision.id !== dxfNow.revision.id && dxfNew.sizeBytes === changedDxf.length && rows.length === JSON.parse(rowsBefore).length + 1 && rows.some((r) => r.documentId === dxfNow.revision.id && r.bytesSha === byKey.dxf.sha256) && rows.some((r) => r.documentId === dxfNew.revision.id && r.bytesSha === changedSha) && /Reloaded Synthetic-External-CAD-Reference\.dxf as SHA-256/.test(panel.notice ?? "") && panel.rows.every((r) => r.status === "present"), { sameReferenceId: dxfNew.id === dxfNow.id, newSha: dxfNew.revision.sha256.slice(0, 12), expectedSha: changedSha.slice(0, 12), rows: rows.length, notice: panel.notice, statuses: panel.rows.map((r) => r.status) });
    await shot(page, "11-changed-file-confirmed-new-revision.png", "the changed DXF is a new revision, the old copy is kept, all present", page.locator(PANEL));

    // ================= everything restored: all five exports work again
    await allExportsAllowed("final");
    check("final/downloads-folder-holds-every-allowed-export-and-no-refused-one", listDl().length === run.downloads.length && listDl().length === 5 + 3 + 5, { files: listDl().length, downloadEvents: run.downloads.length, expected: 13 });

    // ================= duplicate bytes under a very long name (self-walk: duplicate and huge)
    await page.locator(PANEL).scrollIntoViewIfNeeded();
    await linkFile(page, { name: LONG_NAME, mime: "application/dxf", bytes: changedDxf });
    await page.waitForFunction((sel) => document.querySelectorAll(sel + " ul.arch-external-list > li").length === 5, PANEL, { timeout: 60000 });
    await waitSettled(page);
    panel = await readPanel(page); saved = await readSaved(page);
    const dupOk = panel.rows.length === 5 && panel.rows[4].name === LONG_NAME && panel.rows.every((r) => r.status === "present") && saved.refs.length === 5 && saved.refs[4].revision.sha256 === changedSha && saved.refs[4].revision.id !== saved.refs[3].revision.id;
    const fit = await page.evaluate((sel) => { const p = document.querySelector(sel); return { panel: [p.scrollWidth, p.clientWidth], doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth] }; }, PANEL);
    check("dup/same-bytes-under-a-190-character-name-is-a-separate-link-and-fits", dupOk && fit.panel[0] <= fit.panel[1] + 1 && fit.doc[0] <= fit.doc[1] + 1, { rows: panel.rows.length, nameLength: LONG_NAME.length, fit });
    await shot(page, "12-duplicate-bytes-long-name.png", "the same bytes linked again under a 190-character name wrap inside the panel", page.locator(PANEL));
    await rowOf(page, LONG_NAME).getByRole("button", { name: "Remove reference", exact: true }).click();
    await page.getByRole("dialog").waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: "Confirm design change", exact: true }).click();
    await page.waitForFunction((sel) => document.querySelectorAll(sel + " ul.arch-external-list > li").length === 4, PANEL, { timeout: 30000 });
    await waitSettled(page);
    saved = await readSaved(page);
    check("dup/removing-the-duplicate-leaves-the-four", saved.refs.length === 4 && saved.refs.every((r) => r.revision.name !== LONG_NAME), { refs: saved.refs.length });

    // ================= page-level checks
    const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    check("page/no-horizontal-overflow", overflow.scrollWidth <= overflow.clientWidth + 1, overflow);
    const unexpected = errors.filter((e) => !/Failed to load resource|Injected read fault|plan bytes|source bytes|unavailable/i.test(e));
    check("page/no-unexpected-browser-errors", unexpected.length === 0, unexpected.slice(0, 4).join(" | ") || "none");
    run.notes.browserErrors = errors.slice(0, 10);
    run.notes.downloadsFolderFinal = listDl().length;
  } catch (error) {
    run.crash = clean(error instanceof Error ? (error.stack ?? error.message) : error).slice(0, 1500);
    check("journey/completed-without-crash", false, run.crash);
    if (page) { try { await shot(page, "crash.png", "page at the crash"); } catch { /* keep the crash */ } }
  } finally {
    await context?.close().catch(() => {});
    await browser.close().catch(() => {});
    rmSync(dlDir, { recursive: true, force: true });
  }
}

const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
try {
  if (serial) for (const vp of sizes) await journey(vp);
  else await Promise.all(sizes.map((vp) => journey(vp)));
} finally {
  if (variant) {
    evidence.restore = restoreSource();
    evidence.source.diffAfterRestore = git(["diff", "--stat", "--", "src"]);
    for (const edit of VARIANTS[variant].edits) await waitServed(edit.file, (t) => t === servedBefore[edit.file], "the restored " + edit.file).then(() => { evidence.restore.forEach((r) => { if (r.file === edit.file) r.servedAgainOriginal = true; }); }).catch(() => {});
  }
  evidence.source.changesAfterRun = sourceChanges();
}

// ---------------------------------------------------------------- verdict
let failed = false;
for (const run of evidence.runs) {
  const failing = run.checks.filter((c) => !c.ok).map((c) => c.name);
  run.failing = failing; run.passed = run.checks.length - failing.length; run.total = run.checks.length;
  if (variant) {
    const names = run.checks.map((c) => c.name);
    const expectedFail = names.filter((n) => expectedRed(n));
    run.expectedFailing = expectedFail;
    run.unexpectedPass = expectedFail.filter((n) => !failing.includes(n));
    run.unexpectedFail = failing.filter((n) => !expectedRed(n));
    run.redConfirmed = !run.crash && run.unexpectedPass.length === 0 && run.unexpectedFail.length === 0 && expectedFail.length > 0;
    if (!run.redConfirmed) failed = true;
  } else if (failing.length) failed = true;
}
if (variant) {
  const restoreOk = (evidence.restore ?? []).every((r) => r.identical) && evidence.source.diffAfterRestore === "" && evidence.source.changesAfterRun === "";
  if (!restoreOk) failed = true;
  evidence.restoreVerified = restoreOk;
}
evidence.result = variant ? (failed ? "EXPECTED-RED-NOT-CONFIRMED" : "EXPECTED-RED-CONFIRMED") : (failed ? "FAIL" : "PASS");
evidence.finishedAt = new Date().toISOString();
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
for (const run of evidence.runs) console.log(`${evidence.result} ${tag} ${run.name}: ${run.passed}/${run.total} checks passed` + (run.failing.length ? `; failing: ${run.failing.length}` : "") + (variant ? `; expected-red failing ${run.expectedFailing.length}, unexpected pass ${run.unexpectedPass.length}, unexpected fail ${run.unexpectedFail.length}` : ""));
if (variant) console.log("restore verified: " + evidence.restoreVerified);
if (variant) for (const run of evidence.runs) { if (run.unexpectedPass?.length) console.log(run.name + " UNEXPECTED PASS: " + run.unexpectedPass.join(", ")); if (run.unexpectedFail?.length) console.log(run.name + " UNEXPECTED FAIL: " + run.unexpectedFail.join(", ")); }
if (!variant) for (const run of evidence.runs) for (const c of run.checks.filter((x) => !x.ok)) console.log(`  FAIL ${run.name} ${c.name}: ${c.detail.slice(0, 300)}`);
process.exitCode = failed ? 1 : 0;
