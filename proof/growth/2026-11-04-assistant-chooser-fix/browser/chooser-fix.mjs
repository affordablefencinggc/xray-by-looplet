// Assistant file chooser fix (2026-11-04): the "Attach files to assistant" input lost every file it was given and still said "Files saved."
// Real headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer clicks, the real file chooser.
//
//   node chooser-fix.mjs <base url> [--viewport=desktop|tablet] [--baseline | --expect-red]
//
//   (no flag)      GREEN: every check must pass on the fixed source.
//   --baseline     run on the source AS IT IS (before the fix is applied) and require exactly the defect checks to fail: the reproduction.
//   --expect-red   temporarily put the one original line back in src/studio/LiveAssistant.tsx, require exactly the defect checks to fail at
//                  both sizes, then restore the file byte for byte (git blob hash compared, `git status -- src` empty).
//
// The journey (each check reads stored state or page text, not only a screenshot):
//   a  a small valid .txt chosen with the real file chooser (Add to assistant > Upload files) is STORED: the stored file count goes up by one,
//      the stored record carries the SHA-256 of the bytes the harness wrote, the message names the file while it saves, the file shows as an
//      attached chip and in Project files.
//   b  two files chosen at once are both stored.
//   c  a 500 MiB + 1 byte File built inside the page (blob references, nothing on disk) put into the input and a change event fired is refused
//      in plain words, nothing is stored and the screen never says it saved anything. c2: the same size as a sparse file through the real chooser.
//   d  a file of a type the assistant does not accept is refused in words, nothing stored.
//   e  after a reload what was stored is still there, byte for byte (names, sizes, SHA-256), and Project files lists it.
//   Self-walk: an empty selection, a cancelled chooser, 21 files at once, the same file chosen twice, a good file with a bad one in the same
//   selection (recorded, not judged), and a reference image through "References & inspiration" (the second entry to the same input).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { closeSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, finish, clean, selectedViewports, viewportFilter, bootPage, sha } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { installProvider, openAssistant } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const baseUrl = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:8122/";
const red = process.argv.includes("--expect-red"), baseline = process.argv.includes("--baseline");
const mode = red ? "red" : baseline ? "baseline" : "green";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `chooser-fix${mode === "green" ? "" : "-" + mode}${vpSuffix}.json`);
const TIP = "52c69cbf4"; // the integration tip this fix branched from: `src` may differ from it only by the fix files below
const FIX_FILES = ["src/studio/LiveAssistant.tsx", "src/studio/LiveAssistant.assets.scope.test.ts"];

// ---------------------------------------------------------------- the words the person must read
const SAVED = /^Files saved\. Previews and selected pages are sent to the assistant; originals stay in Project files\.$/;
const ATTACH_SENTENCE = "Each file must be non-empty and no larger than 500 MB.";
const TYPE_SENTENCE = "Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files.";
const COUNT_SENTENCE = "Choose up to 20 files per selection or message.";
const REFERENCE_SAVED = "Added to References. Choose Use in message when ready.";
const MiB = 1024 * 1024;

// ---------------------------------------------------------------- the one deliberate break: the original line, byte for byte
const BREAK = {
  file: "src/studio/LiveAssistant.tsx",
  from: "void attachImages(Array.from(event.target.files ?? []), uploadKind.current, uploadLibrary.current);",
  to: "void attachImages(event.target.files, uploadKind.current, uploadLibrary.current);",
};
// What must be red when the chooser hands the live FileList over (it is emptied by `event.target.value = ""` before attachImages reads it).
// Checks that pass in the broken build too are the point of the defect: the screen says "Files saved." and a refusal that should leave
// nothing stored leaves nothing stored because nothing is stored at all.
const DEFECT_CHECKS = [
  "a-small-file-stored", "a-small-file-count-up-by-one", "a-small-file-bytes-match", "a-small-file-named-while-saving", "a-small-file-attached-chip", "a-small-file-in-project-files",
  "b-two-files-both-stored", "b-two-files-both-attached", "b-two-files-in-project-files",
  "c-oversized-in-page-refused-in-words", "c-oversized-in-page-never-says-saved",
  "c2-oversized-sparse-chooser-refused-in-words", "c2-oversized-sparse-chooser-never-says-saved",
  "d-disallowed-type-refused-in-words", "d-disallowed-type-never-says-saved",
  "dup-same-file-twice-stored-twice",
  "after-refusal-valid-file-stored",
  "self-21-files-refused-in-words",
  "self-cancel-then-valid-file-stored",
  "f-reference-image-stored", "f-reference-image-card-shown",
  "e-reload-keeps-what-was-stored", "e-reload-project-files-lists-them",
];
const expectFail = [...DEFECT_CHECKS].sort();

const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// proof text stays ASCII: every string read from the page goes through clean() (middle dot, arrows, ellipsis and the like become plain characters)
const cleanDeep = (v) => typeof v === "string" ? clean(v) : Array.isArray(v) ? v.map(cleanDeep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanDeep(x)])) : v;
// Vite stamps module imports with ?t=<time> after every edit; the stamps are removed so a restored module compares equal to the original.
async function served(file) { try { const r = await fetch(new URL("/" + file, baseUrl)); return r.ok ? (await r.text()).replace(/\?t=\d+/g, "") : "HTTP " + r.status; } catch (e) { return "ERR " + e.message; } }
async function waitServed(file, predicate, what) {
  for (let i = 0; i < 80; i++) { const text = await served(file); if (predicate(text)) return text; await sleep(250); }
  throw Error("the dev server did not serve " + what + " for " + file);
}
async function applyBreak() {
  const abs = join(repoRoot, BREAK.file), original = readFileSync(abs), text = original.toString("utf8");
  if (text.split(BREAK.from).length !== 2) throw Error("break target must appear exactly once in " + BREAK.file);
  const handle = { abs, original, blob: git(["hash-object", BREAK.file]), servedBefore: await served(BREAK.file) };
  writeFileSync(handle.abs, text.replace(BREAK.from, () => BREAK.to));
  handle.applied = true;
  await waitServed(BREAK.file, (t) => t !== handle.servedBefore, "the broken module");
  return handle;
}
async function restoreBreak(handle) {
  if (!handle?.applied) return null;
  writeFileSync(handle.abs, handle.original); handle.applied = false;
  await waitServed(BREAK.file, (t) => t === handle.servedBefore, "the restored module");
  const blobAfter = git(["hash-object", BREAK.file]), srcChanges = git(["status", "--porcelain", "--", "src"]);
  return { file: BREAK.file, blobBefore: handle.blob, blobAfter, identical: handle.blob === blobAfter, srcChanges, srcClean: srcChanges === "" };
}

// ---------------------------------------------------------------- invented files (a temporary folder inside this clone; deleted at the end)
const tmpRoot = join(repoRoot, "node_modules", ".cache", "w-tmp");
mkdirSync(tmpRoot, { recursive: true });
const dir = mkdtempSync(join(tmpRoot, "xray-chooser-files-"));
const FILES = {};
function addFile(key, name, bytes) { const path = join(dir, name); writeFileSync(path, bytes); FILES[key] = { path, name, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }; }
addFile("small", "Chooser-note-a.txt", Buffer.from("Synthetic note chosen through the assistant file chooser.\n"));
addFile("twoA", "Chooser-two-a.md", Buffer.from("# Synthetic markdown, first of two files chosen at once\n"));
addFile("twoB", "Chooser-two-b.csv", Buffer.from("item,qty\nsynthetic post,4\nsynthetic rail,8\n"));
addFile("bad", "Chooser-program.exe", Buffer.from("MZ synthetic bytes, not a program\n"));
addFile("afterRefusal", "Chooser-after-refusal.txt", Buffer.from("Synthetic note chosen after a refusal.\n"));
addFile("afterCancel", "Chooser-after-cancel.txt", Buffer.from("Synthetic note chosen after a cancelled chooser.\n"));
addFile("mixedOk", "Chooser-mixed-ok.txt", Buffer.from("Synthetic note chosen together with a bad file.\n"));
addFile("png", "Chooser-reference.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));
const MANY = Array.from({ length: 21 }, (_, i) => { const name = `Chooser-many-${String(i + 1).padStart(2, "0")}.txt`; addFile("many" + i, name, Buffer.from(`Synthetic file ${i + 1} of 21.\n`)); return FILES["many" + i]; });
let sparse = null;
try {
  const path = join(dir, "Chooser-sparse-500MiB-plus-1.txt"); writeFileSync(path, "");
  execFileSync("fsutil", ["sparse", "setflag", path], { stdio: "ignore" });
  const fd = openSync(path, "r+"); ftruncateSync(fd, 500 * MiB + 1); closeSync(fd);
  sparse = { path, name: "Chooser-sparse-500MiB-plus-1.txt", bytes: 500 * MiB + 1, sparse: true };
} catch (error) { console.log("no sparse file on this machine: " + error.message); }

// ---------------------------------------------------------------- the journey
const INPUT = 'input[aria-label="Attach files to assistant"]';
let evidence, handle = null, failure = null, restoreReport = null, browser = null;
try {
  if (red) handle = await applyBreak();
  // a baseline is only a reproduction if the file under test is byte for byte the one at the tip the fix branched from
  const baselineSource = baseline ? { file: BREAK.file, tipBlob: git(["rev-parse", TIP + ":" + BREAK.file]), workingBlob: git(["hash-object", BREAK.file]) } : null;
  if (baselineSource && baselineSource.tipBlob !== baselineSource.workingBlob) throw Error("baseline needs src/studio/LiveAssistant.tsx as it was at " + TIP + " (blob " + baselineSource.tipBlob + "); the working file is blob " + baselineSource.workingBlob);
  evidence = makeEvidence({ schema: "xray.assistant-chooser-fix/v1", baseUrl, mode, repoRoot,
    sourcePaths: ["src/studio/LiveAssistant.tsx", "src/studio/LiveAssistant.assets.scope.test.ts", "src/studio/assistant/attachmentFiles.ts", "src/studio/projectActivity.ts"] });
  evidence.fix = { files: FIX_FILES, tip: TIP, srcFilesChangedSinceTip: git(["diff", "--name-only", TIP, "HEAD", "--", "src"]).split(/\r?\n/).filter(Boolean),
    note: "The fix is one line of src/studio/LiveAssistant.tsx (the onChange of the Attach files to assistant input) and a test case in src/studio/LiveAssistant.assets.scope.test.ts. The harness treats exactly these two files as the fix." };
  evidence.files = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, { name: v.name, bytes: v.bytes, sha256: v.sha256 }]));
  if (sparse) evidence.files.sparse = { name: sparse.name, bytes: sparse.bytes, sparse: true };
  evidence.observations = [];
  if (baselineSource) evidence.baselineSource = { ...baselineSource, identical: true };
  if (red) evidence.break = { ...BREAK, expectFail };
  if (red || baseline) evidence.expectFail = expectFail;
  const shotDirName = red ? "runs-red" : baseline ? "runs-baseline" : "runs";
  // `files` is "closed" (the default: the status line and the attached chips fit on screen) or "open" (the Project files list is the evidence);
  // `focus` is what is scrolled to the middle of the assistant's own scroll area before the capture.
  const shot = async (page, run, file, kind, { files = "closed", focus = "p.live-assistant-message" } = {}) => {
    const details = page.locator("details.assistant-files").first();
    if (await details.count()) {
      const isOpen = await details.evaluate((d) => d.open);
      if (files === "closed" && isOpen) await details.locator("summary").click();
      if (files === "open" && !isOpen) await details.locator("summary").click();
    }
    await page.locator(focus).first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
    await page.waitForTimeout(300);
    const relative = shotDirName + "/" + run + "/" + file, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
    assert.equal(bytes.readUInt32BE(16), vp.width, "capture width"); assert.equal(bytes.readUInt32BE(20), vp.height, "capture height");
    evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  };
  const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };

  for (const vp of selectedViewports()) {
    const errors = [], found = {}, run = vp.name;
    const check = (id, pass, detail) => {
      evidence.checks.push({ run, id, pass: !!pass, detail: detail === undefined ? null : detail });
      if (!pass) console.log(`  CHECK FAILED [${vp.name}] ${id}: ${JSON.stringify(detail)}`);
    };
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const provider = await installProvider(page, { fail: () => ({ status: 502, json: { error: "assistant failed: hostile stand-in provider (synthetic); nothing here is a real service", retryable: false } }) });
    const installProbes = () => page.evaluate((selector) => {
      // every distinct text the assistant's status line showed, in order (a change is recorded when the text differs from the last one)
      window.__msgs = [];
      const read = () => (document.querySelector("p.live-assistant-message")?.innerText ?? "").replace(/\s+/g, " ").trim();
      window.__msgs.push(read());
      new MutationObserver(() => { const t = read(); if (t !== window.__msgs.at(-1)) window.__msgs.push(t); }).observe(document.body, { subtree: true, childList: true, characterData: true });
      // what the browser handed over at the change event and what was left of the live list once the app's own handler had returned
      window.__probe = [];
      document.addEventListener("change", (e) => {
        const input = e.target;
        if (!input?.matches?.(selector)) return;
        window.__probe.push({ lengthAtChange: input.files.length, names: [...input.files].map((f) => f.name), live: input.files });
      }, true);
      window.addEventListener("change", (e) => {
        const input = e.target;
        if (!input?.matches?.(selector)) return;
        const rec = window.__probe.at(-1); if (!rec) return;
        rec.lengthAfterAppHandler = rec.live.length; rec.valueAfterAppHandler = input.value; delete rec.live;
      });
    }, INPUT);
    await installProbes();
    await openAssistant(page);
    await page.waitForTimeout(500);

    // ---- helpers bound to this page
    const readState = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return { jobId: s.job.id, revision: s.job.revision, documents: s.job.documents.length, photos: s.job.photos.length, jobRaw: localStorage.getItem("xray:fencing-job:v2") }; });
    const stored = () => page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts"); const m = await import("/src/studio/assistant/attachmentFiles.ts");
      return (await m.listAssistantFiles(useStudio.getState().job.id)).map((f) => ({ id: f.id, name: f.name, size: f.size, sha256: f.sha256 })).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    });
    const messages = async () => cleanDeep(await page.evaluate(() => window.__msgs.slice()));
    const message = async () => clean((await page.locator("p.live-assistant-message").first().innerText().catch(() => ""))).replace(/\s+/g, " ").trim();
    const probes = () => page.evaluate(() => window.__probe.map((p) => ({ lengthAtChange: p.lengthAtChange, names: p.names, lengthAfterAppHandler: p.lengthAfterAppHandler ?? null, valueAfterAppHandler: p.valueAfterAppHandler ?? null })));
    const composerRaw = () => page.evaluate((selector) => ({
      chips: [...document.querySelectorAll(".assistant-file-pending button")].map((b) => b.getAttribute("aria-label")),
      hint: (document.querySelector(".assistant-composer-hint")?.innerText ?? "").trim(),
      projectFiles: (document.querySelector("details.assistant-files summary")?.innerText ?? "").replace(/\s+/g, " ").trim(),
      projectFilesList: [...document.querySelectorAll(".assistant-files-list > div")].map((d) => d.innerText.replace(/\s+/g, " ").trim()),
      referenceCards: [...document.querySelectorAll(".assistant-reference-grid article strong")].map((n) => n.innerText.trim()),
      input: (() => { const i = document.querySelector(selector); return i ? { value: i.value, files: i.files.length, disabled: i.disabled } : null; })(),
    }), INPUT);
    const composer = async () => cleanDeep(await composerRaw());
    const waitUntil = async (fn, timeout) => { const end = Date.now() + timeout; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return null; await sleep(60); } };
    const openProjectFiles = async () => {
      // the panel renders nothing for Project files while the project has none (which is what a build that stored nothing shows)
      const details = page.locator("details.assistant-files").first();
      await details.waitFor({ timeout: 3000 }).catch(() => {});
      if (!(await page.locator("details.assistant-files").count())) return;
      if (!(await details.evaluate((d) => d.open).catch(() => false))) await details.locator("summary").click();
      await page.waitForTimeout(300);
    };
    // the real file chooser, reached the way a person reaches it: the + button, then "Upload files - up to 500 MB each"
    async function chooseThroughMenu(paths) {
      await page.getByRole("button", { name: "Add to assistant", exact: true }).click();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Upload files/ }).click()]);
      await chooser.setFiles(paths);
    }
    // run one scenario: act, then wait until `done` (or the cap), then read everything
    async function scenario(label, act, done, cap) {
      const beforeStored = await stored(), beforeState = await readState(), mark = (await messages()).length, probeMark = (await probes()).length, started = Date.now(), messageBefore = await message();
      await act();
      await waitUntil(async () => done(await stored(), (await messages()).slice(mark), await message()), cap);
      await page.waitForTimeout(500);
      const afterStored = await stored(), afterState = await readState(), msgs = (await messages()).slice(mark), finalMessage = await message();
      const ui = await composer(), probe = (await probes()).slice(probeMark);
      const beforeIds = new Set(beforeStored.map((f) => f.id)), added = afterStored.filter((f) => !beforeIds.has(f.id));
      const out = { label, ms: Date.now() - started, storedBefore: beforeStored.length, storedAfter: afterStored.length, added: added.map((f) => ({ name: f.name, size: f.size, sha256: f.sha256 })),
        messageBefore, messageHistory: msgs, finalMessage, ui, probe, stateUnchanged: JSON.stringify(beforeState) === JSON.stringify(afterState) };
      found[label] = out; step(`${vp.name} ${label}: stored ${out.storedBefore} -> ${out.storedAfter}; "${finalMessage.slice(0, 90)}"`);
      return out;
    }
    const sawTerminalMessage = (_s, m) => m.some((t) => t && !/^Saving /.test(t));
    // a refusal counts only when the status line was something else before the file was chosen (an identical earlier line could be a stale one)
    const refusedInWords = (out, sentence) => out.messageBefore !== sentence && out.finalMessage === sentence;
    const probeOk = (out, names) => out.probe.length === 1 && JSON.stringify(out.probe[0].names) === JSON.stringify(names) && out.probe[0].lengthAtChange === names.length;
    const base = await stored();
    check("start-nothing-stored", base.length === 0, base);

    // ============================================================ a. a small valid .txt through the real chooser
    const a = await scenario("a-small-file", () => chooseThroughMenu(FILES.small.path), (s) => s.length >= 1, 6000);
    const aFile = a.added[0];
    check("a-small-file-stored", a.storedAfter === 1 && a.added.length === 1 && aFile?.name === FILES.small.name && aFile?.size === FILES.small.bytes, { storedBefore: a.storedBefore, storedAfter: a.storedAfter, added: a.added });
    check("a-small-file-count-up-by-one", a.storedAfter - a.storedBefore === 1, { storedBefore: a.storedBefore, storedAfter: a.storedAfter, finalMessage: a.finalMessage });
    check("a-small-file-bytes-match", aFile?.sha256 === FILES.small.sha256, { stored: aFile?.sha256 ?? null, expected: FILES.small.sha256 });
    check("a-small-file-saved-message", SAVED.test(a.finalMessage), { finalMessage: a.finalMessage });
    check("a-small-file-named-while-saving", a.messageHistory.some((t) => t.startsWith("Saving " + FILES.small.name)), { history: a.messageHistory });
    check("a-small-file-attached-chip", a.ui.chips.some((c) => c === "Remove attached file " + FILES.small.name) && /^1\/20 files$/.test(a.ui.hint), { chips: a.ui.chips, hint: a.ui.hint });
    await openProjectFiles();
    const aUi = await composer();
    check("a-small-file-in-project-files", /Project files . 1$/.test(aUi.projectFiles) && aUi.projectFilesList.some((t) => t.includes(FILES.small.name)), { summary: aUi.projectFiles, list: aUi.projectFilesList });
    check("browser-handed-the-file-to-the-app", probeOk(a, [FILES.small.name]), a.probe);
    check("input-reset-after-choice", a.probe[0]?.valueAfterAppHandler === "" && a.ui.input?.value === "" && a.ui.input?.files === 0, { probe: a.probe[0], input: a.ui.input });
    await shot(page, run, "01-a-small-file-chosen-and-stored.png", "a small valid .txt chosen with the real file chooser: the status line, the attached chip and Project files");

    // ============================================================ b. two files at once
    const b = await scenario("b-two-files", () => chooseThroughMenu([FILES.twoA.path, FILES.twoB.path]), (s) => s.length >= 3, 6000);
    const bNames = b.added.map((f) => f.name).sort();
    check("b-two-files-both-stored", b.storedAfter - b.storedBefore === 2 && JSON.stringify(bNames) === JSON.stringify([FILES.twoA.name, FILES.twoB.name].sort()) &&
      b.added.every((f) => f.sha256 === (f.name === FILES.twoA.name ? FILES.twoA : FILES.twoB).sha256), { storedBefore: b.storedBefore, storedAfter: b.storedAfter, added: b.added });
    check("b-two-files-both-attached", [FILES.twoA.name, FILES.twoB.name].every((n) => b.ui.chips.includes("Remove attached file " + n)) && /^3\/20 files$/.test(b.ui.hint), { chips: b.ui.chips, hint: b.ui.hint });
    check("b-two-files-saved-message", SAVED.test(b.finalMessage), { finalMessage: b.finalMessage });
    await openProjectFiles();
    const bUi = await composer();
    check("b-two-files-in-project-files", /Project files . 3$/.test(bUi.projectFiles) && [FILES.twoA.name, FILES.twoB.name].every((n) => bUi.projectFilesList.some((t) => t.includes(n))), { summary: bUi.projectFiles, list: bUi.projectFilesList });
    check("browser-handed-both-files-to-the-app", probeOk(b, [FILES.twoA.name, FILES.twoB.name]), b.probe);
    await shot(page, run, "02-b-two-files-chosen-and-stored.png", "two files chosen at once with the real file chooser: both attached and both in Project files");

    // ============================================================ c. a 500 MiB + 1 byte File built inside the page, put into the input
    const oversizedInPage = () => page.evaluate(({ MiB, selector }) => {
      const input = document.querySelector(selector);
      const unit = new Blob([new Uint8Array(MiB).fill(0x20)]), whole = 500, parts = Array.from({ length: whole }, () => unit); parts.push(new Blob([new Uint8Array(1).fill(0x20)]));
      const file = new File(parts, "Chooser-oversized-in-page.txt", { type: "text/plain" });
      const dt = new DataTransfer(); dt.items.add(file);
      input.files = dt.files;
      const lengthBefore = input.files.length;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return { size: file.size, inputFilesBeforeChange: lengthBefore, inputFilesAfterChange: input.files.length };
    }, { MiB, selector: INPUT });
    let cMade = null;
    const c = await scenario("c-oversized-in-page", async () => { cMade = await oversizedInPage(); }, (_s, m) => m.some((t) => t === ATTACH_SENTENCE || SAVED.test(t)), 4000);
    c.made = cMade;
    check("c-oversized-in-page-built", cMade?.size === 500 * MiB + 1 && cMade?.inputFilesBeforeChange === 1, cMade);
    check("c-oversized-in-page-refused-in-words", refusedInWords(c, ATTACH_SENTENCE), { before: c.messageBefore, says: c.finalMessage, history: c.messageHistory });
    check("c-oversized-in-page-nothing-stored", c.storedAfter === c.storedBefore && c.stateUnchanged, { storedBefore: c.storedBefore, storedAfter: c.storedAfter, projectUnchanged: c.stateUnchanged });
    check("c-oversized-in-page-never-says-saved", !c.messageHistory.some((t) => /^Files saved\.|^Saving /.test(t)) && !SAVED.test(c.finalMessage), { history: c.messageHistory, says: c.finalMessage });
    await shot(page, run, "03-c-oversized-in-page-refused.png", "a 500 MiB + 1 byte file put into the assistant's file input: what the person is told");

    // ============================================================ after a refusal the chooser still works (this also changes the status line, so the next refusal is not read from a stale one)
    const after = await scenario("after-refusal", () => chooseThroughMenu(FILES.afterRefusal.path), (s) => s.length >= 4, 6000);
    check("after-refusal-valid-file-stored", after.storedAfter - after.storedBefore === 1 && after.added[0]?.name === FILES.afterRefusal.name && after.added[0]?.sha256 === FILES.afterRefusal.sha256, { storedBefore: after.storedBefore, storedAfter: after.storedAfter, added: after.added });

    // ---- c2. the same size, a real file on disk (NTFS sparse, nothing allocated), through the real chooser
    if (sparse) {
      const c2 = await scenario("c2-oversized-sparse-chooser", () => chooseThroughMenu(sparse.path), (_s, m) => m.some((t) => t === ATTACH_SENTENCE || SAVED.test(t)), 4000);
      check("c2-oversized-sparse-chooser-refused-in-words", refusedInWords(c2, ATTACH_SENTENCE), { before: c2.messageBefore, says: c2.finalMessage, history: c2.messageHistory });
      check("c2-oversized-sparse-chooser-nothing-stored", c2.storedAfter === c2.storedBefore && c2.stateUnchanged, { storedBefore: c2.storedBefore, storedAfter: c2.storedAfter });
      check("c2-oversized-sparse-chooser-never-says-saved", !c2.messageHistory.some((t) => /^Files saved\.|^Saving /.test(t)) && !SAVED.test(c2.finalMessage), { history: c2.messageHistory, says: c2.finalMessage });
      check("browser-handed-the-sparse-file-to-the-app", probeOk(c2, [sparse.name]), c2.probe);
      await shot(page, run, "04-c2-oversized-sparse-chooser-refused.png", "a 500 MiB + 1 byte file (sparse, on disk) chosen with the real file chooser: what the person is told");
    } else evidence.observations.push(run + ": no sparse file could be made on this machine; c2 not run");

    // ============================================================ d. a type the assistant does not accept
    const d = await scenario("d-disallowed-type", () => chooseThroughMenu(FILES.bad.path), sawTerminalMessage, 4000);
    check("d-disallowed-type-refused-in-words", refusedInWords(d, TYPE_SENTENCE), { before: d.messageBefore, says: d.finalMessage, history: d.messageHistory });
    check("d-disallowed-type-nothing-stored", d.storedAfter === d.storedBefore && d.stateUnchanged, { storedBefore: d.storedBefore, storedAfter: d.storedAfter });
    check("d-disallowed-type-never-says-saved", !d.messageHistory.some((t) => /^Files saved\.|^Saving /.test(t)) && !SAVED.test(d.finalMessage), { history: d.messageHistory, says: d.finalMessage });
    await shot(page, run, "05-d-disallowed-type-refused.png", "an .exe chosen with the real file chooser: what the person is told");

    // ============================================================ self-walk
    // the same file chosen a second time (an operating-system chooser reports nothing when the same file is chosen again unless the input was reset)
    const dup = await scenario("dup-same-file-twice", () => chooseThroughMenu(FILES.small.path), (s) => s.length >= 5, 6000);
    const sameName = (await stored()).filter((f) => f.name === FILES.small.name);
    check("dup-same-file-twice-stored-twice", dup.storedAfter - dup.storedBefore === 1 && sameName.length === 2 && new Set(sameName.map((f) => f.id)).size === 2 && sameName.every((f) => f.sha256 === FILES.small.sha256), { sameName, storedBefore: dup.storedBefore, storedAfter: dup.storedAfter });
    // an empty selection: the chooser answers with no file
    const empty = await scenario("self-empty-selection", () => chooseThroughMenu([]), () => false, 1200);
    check("self-empty-selection-changes-nothing", empty.storedAfter === empty.storedBefore && empty.stateUnchanged && empty.messageHistory.length === 0 && empty.ui.input?.disabled === false, { storedBefore: empty.storedBefore, storedAfter: empty.storedAfter, history: empty.messageHistory, input: empty.ui.input, probe: empty.probe });
    // a cancelled chooser: it opens and the person closes it without choosing (no file, no change event)
    const cancel = await scenario("self-cancel-chooser", async () => {
      await page.getByRole("button", { name: "Add to assistant", exact: true }).click();
      await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Upload files/ }).click()]); // opened, left unanswered
    }, () => false, 1200);
    check("self-cancel-chooser-changes-nothing", cancel.storedAfter === cancel.storedBefore && cancel.stateUnchanged && cancel.messageHistory.length === 0 && cancel.probe.length === 0 && cancel.ui.input?.disabled === false, { storedBefore: cancel.storedBefore, storedAfter: cancel.storedAfter, history: cancel.messageHistory, probe: cancel.probe, input: cancel.ui.input });
    const afterCancel = await scenario("self-after-cancel", () => chooseThroughMenu(FILES.afterCancel.path), (s) => s.length >= cancel.storedAfter + 1, 6000);
    check("self-cancel-then-valid-file-stored", afterCancel.storedAfter - afterCancel.storedBefore === 1 && afterCancel.added[0]?.name === FILES.afterCancel.name && afterCancel.added[0]?.sha256 === FILES.afterCancel.sha256, { storedBefore: afterCancel.storedBefore, storedAfter: afterCancel.storedAfter, added: afterCancel.added });
    // 21 files at once: one more than a selection may hold
    const many = await scenario("self-21-files", () => chooseThroughMenu(MANY.map((f) => f.path)), sawTerminalMessage, 4000);
    check("self-21-files-refused-in-words", refusedInWords(many, COUNT_SENTENCE), { before: many.messageBefore, says: many.finalMessage, history: many.messageHistory });
    check("self-21-files-nothing-stored", many.storedAfter === many.storedBefore && many.stateUnchanged, { storedBefore: many.storedBefore, storedAfter: many.storedAfter });
    check("browser-handed-21-files-to-the-app", many.probe.length === 1 && many.probe[0].lengthAtChange === 21, many.probe.map((p) => ({ lengthAtChange: p.lengthAtChange })));
    await shot(page, run, "06-self-21-files-refused.png", "21 files chosen at once with the real file chooser: what the person is told");
    // a good file and a bad one in one selection: recorded, not judged (the app stores files one at a time)
    const mixed = await scenario("self-mixed-selection", () => chooseThroughMenu([FILES.mixedOk.path, FILES.bad.path]), sawTerminalMessage, 4000);
    evidence.observations.push(run + " mixed selection [good .txt, bad .exe]: stored " + mixed.added.map((f) => f.name).join(", ") + "; says \"" + mixed.finalMessage + "\"");
    check("self-mixed-selection-recorded", mixed.finalMessage.length > 0, { added: mixed.added, says: mixed.finalMessage });

    // ============================================================ f. a reference image through "References & inspiration" (the second entry to the same input, library only)
    const fBefore = await stored();
    await page.getByRole("button", { name: "Add to assistant", exact: true }).click();
    await page.getByRole("menuitem", { name: /References/ }).click();
    await page.getByRole("button", { name: "Add reference images" }).waitFor({ timeout: 10000 });
    const f = await scenario("f-reference-image", async () => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add reference images" }).click()]);
      await chooser.setFiles(FILES.png.path);
    }, (s, m) => s.length >= fBefore.length + 1 && m.includes(REFERENCE_SAVED), 6000);
    check("f-reference-image-stored", f.storedAfter - f.storedBefore === 1 && f.added[0]?.name === FILES.png.name && f.added[0]?.sha256 === FILES.png.sha256, { storedBefore: f.storedBefore, storedAfter: f.storedAfter, added: f.added });
    check("f-reference-image-card-shown", f.ui.referenceCards.includes(FILES.png.name), { cards: f.ui.referenceCards, finalMessage: f.finalMessage });
    check("f-reference-saved-message", f.finalMessage === REFERENCE_SAVED, { says: f.finalMessage });
    await shot(page, run, "07-f-reference-image-chosen-and-stored.png", "a reference image chosen through References & inspiration: the card and the status line", { focus: ".assistant-reference-grid article" });
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);

    // ============================================================ no provider call, no error, then e. the reload
    check("hostile-provider-never-called", provider.turns.length === 0, { providerRequests: provider.turns.length });
    const pre = await stored(), preUi = await composer();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2200);
    await installProbes();
    await openAssistant(page);
    await page.waitForTimeout(800);
    await openProjectFiles();
    const post = await stored(), postUi = await composer();
    found.reload = { storedBefore: pre, storedAfter: post, projectFilesList: postUi.projectFilesList, projectFiles: postUi.projectFiles };
    const mustKeep = [FILES.small.name, FILES.twoA.name, FILES.twoB.name, FILES.afterRefusal.name, FILES.afterCancel.name, FILES.png.name];
    check("e-reload-keeps-what-was-stored", mustKeep.every((n) => post.some((f) => f.name === n)) && post.filter((f) => f.name === FILES.small.name).length === 2, { stored: post.map((f) => f.name) });
    check("e-reload-stored-list-identical", JSON.stringify(pre) === JSON.stringify(post), { before: pre.length, after: post.length });
    check("e-reload-project-files-lists-them", post.length > 0 && new RegExp("Project files . " + post.length + "$").test(postUi.projectFiles) && post.every((f) => postUi.projectFilesList.some((t) => t.includes(f.name))), { summary: postUi.projectFiles, list: postUi.projectFilesList.length });
    check("e-reload-nothing-refused-was-stored", post.every((f) => !/oversized|sparse|Chooser-many|\.exe$/i.test(f.name)), { names: post.map((f) => f.name) });
    await shot(page, run, "08-e-after-reload-project-files.png", "after a reload: Project files lists what the chooser stored", { files: "open", focus: "details.assistant-files" });
    check("no-browser-errors", errors.filter((e) => !/Failed to load resource|\/api\/(session|auth)/i.test(e)).length === 0, errors.map(clean).slice(0, 5));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
  // the fix is the only source difference from the tip (green only: a baseline has none yet, a red run has the one line put back)
  if (mode === "green") {
    const changed = evidence.fix.srcFilesChangedSinceTip.slice().sort(), allowed = FIX_FILES.slice().sort();
    evidence.checks.push({ run: "all", id: "src-differs-from-tip-only-by-the-fix", pass: JSON.stringify(changed) === JSON.stringify(allowed), detail: { changed, allowed } });
  }
  // proof text stays ASCII: nothing read from the page may reach the evidence in any other form
  evidence.checks.push({ run: "all", id: "evidence-text-is-ascii", pass: !/[^\x00-\x7F]/.test(JSON.stringify([evidence.runs, evidence.checks, evidence.observations, evidence.files, evidence.fix])), detail: null });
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
if (red || baseline) {
  // the sparse-file checks only exist when a sparse file could be made
  const expected = expectFail.filter((id) => sparse || !id.startsWith("c2-"));
  const exact = JSON.stringify(failed) === JSON.stringify(expected.slice().sort()) && Object.values(perRun).every((f) => JSON.stringify(f) === JSON.stringify(expected.slice().sort()));
  evidence.verdict = { mode, expected: expected.slice().sort(), failed, exact, restore: restoreReport };
  const restored = red ? !!restoreReport?.identical && !!restoreReport?.srcClean : true;
  evidence.verdict.restored = restored;
  finish(evidence, resultPath, failure ?? Error(`${mode} run: failing checks = ${failed.join(", ") || "none"}`));
  console.log(`chooser fix ${mode} ${exact && restored ? "AS EXPECTED" : "UNEXPECTED"}: ${failed.length} distinct checks failed; expected ${expected.length}; exact: ${exact}; source restored byte for byte: ${restored}`);
  process.exit(exact && restored && !failure ? 0 : 1);
} else {
  const ok = !failure && failed.length === 0 && evidence.runs.length === selectedViewports().length;
  finish(evidence, resultPath, failure ?? (failed.length ? Error("checks failed: " + failed.join(", ")) : null));
  if (ok) console.log(`chooser fix PASS: ${evidence.runs.length} viewports, ${evidence.checks.length} checks, ${evidence.screenshots.length} captures`);
  else console.error("chooser fix FAIL: " + (failure?.message ?? failed.join(", ")));
  process.exit(ok ? 0 : 1);
}
