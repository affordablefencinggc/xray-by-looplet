// Z-09 (2026-11-04): the limits the first two Z-09 runs did not reach, in a real headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node z09-limits.mjs <base url> [--viewport=desktop|tablet] [--expect-red=<break name>]
//
// 1. XLSX price workbooks (Estimate > Import price sheet, the real file input):
//      - a zip bomb: under 2 MB compressed, 64 MiB expanded, honest ZIP directory;
//      - the same with a LYING directory (the central directory claims 1000 bytes; only the streamed output can catch it);
//      - boundary: expanded exactly 20 MiB is accepted, expanded 20 MiB + 1 byte is refused;
//      - boundary: exactly 2 MiB is accepted, 2 MiB + 1 byte is refused.
//    Each refusal must be in plain words, leave the project and the price books byte-identical, and a tab click straight afterwards must answer within 1 s.
// 2. Design backup (Design > Architectural workspace > Restore, the real file chooser): exactly 8 MiB (a valid backup padded with white space)
//    reaches the review screen and is cancelled; 8 MiB + 1 byte is refused in words, no review screen, the stored design is untouched.
// 3. Assistant attachment (500 MB limit): the oversized File (500 MiB + 1 byte) exists only inside the page, built from references to one 1 MiB blob,
//    so no 500 MB is ever written to disk. It is DROPPED on the assistant (the app's drop target), because the app's file-chooser path loses every file
//    (a defect measured and recorded below, not fixed). A hostile stand-in provider sits behind the assistant route and must never be called.
//
// --expect-red=<name> makes ONE named deliberate break of the source (the break table below), runs the same journey, requires exactly the named checks to
// FAIL, then restores the source byte for byte (git blob hash compared) and checks `git status -- src` is empty.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, openSync, closeSync, ftruncateSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { installProvider, openAssistant, storedDesign, openDesignWithDemonstration } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
import { MiB, bombWorkbook, lyingBomb, sizedWorkbook, paddedBackup } from "./z09-files.mjs";

const baseUrl = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:8122/";
const redArg = process.argv.find((a) => a.startsWith("--expect-red"));
const breakName = redArg ? redArg.split("=")[1] : null;
const red = !!redArg;
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `z09-limits${red ? "-red-" + breakName : ""}${vpSuffix}.json`);

// ---------------------------------------------------------------- the words the person must read
const EXPAND_SENTENCE = "Workbook expands beyond the 20 MB reading limit. Export only the supplier sheet you need.";
const SIZE_SENTENCE = "Choose a non-empty CSV or XLSX file up to 2 MB.";
const BACKUP_SENTENCE = "Design backup exceeds 8 MB.";
const ATTACH_SENTENCE = "Each file must be non-empty and no larger than 500 MB.";

// ---------------------------------------------------------------- deliberate breaks (each names every layer the limit passes through)
const BREAKS = {
  // One constant feeds the ZIP-directory check AND the streamed-output check; the CRC/size check behind them speaks different words.
  "expansion-limit": { file: "src/studio/pricing/priceWorkbook.ts", from: "export const WORKBOOK_EXPANDED_LIMIT = 20 * 1024 * 1024;", to: "export const WORKBOOK_EXPANDED_LIMIT = 1024 * 1024 * 1024;",
    expectFail: ["xlsx-bomb-limit-plus-one-refused", "xlsx-bomb-limit-plus-one-words", "xlsx-bomb-64mib-refused", "xlsx-bomb-64mib-words", "xlsx-bomb-lying-directory-words"] },
  // One constant feeds the panel's check (PriceBookPanel.tsx), the workbook reader's check (priceWorkbook.ts) and the stored record's schema (priceBooks.ts).
  "size-limit": { file: "src/studio/pricing/priceBooks.ts", from: "export const PRICE_CSV_LIMIT = 2 * 1024 * 1024;", to: "export const PRICE_CSV_LIMIT = 64 * 1024 * 1024;",
    expectFail: ["xlsx-size-limit-plus-one-refused", "xlsx-size-limit-plus-one-words"] },
  // Only the panel's own check is removed: the reader's check behind it still refuses, in different words (shows the layers are separate).
  "size-limit-panel-only": { file: "src/studio/pricing/PriceBookPanel.tsx", from: "if (!candidate.size || candidate.size > PRICE_CSV_LIMIT) throw Error(", to: "if (!candidate.size) throw Error(",
    expectFail: ["xlsx-size-limit-plus-one-words"] },
  "backup-8mb": { file: "src/studio/architect/ArchitectWorkspace.tsx", from: "if (f.size > 8 * 1024 * 1024) throw Error(", to: "if (f.size > 64 * 1024 * 1024) throw Error(",
    expectFail: ["backup-over-limit-words", "backup-over-limit-no-review-screen"] },
  // One constant feeds validateAssistantFile in the attach handler and again inside storeAssistantFile.
  "attachment-500mb": { file: "src/studio/assistant/attachmentFiles.ts", from: "export const MAX_ASSISTANT_FILE_BYTES = 500 * 1024 * 1024;", to: "export const MAX_ASSISTANT_FILE_BYTES = 4096 * 1024 * 1024;",
    expectFail: ["assistant-over-limit-words", "assistant-over-limit-nothing-stored", "assistant-boundary-limit-plus-one-throws"] },
};
if (red && !BREAKS[breakName]) { console.error("unknown break: " + breakName + " (known: " + Object.keys(BREAKS).join(", ") + ")"); process.exit(2); }
const def = red ? BREAKS[breakName] : null;

const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Vite stamps module imports with ?t=<time> after every edit; the stamps are removed so a restored module compares equal to the original.
async function served(file) { try { const r = await fetch(new URL("/" + file, baseUrl)); return r.ok ? (await r.text()).replace(/\?t=\d+/g, "") : "HTTP " + r.status; } catch (e) { return "ERR " + e.message; } }
async function waitServed(file, predicate, what) {
  for (let i = 0; i < 80; i++) { const text = await served(file); if (predicate(text)) return text; await sleep(250); }
  throw Error("the dev server did not serve " + what + " for " + file);
}
async function applyBreak() {
  const abs = join(repoRoot, def.file), original = readFileSync(abs), text = original.toString("utf8");
  if (text.split(def.from).length !== 2) throw Error("break target must appear exactly once in " + def.file);
  const handle = { abs, original, blob: git(["hash-object", def.file]), servedBefore: await served(def.file) };
  writeFileSync(handle.abs, text.replace(def.from, () => def.to));
  handle.applied = true;
  await waitServed(def.file, (t) => t !== handle.servedBefore, "the broken module");
  return handle;
}
async function restoreBreak(handle) {
  if (!handle?.applied) return null;
  writeFileSync(handle.abs, handle.original); handle.applied = false;
  await waitServed(def.file, (t) => t === handle.servedBefore, "the restored module");
  const blobAfter = git(["hash-object", def.file]), srcChanges = git(["status", "--porcelain", "--", "src"]);
  return { file: def.file, blobBefore: handle.blob, blobAfter, identical: handle.blob === blobAfter, srcChanges, srcClean: srcChanges === "" };
}

// ---------------------------------------------------------------- invented files
const dir = mkdtempSync(join(tmpdir(), "xray-z09b-files-"));
const FILES = {};
function addFile(key, name, bytes, extra = {}) { const path = join(dir, name); writeFileSync(path, bytes); FILES[key] = { path, name, bytes: bytes.length, ...extra }; }
{
  const limit = bombWorkbook(20 * MiB), plusOne = bombWorkbook(20 * MiB + 1), big = bombWorkbook(64 * MiB), lying = lyingBomb(64 * MiB);
  addFile("bombLimit", "Z09-expanded-exactly-20MiB.xlsx", limit.bytes, { expanded: limit.expanded });
  addFile("bombPlusOne", "Z09-expanded-20MiB-plus-1.xlsx", plusOne.bytes, { expanded: plusOne.expanded });
  addFile("bomb64", "Z09-zip-bomb-64MiB.xlsx", big.bytes, { expanded: big.expanded });
  addFile("bombLying", "Z09-zip-bomb-lying-directory.xlsx", lying.bytes, { expanded: lying.expanded, claimed: lying.claimed });
  const at = sizedWorkbook(2 * MiB), over = sizedWorkbook(2 * MiB + 1);
  addFile("sizeAt", "Z09-exactly-2MiB.xlsx", at.bytes, { expanded: at.expanded });
  addFile("sizePlusOne", "Z09-2MiB-plus-1.xlsx", over.bytes, { expanded: over.expanded });
}
const SMALL_TXT = Buffer.from("Synthetic note for the assistant attachment control.\n");
addFile("smallTxt", "Z09-small-note.txt", SMALL_TXT);
addFile("emptyXlsx", "Z09-empty.xlsx", Buffer.alloc(0));
let sparsePath = null;
try {
  sparsePath = join(dir, "Z09-sparse-500MiB-plus-1.txt"); writeFileSync(sparsePath, "");
  execFileSync("fsutil", ["sparse", "setflag", sparsePath], { stdio: "ignore" });
  const fd = openSync(sparsePath, "r+"); ftruncateSync(fd, 500 * MiB + 1); closeSync(fd);
  FILES.sparse = { path: sparsePath, name: "Z09-sparse-500MiB-plus-1.txt", bytes: 500 * MiB + 1, sparse: true };
} catch (error) { sparsePath = null; FILES.sparse = null; console.log("no sparse file on this machine: " + error.message); }

const state = (page) => page.evaluate(async () => {
  const { useStudio } = await import("/src/studio/store.ts");
  const s = useStudio.getState(), id = s.job.id;
  return { jobId: id, revision: s.job.revision, documents: s.job.documents.filter((d) => d.source !== "sample").length, photos: s.job.photos.length,
    priceBooks: localStorage.getItem("xray:price-books:v1:" + id), jobRaw: localStorage.getItem("xray:fencing-job:v2") };
});
const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function timedTabClick(page, name) {
  const started = Date.now();
  await page.getByRole("button", { name, exact: true }).first().click();
  await page.waitForFunction((n) => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === n && b.getAttribute("aria-current") === "page"), name, { timeout: 10000, polling: "raf" });
  return Date.now() - started;
}
const longTasksReset = (page) => page.evaluate(() => {
  if (!window.__z09Long) { window.__z09Long = { max: 0, count: 0 }; try { new PerformanceObserver((list) => { for (const e of list.getEntries()) { window.__z09Long.max = Math.max(window.__z09Long.max, e.duration); window.__z09Long.count++; } }).observe({ entryTypes: ["longtask"] }); } catch { /* not supported */ } }
  window.__z09Long.max = 0; window.__z09Long.count = 0;
});
const longTasksRead = (page) => page.evaluate(() => ({ maxMs: Math.round(window.__z09Long?.max ?? -1), count: window.__z09Long?.count ?? -1 }));

// ---------------------------------------------------------------- the journey
let evidence, handle = null, failure = null, restoreReport = null, browser = null;
const redChecks = [];
try {
  if (red) handle = await applyBreak();
  evidence = makeEvidence({ schema: "xray.z09.limits/v1", baseUrl, mode: red ? "red:" + breakName : "green", repoRoot,
    sourcePaths: ["src/studio/pricing/priceWorkbook.ts", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/priceWorkbookClient.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/assistant/attachmentFiles.ts", "src/studio/LiveAssistant.tsx", "src/studio/projectActivity.ts"] });
  evidence.files = Object.fromEntries(Object.entries(FILES).filter(([, v]) => v).map(([k, v]) => [k, { name: v.name, bytes: v.bytes, expandedBytes: v.expanded ?? null, directoryClaimsBytes: v.claimed ?? null }]));
  evidence.defects = []; evidence.observations = [];
  if (red) evidence.break = { name: breakName, file: def.file, from: def.from, to: def.to, expectFail: def.expectFail };
  const shot = shotWriter({ packageDir, evidence, red });
  const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };

  for (const vp of selectedViewports()) {
    const errors = [], found = {}, run = vp.name;
    const shotDir = red ? breakName + "/" + vp.name : vp.name;
    const check = (id, pass, detail) => {
      evidence.checks.push({ run, id, pass: !!pass, detail: detail === undefined ? null : detail });
      if (!pass) console.log(`  CHECK FAILED [${vp.name}] ${id}: ${JSON.stringify(detail)}`);
    };
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const apiPosts = [];
    page.on("request", (r) => { if (/\/api\//.test(r.url()) && r.method() !== "GET") apiPosts.push({ url: r.url().replace(/^https?:\/\/[^/]+/, ""), bytes: (r.postData() ?? "").length }); });
    const provider = await installProvider(page, { fail: () => ({ status: 502, json: { error: "assistant failed: hostile stand-in provider (synthetic); nothing here is a real service", retryable: false } }) });
    await longTasksReset(page);
    // the long-task observer must be able to see a freeze: block the page for 130 ms on purpose and require it to be reported
    await page.evaluate(() => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < 130); }, 10); }); // a timer task, as the page's own code would run
    await sleep(600);
    const observerProbe = await longTasksRead(page);
    check("long-task-observer-sees-a-130ms-block", observerProbe.maxMs >= 100, observerProbe);
    await longTasksReset(page);

    // ============================================================ 1. XLSX
    const section = page.locator('section[aria-label="Project price books"]');
    async function openImport() {
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await section.waitFor({ timeout: 60000 });
      if (!(await section.locator('input[aria-label="Supplier price file"]').count())) await section.getByRole("button", { name: "Import price sheet" }).click();
      await section.locator('input[aria-label="Supplier price file"]').waitFor({ state: "attached" });
    }
    const readSection = () => page.evaluate(() => {
      const s = document.querySelector('section[aria-label="Project price books"]');
      if (!s) return null;
      const notices = [...s.querySelectorAll('.price-notice[role="status"]:not(.pricing-research-status)')].map((n) => n.innerText.trim()).filter((t) => t && t !== "Library reloaded." && !/^Reading workbook/.test(t));
      return { state: s.getAttribute("data-price-import-state"), notice: notices.join(" | "), reading: !!s.querySelector('.price-notice[role="status"]:not(.pricing-research-status) button'),
        fileLine: [...s.querySelectorAll("p strong")].map((n) => n.innerText.trim()).join(" | "),
        sheets: [...s.querySelectorAll('select[aria-label="Workbook worksheet"] option')].map((o) => o.textContent.trim()),
        reviewButton: [...s.querySelectorAll("button")].some((b) => /Review import/.test(b.textContent)) };
    });
    const before = await state(page);
    await openImport();
    const xlsxCases = [
      { id: "xlsx-bomb-limit", file: "bombLimit", expect: "accepted" },
      { id: "xlsx-bomb-limit-plus-one", file: "bombPlusOne", expect: "refused", words: EXPAND_SENTENCE },
      { id: "xlsx-bomb-64mib", file: "bomb64", expect: "refused", words: EXPAND_SENTENCE, shot: ["10-xlsx-zip-bomb-refused.png", "an XLSX under 2 MB compressed and 64 MiB expanded (honest directory) refused in words"] },
      { id: "xlsx-bomb-lying-directory", file: "bombLying", expect: "refused", words: EXPAND_SENTENCE, shot: ["11-xlsx-lying-directory-bomb-refused.png", "the same bomb with a lying ZIP directory refused in words"] },
      { id: "xlsx-size-limit", file: "sizeAt", expect: "accepted", shot: ["13-xlsx-exactly-2mib-accepted.png", "an XLSX of exactly 2 MiB is read: the worksheet picker appears"] },
      { id: "xlsx-size-limit-plus-one", file: "sizePlusOne", expect: "refused", words: SIZE_SENTENCE, shot: ["12-xlsx-over-2mib-refused.png", "an XLSX one byte over 2 MiB refused in words"] },
      // self-walk (green run only, so the named breaks are judged on the cases above): an empty file, and the same bomb chosen a second time
      ...(red ? [] : [
        { id: "xlsx-empty-file", file: "emptyXlsx", expect: "refused", words: SIZE_SENTENCE, shot: ["18-xlsx-empty-file-refused.png", "a zero-byte .xlsx refused in words"] },
        { id: "xlsx-bomb-64mib-chosen-again", file: "bomb64", expect: "refused", words: EXPAND_SENTENCE },
      ]),
    ];
    found.xlsx = {};
    for (const c of xlsxCases) {
      await openImport();
      await section.getByRole("button", { name: "Reload library" }).click();           // puts "Library reloaded." in the notice line: a stale refusal cannot be mistaken for this one
      await page.waitForFunction(() => /Library reloaded\./.test(document.querySelector('section[aria-label="Project price books"]')?.innerText ?? ""), null, { timeout: 5000 }).catch(() => {});
      await longTasksReset(page);
      const started = Date.now();
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(FILES[c.file].path);
      const settled = await page.waitForFunction(() => {
        const s = document.querySelector('section[aria-label="Project price books"]'); if (!s) return null;
        const st = s.getAttribute("data-price-import-state");
        const notices = [...s.querySelectorAll('.price-notice[role="status"]:not(.pricing-research-status)')].map((n) => n.innerText.trim()).filter((t) => t && t !== "Library reloaded." && !/^Reading workbook/.test(t));
        return ["choose-sheet", "ready", "invalid", "review"].includes(st) || notices.length ? true : null;
      }, null, { timeout: 40000, polling: 50 }).then(() => true).catch(() => false);
      const ms = Date.now() - started, seen = await readSection(), longTasks = await longTasksRead(page);
      const fileShown = seen.fileLine.includes(FILES[c.file].name);
      if (c.shot) { await section.locator(".price-notice, .price-fields").first().scrollIntoViewIfNeeded().catch(() => {}); await shot(page, shotDir, c.shot[0], c.shot[1]); }
      const afterState = await state(page);
      const clickMs = await timedTabClick(page, "Takeoff");
      found.xlsx[c.id] = { file: FILES[c.file].name, bytes: FILES[c.file].bytes, expandedBytes: FILES[c.file].expanded, settled, ms, seen, longTasks, tabClickMs: clickMs };
      if (c.expect === "refused") {
        check(c.id + "-refused", settled && seen.state === "idle" && !fileShown && !seen.reviewButton && seen.notice.length > 0, { state: seen.state, notice: seen.notice, fileShown });
        check(c.id + "-words", seen.notice === c.words, { says: seen.notice, expected: c.words });
      } else {
        check(c.id + "-accepted", settled && seen.state === "choose-sheet" && fileShown && seen.sheets.includes("Prices"), { state: seen.state, fileLine: seen.fileLine, sheets: seen.sheets, notice: seen.notice });
      }
      check(c.id + "-store-unchanged", sameState(afterState, before), { revisionBefore: before.revision, revisionAfter: afterState.revision });
      check(c.id + "-responsive", clickMs < 1000, { tabClickMs: clickMs, longestTaskMs: longTasks.maxMs });
      step(`${vp.name} ${c.id} ${c.expect} (${seen.state}: ${seen.notice.slice(0, 70)}) ${clickMs} ms`);
    }

    // ============================================================ 2. design backup
    await openDesignWithDemonstration(page);
    const designBefore = await storedDesign(page, before.jobId);
    const design = JSON.parse(designBefore);
    check("backup-design-loaded", !!design?.name && design.name !== "Z09 incoming backup", { name: design?.name, revision: design?.revision });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Backup/ }).first().click()]);
    const downloaded = join(dir, "design-backup-download.json"); await download.saveAs(downloaded);
    const incoming = { ...JSON.parse(readFileSync(downloaded, "utf8")), name: "Z09 incoming backup" };
    const incomingText = JSON.stringify(incoming, null, 2);
    const backupFiles = { at: paddedBackup(incomingText, 8 * MiB), over: paddedBackup(incomingText, 8 * MiB + 1) };
    for (const [k, buf] of Object.entries(backupFiles)) { const name = k === "at" ? "Z09-design-backup-exactly-8MiB.json" : "Z09-design-backup-8MiB-plus-1.json"; addFile("backup_" + k, name, buf); evidence.files["backup_" + k] = { name, bytes: buf.length }; }
    const restoreWith = async (file) => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).first().click()]);
      await chooser.setFiles(FILES[file].path);
    };
    const reviewScreen = () => page.getByText("Review the design backup before replacing the current design.").first();
    const designAlert = () => page.locator('.arch-error[role="alert"]');
    found.backup = {};
    // ---- 8 MiB + 1 byte
    await longTasksReset(page);
    await restoreWith("backup_over");
    const overOutcome = await Promise.race([
      designAlert().first().waitFor({ timeout: 15000 }).then(() => "alert"),
      reviewScreen().waitFor({ timeout: 15000 }).then(() => "review"),
    ]).catch(() => "nothing");
    await page.waitForTimeout(400);
    const alertText = clean((await designAlert().allInnerTexts().catch(() => [])).join(" | ")).replace(/\s+/g, " ").replace(/\s*x$/, "").trim();
    const reviewOpenedForOver = await reviewScreen().isVisible().catch(() => false);
    if (overOutcome === "alert") await designAlert().first().scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, shotDir, "14-design-backup-over-8mb-refused.png", "a design backup one byte over 8 MiB: what the person is told, and no review screen");
    if (reviewOpenedForOver) { await page.getByRole("button", { name: "Cancel change" }).click(); await page.waitForTimeout(500); } // a broken build opens the review screen: cancel it, nothing is replaced
    const overStored = await storedDesign(page, before.jobId), overLong = await longTasksRead(page);
    const overClick = await timedTabClick(page, "Takeoff");
    found.backup.over = { outcome: overOutcome, alertText, reviewOpenedForOver, tabClickMs: overClick, longTasks: overLong };
    check("backup-over-limit-words", alertText.includes(BACKUP_SENTENCE), { says: alertText });
    check("backup-over-limit-no-review-screen", !reviewOpenedForOver, { reviewOpenedForOver });
    check("backup-over-limit-store-unchanged", overStored === designBefore, { sameBytes: overStored === designBefore });
    check("backup-over-limit-responsive", overClick < 1000, { tabClickMs: overClick, longestTaskMs: overLong.maxMs });
    // ---- exactly 8 MiB: past the size check, to the review screen, then cancelled
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    const dismiss = page.getByRole("button", { name: "Dismiss drafting error" });
    if (await dismiss.count()) await dismiss.first().click().catch(() => {});
    await restoreWith("backup_at");
    const atOpened = await reviewScreen().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    const atIncoming = atOpened ? clean(await page.locator("[data-backup-incoming]").first().innerText().catch(() => "")) : "";
    if (atOpened) await shot(page, shotDir, "15-design-backup-exactly-8mb-reaches-review.png", "a design backup of exactly 8 MiB passes the size check and reaches the review screen (then cancelled)");
    if (atOpened) { await page.getByRole("button", { name: "Cancel change" }).click(); await page.waitForTimeout(600); }
    const atStored = await storedDesign(page, before.jobId);
    found.backup.at = { reachedReview: atOpened, incoming: atIncoming };
    check("backup-at-limit-reaches-review", atOpened && /Z09 incoming backup/.test(atIncoming), { atOpened, atIncoming });
    check("backup-at-limit-cancel-store-unchanged", atStored === designBefore, { sameBytes: atStored === designBefore, currentName: JSON.parse(atStored).name });
    step(`${vp.name} design backup (over: ${overOutcome} "${alertText.slice(0, 60)}", at-limit review ${atOpened})`);

    // ============================================================ 3. assistant attachment
    await openAssistant(page);
    const assistantBefore = await state(page);
    const message = async () => clean(await page.locator("p.live-assistant-message").first().innerText().catch(() => "")).replace(/\s+/g, " ");
    const stored = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const m = await import("/src/studio/assistant/attachmentFiles.ts"); return (await m.listAssistantFiles(useStudio.getState().job.id)).map((f) => ({ name: f.name, size: f.size })); });
    const waitMessage = (pattern, timeout = 10000) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector("p.live-assistant-message")?.innerText ?? ""), pattern.source, { timeout }).then(() => true).catch(() => false);
    // The page builds a File of `size` bytes from references to ONE 1 MiB blob (no copy, nothing on disk) and drops it on the assistant like a person dragging a file in.
    const drop = (name, size) => page.evaluate(({ name, size, MiB }) => {
      const unit = new Blob([new Uint8Array(MiB).fill(0x20)]), whole = Math.floor(size / MiB), rest = size - whole * MiB;
      const parts = Array.from({ length: whole }, () => unit); if (rest) parts.push(new Blob([new Uint8Array(rest).fill(0x20)]));
      const file = new File(parts, name, { type: "text/plain" });
      const dt = new DataTransfer(); dt.items.add(file);
      const event = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true });
      (document.querySelector(".live-assistant-panel") ?? document.body).dispatchEvent(event);
      return { size: file.size, handled: event.defaultPrevented };
    }, { name, size, MiB });
    found.assistant = {};
    // ---- 3a. control: a small valid file dropped the same way is stored
    const small = await drop("Z09-dropped-note.txt", 64);
    const smallSaved = await waitMessage(/Files saved\./);
    const afterSmall = await stored();
    found.assistant.control = { dropped: small, message: await message(), stored: afterSmall };
    check("assistant-control-small-file-stored", smallSaved && afterSmall.some((f) => f.name === "Z09-dropped-note.txt" && f.size === 64), found.assistant.control);
    // ---- 3b. the real validator at the boundary
    const boundary = await page.evaluate(async () => {
      const m = await import("/src/studio/assistant/attachmentFiles.ts"), MiB = 1048576;
      const attempt = (size, name = "a.txt") => { try { m.validateAssistantFile({ name, size }); return "accepted"; } catch (e) { return e.message; } };
      return { limit: m.MAX_ASSISTANT_FILE_BYTES, atLimit: attempt(500 * MiB), plusOne: attempt(500 * MiB + 1), empty: attempt(0), wrongKind: attempt(10, "program.exe") };
    });
    found.assistant.boundary = boundary;
    check("assistant-boundary-limit-accepted", boundary.atLimit === "accepted", boundary);
    check("assistant-boundary-limit-plus-one-throws", boundary.plusOne === ATTACH_SENTENCE, boundary);
    check("assistant-boundary-empty-and-wrong-kind-refused", boundary.empty === ATTACH_SENTENCE && /Choose PDF, PNG/.test(boundary.wrongKind), boundary);
    // ---- 3c. the file-chooser path (Add to assistant > Upload files): measured, recorded as a defect if files are lost
    async function viaChooser(file, label) {
      const countBefore = (await stored()).length;
      await page.getByRole("button", { name: "Add to assistant", exact: true }).click();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Upload files/ }).click()]);
      await chooser.setFiles(file.path);
      await page.waitForTimeout(3500);
      const msg = await message(), countAfter = (await stored()).length;
      return { label, file: file.name, bytes: file.bytes, message: msg, storedBefore: countBefore, storedAfter: countAfter };
    }
    found.assistant.chooserSmall = await viaChooser(FILES.smallTxt, "a small valid file through the real file chooser");
    await shot(page, shotDir, "17-assistant-file-chooser-says-saved.png", "the assistant's file chooser: a small valid file is chosen, the screen says 'Files saved.' and nothing is stored");
    if (FILES.sparse) found.assistant.chooserOversized = await viaChooser(FILES.sparse, "a sparse 500 MiB + 1 byte file through the real file chooser");
    const chooserLost = found.assistant.chooserSmall.storedAfter === found.assistant.chooserSmall.storedBefore;
    if (chooserLost) evidence.defects.push({ id: "assistant-file-chooser-loses-files", where: "src/studio/LiveAssistant.tsx onChange of the 'Attach files to assistant' input, with attachImages and src/studio/projectActivity.ts withProjectActivity",
      input: "any file chosen through Add to assistant > Upload files (a valid 53-byte .txt)", observed: found.assistant.chooserSmall.message + " | files stored before and after: " + found.assistant.chooserSmall.storedBefore + " and " + found.assistant.chooserSmall.storedAfter,
      oversizedAlso: found.assistant.chooserOversized ? found.assistant.chooserOversized.message + " | stored before and after: " + found.assistant.chooserOversized.storedBefore + " and " + found.assistant.chooserOversized.storedAfter : null });
    check("assistant-chooser-path-oversized-stores-nothing", !found.assistant.chooserOversized || found.assistant.chooserOversized.storedAfter === found.assistant.chooserOversized.storedBefore, found.assistant.chooserOversized ?? "no sparse file");
    // ---- 3d. the oversized drop: 500 MiB + 1 byte
    const storedBeforeOver = await stored();
    await longTasksReset(page);
    const over = await drop("Z09-oversized-attachment.txt", 500 * MiB + 1);
    const refused = await waitMessage(new RegExp(ATTACH_SENTENCE.replace(/[.]/g, "\\.")), red ? 12000 : 10000);
    const overMessage = await message();
    await page.locator("p.live-assistant-message").first().scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, shotDir, "16-assistant-over-500mb-refused.png", "an attachment of 500 MiB + 1 byte dropped on the assistant: what the person is told");
    found.assistant.over = { dropped: over, message: overMessage, refusedInWords: refused };
    check("assistant-drop-handled", over.size === 500 * MiB + 1 && over.handled, over);
    check("assistant-over-limit-words", overMessage === ATTACH_SENTENCE, { says: overMessage });
    // a build WITHOUT the limit is hashing and storing the 500 MiB file: let it finish (or fail) so what it stored can be read back
    if (red) for (let i = 0; i < 150; i++) { if ((await stored()).length > storedBeforeOver.length || /storage|could not|failed|no larger/i.test(await message())) break; await sleep(1000); }
    const settledMessage = await message(), storedAfterOver = await stored();
    found.assistant.over.settledMessage = settledMessage; found.assistant.over.storedAfter = storedAfterOver;
    check("assistant-over-limit-nothing-stored", storedAfterOver.length === storedBeforeOver.length, { before: storedBeforeOver.length, after: storedAfterOver.length, settledMessage });
    if (!red) {
      const overLongTasks = await longTasksRead(page), clickMs = await timedTabClick(page, "Takeoff");
      found.assistant.over.tabClickMs = clickMs; found.assistant.over.longTasks = overLongTasks;
      check("assistant-over-limit-responsive", clickMs < 1000, { tabClickMs: clickMs, longestTaskMs: overLongTasks.maxMs });
      const afterOverState = await state(page);
      check("assistant-over-limit-project-unchanged", sameState(afterOverState, assistantBefore), { revisionBefore: assistantBefore.revision, revisionAfter: afterOverState.revision });
      // not wedged: a small file dropped afterwards is stored
      await openAssistant(page);                                                          // the panel is open already unless the tab click closed it; this only opens it when it is not
      await drop("Z09-dropped-after-refusal.txt", 32);
      const after = await waitMessage(/Files saved\./), listAfter = await stored();
      found.assistant.afterRefusal = { message: await message(), stored: listAfter.map((f) => f.name) };
      check("assistant-after-refusal-small-file-stored", after && listAfter.some((f) => f.name === "Z09-dropped-after-refusal.txt"), found.assistant.afterRefusal);
      check("assistant-hostile-provider-never-called", provider.turns.length === 0, { providerRequests: provider.turns.length });
    } else {
      // the broken build stored the 500 MiB file in the throwaway browser profile, which is discarded with the context
    }
    // ============================================================ 4. self-walk: reload (green run only). What is stored before the reload is what is there after it.
    if (!red) {
      const pre = { state: await state(page), design: await storedDesign(page, before.jobId), files: await stored() };
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2200);
      const post = { state: await state(page), design: await storedDesign(page, before.jobId), files: await stored() };
      const reloadClick = await timedTabClick(page, "Takeoff");
      found.reload = { filesBefore: pre.files, filesAfter: post.files, tabClickMs: reloadClick };
      check("reload-project-and-price-books-unchanged", sameState(pre.state, post.state), { revisionBefore: pre.state.revision, revisionAfter: post.state.revision });
      check("reload-design-unchanged", pre.design === post.design && !!post.design, { sameBytes: pre.design === post.design });
      check("reload-assistant-files-unchanged", JSON.stringify(pre.files) === JSON.stringify(post.files), { before: pre.files, after: post.files });
      check("reload-no-oversized-file-persisted", post.files.every((f) => f.size < 500 * MiB), { sizes: post.files.map((f) => f.size) });
      check("reload-responsive", reloadClick < 1000, { tabClickMs: reloadClick });
    }
    // ---- whole-run: nothing large ever left the browser
    found.apiPosts = apiPosts;
    check("no-request-carried-a-big-body", apiPosts.every((p) => p.bytes < 1024 * 1024), { posts: apiPosts.length, largest: Math.max(0, ...apiPosts.map((p) => p.bytes)) });
    check("no-browser-errors", errors.filter((e) => !/Failed to load resource|\/api\/(session|auth)/i.test(e)).length === 0, errors.map(clean).slice(0, 5));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
} catch (error) { failure = error; }
finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  try { restoreReport = await restoreBreak(handle); } catch (error) { failure ??= error; restoreReport = { error: String(error) }; }
  rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------- verdict
if (!evidence) { console.error("no evidence: " + (failure?.stack ?? failure)); process.exit(1); }
const failed = [...new Set(evidence.checks.filter((c) => !c.pass).map((c) => c.id))].sort();
const perRun = Object.fromEntries(evidence.runs.map((r) => [r.name, evidence.checks.filter((c) => c.run === r.name && !c.pass).map((c) => c.id).sort()]));
evidence.summary = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, failed, failedPerRun: perRun };
if (red) {
  const expected = [...def.expectFail].sort();
  const exact = JSON.stringify(failed) === JSON.stringify(expected) && Object.values(perRun).every((f) => JSON.stringify(f) === JSON.stringify(expected));
  evidence.redVerdict = { break: breakName, expected, failed, exact, restore: restoreReport };
  const restored = !!restoreReport?.identical && !!restoreReport?.srcClean;
  evidence.redVerdict.restored = restored;
  finish(evidence, resultPath, failure ?? Error(`red run (${breakName}): failing checks = ${failed.join(", ") || "none"}`));
  console.log(`Z-09 red (${breakName}) ${exact && restored ? "AS EXPECTED" : "UNEXPECTED"}: failed ${JSON.stringify(failed)}; expected ${JSON.stringify(expected)}; source restored byte for byte: ${restored}`);
  process.exit(exact && restored && !failure ? 0 : 1);
} else {
  const ok = !failure && failed.length === 0 && evidence.runs.length === selectedViewports().length;
  finish(evidence, resultPath, failure ?? (failed.length ? Error("checks failed: " + failed.join(", ")) : null));
  if (ok) console.log(`Z-09 limits PASS: ${evidence.runs.length} viewports, ${evidence.checks.length} checks, ${evidence.screenshots.length} captures, defects recorded: ${evidence.defects.length}`);
  else console.error("Z-09 limits FAIL: " + (failure?.message ?? failed.join(", ")));
  process.exit(ok ? 0 : 1);
}
