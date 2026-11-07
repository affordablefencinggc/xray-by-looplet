// Q-12 "Regression and adversarial tests" - "Malformed files, cancellations and stale edits preserve data." (wk-b12, 2026-11-07)
// What the earlier packages did NOT measure in a real browser (they are cited in the README, not repeated here): hostile but parseable DRAWINGS, whole-storage hashes around a cancelled
// RUNNING operation, and a STALE project list in the library. Headless Chromium, a fresh browser context per case (empty storage), desktop 1280x800 and tablet 834x1112, real clicks and the
// real file chooser. Storage is measured with the Z-09 / I-13 technique (storage-lib.mjs, a verbatim copy of 2026-11-06-i13-i14/browser/lib.mjs): SHA-256 of every IndexedDB and localStorage record.
//   node q12-journey.mjs <base url> [--viewport=desktop|tablet] [--group=hostile,cancel,stale] [--expect-red=<break>]
// A. hostile drawings: a good drawing is stored first (work to preserve); a hostile file is then opened; the file is refused in words with nothing stored, or accepted without harming the
//    stored work; either way no script in it runs, it makes no outside request, the first drawing is still stored, and after a reload the project opens.
// B. cancel while running: AI layout Cancel and the Live assistant Stop (with a slow stub provider, as the U-08 harness does) with the hash of every record before, after the cancel and after the
//    late reply; only the assistant's own stores may change on a Stop, and the design is byte for byte the same.
// C. stale edits: a second window's change is written by the harness through the app's own registry serializer (said exactly: the other window has no controls to click, see B-12) while
//    this window still shows the old project list; each button pressed on the stale list must refuse in words and leave the registry as the other window wrote it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, selectedViewports, sha, shotWriter, viewportFilter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { installProvider, openAssistant, send, openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const groupArg = (args.find((a) => a.startsWith("--group=")) ?? "").slice(8).split(",").filter(Boolean);
const red = redArg !== "";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `q12-journey${red ? "-red-" + redArg : ""}${groupArg.length ? "-" + groupArg.join("+") : ""}${vpSuffix}.json`);
const wants = (g) => !groupArg.length || groupArg.includes(g);

// ---- PREDICTIONS for the expected-red runs: written before any red run (committed first, see README)
const BREAKS = {
  // Every guard against a stale Move to bin, removed together: the registry compare in guardedEntry, the already-binned check, and the compare inside writeRegistry.
  // (A first draft removed only the already-binned line; the code shows it is never reached on a stale list, because the first guard refuses on ANY change since the list was read.)
  "stale-bin-guards-removed": { file: "src/studio/projectRecycleBin.ts", edits: [
      { from: '  if (storage.getItem(PROJECT_REGISTRY_KEY) !== expectedRegistryRaw) throw Error("The project library changed. Refresh it before trying again.");\n', to: "" },
      { from: '  if (entry.deletedAt) throw Error("This project is already in the recycle bin.");\n', to: "" },
      { from: '  if (storage.getItem(PROJECT_REGISTRY_KEY) !== expectedRaw) throw Error("Saved projects changed during review. Refresh the library.");\n', to: "" } ],
    // PREDICTION (written after the green run and BEFORE any red run; the first draft of this list named only the three stale-bin-twice checks and forgot that the unrelated-change scenario also presses
    // Move to bin): stale-bin-twice, with every guard gone, moves the project to the bin again and writes a new date over the other window's: refused-in-words (the sentence is now the success notice),
    // wrote-nothing (the registry changed) and keeps-the-first-bin-date. stale-unrelated-change does the same (refused-in-words, wrote-nothing fail) and its recovery step then presses Move to bin on a row
    // that is already gone from the Active list, which times out and is recorded by `attempt` as stale-unrelated-change-step-error (so its recovers-after-refresh check is never recorded).
    // stale-open-deleted and stale-archive-confirm do not go through projectRecycleBin.ts and stay green.
    why: "Move to bin on a stale list goes through: the project is binned again with a new date over the other window's, and an unrelated change by the other window no longer makes the list refuse", red: ["stale-bin-twice-refused-in-words", "stale-bin-twice-wrote-nothing", "stale-bin-keeps-the-first-bin-date", "stale-unrelated-change-refused-in-words", "stale-unrelated-change-wrote-nothing", "stale-unrelated-change-step-error"], groups: ["stale"] },
  "ai-layout-cancel-inert": { file: "src/studio/architect/ArchitectAi.tsx", edits: [
      { from: "              abort.current?.abort();\n          }}>Cancel</button>}", to: "              void 0;\n          }}>Cancel</button>}" } ],
    // FIRST ATTEMPT MISSED (kept as ...-FIRST-ATTEMPT-the-break-was-a-syntax-error.json): the first edit replaced the statement with a comment, which left `if (...)` with no body, so the file did
    // not compile, the app never hydrated and both sizes ended in cancel-step-error. The edit above keeps a statement (`void 0;`), so the file compiles and only the abort is gone.
    // PREDICTION (before any red run): the request is not aborted, so 700 ms after Cancel the alert is empty (ai-layout-cancel-says-so fails) and 4 s later the proposal preview is drawn
    // (ai-layout-cancel-late-reply-is-discarded fails). The proposal is component state only, so ai-layout-cancel-wrote-nothing and the byte-for-byte design check are predicted to stay green.
    why: "the Cancel button of the AI layout no longer aborts the request", red: ["ai-layout-cancel-says-so", "ai-layout-cancel-late-reply-is-discarded"], groups: ["cancel"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  let text = original.bytes.toString("utf8");
  for (const e of brk.edits) {
    if (text.split(e.from).length !== 2) { console.error("each line to break must occur exactly once in " + brk.file); process.exit(2); }
    text = text.replace(e.from, () => e.to);
  }
  writeFileSync(original.path, text);
}

const GOOD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic Q-12 good drawing</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const HOSTILE = [
  { id: "svg-script", name: "script.svg", mime: "image/svg+xml", why: "an SVG that carries a script element, an onload handler, an embedded page with an onerror image and an external image",
    bytes: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120" onload="window.__xrayPwned=\'onload\'"><script>window.__xrayPwned=\'script\'</script><foreignObject width="40" height="40"><div xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="window.__xrayPwned=\'img\'"/></div></foreignObject><image href="http://q12-never.invalid/leak.png" width="10" height="10"/><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38"/></svg>' },
  { id: "svg-entity", name: "entity.svg", mime: "image/svg+xml", why: "an SVG with a document type declaration and an internal entity",
    bytes: '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY boom "boom">]><svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>&boom;</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38"/></svg>' },
  { id: "svg-nonfinite", name: "huge.svg", mime: "image/svg+xml", why: "an SVG whose size is 1e308 and whose view box is not finite",
    bytes: '<svg xmlns="http://www.w3.org/2000/svg" width="1e308" height="1e308" viewBox="0 0 1e308 1e308"><rect width="10" height="10"/></svg>' },
  { id: "dxf-absurd-numbers", name: "absurd.dxf", mime: "application/dxf", why: "a DXF whose line coordinates are 1e308, -1e308 and not a number",
    bytes: "0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n1e308\n20\n0\n30\n0\n11\n-1e308\n21\n1e308\n31\n0\n0\nLINE\n8\n0\n10\nNaN\n20\nInfinity\n11\n5\n21\n5\n0\nENDSEC\n0\nEOF\n" },
  { id: "dxf-truncated", name: "truncated.dxf", mime: "application/dxf", why: "a DXF cut off in the middle of an entity",
    bytes: "0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0.0\n20\n0.0\n11\n12" },
  { id: "pdf-no-pages", name: "no-pages.pdf", mime: "application/pdf", why: "a PDF with a catalogue and a trailer and no pages",
    bytes: "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n" },
  { id: "control-dxf-end-marker-only", name: "end-marker.dxf", mime: "application/dxf", why: "a control: six bytes that end a DXF but carry no section (my first fixture for owner question 2; documents.ts detectKind does not recognise it)", bytes: "0\nEOF\n" },
  // owner question 2 of 2026-10-28 ("should a signature-only DWG, DXF or SVG be refused as too small to be a drawing?"): the three smallest inputs detectKind in documents.ts accepts
  { id: "signature-only-dwg", name: "six-bytes.dwg", mime: "application/acad", why: "six bytes that are only a DWG version signature", bytes: "AC1018" },
  { id: "signature-only-dxf", name: "ten-bytes.dxf", mime: "application/dxf", why: "ten bytes that are only the start of a DXF section", bytes: "0\nSECTION\n" },
  { id: "signature-only-svg", name: "six-bytes.svg", mime: "image/svg+xml", why: "six bytes that are only an SVG start tag", bytes: "<svg/>" },
];
const RAW = /Invalid input|expected (number|string)|received|ZodError|\[object |Unexpected (token|end)|is not valid JSON|QuotaExceeded|setItem|Cannot read properties|TypeError|undefined|NaN|\bat .*:\d+:\d+|pattern \/|regex/i;
const LAYOUT = { name: "Synthetic studio layout", assumptions: ["Egress widths are not checked."],
  walls: [{ a: [0, 0], b: [9000, 0] }, { a: [9000, 0], b: [9000, 6000] }, { a: [9000, 6000], b: [0, 6000] }, { a: [0, 6000], b: [0, 0] }], openings: [], rooms: [{ name: "Studio", point: [4500, 3000] }] };
const DELAY = 4000;

const evidence = makeEvidence({ schema: "xray.q12.journey/v1", baseUrl, mode: red ? "red:" + redArg : "green", repoRoot,
  sourcePaths: ["src/studio/engine.ts", "src/studio/documents.ts", "src/studio/DocumentPreview.tsx", "src/studio/architect/ArchitectAi.tsx", "src/studio/projectRecycleBin.ts", "src/studio/ProjectLibrary.tsx", "src/studio/projectRegistry.ts"] });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.predictedRed = brk?.red ?? [];
evidence.hostileFiles = Object.fromEntries(HOSTILE.map((h) => [h.id, { name: h.name, bytes: Buffer.byteLength(h.bytes), sha256: sha(Buffer.from(h.bytes)), why: h.why }]));
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...a) => { if (!red) await shotReal(...a); };
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const tab = async (page, name) => { await MAIN(page, name).click(); await page.waitForTimeout(900); };
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
const UI_MEMORY = /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$)/;
function storageDiff(a, b) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part], skip = (k) => part === "ls" && UI_MEMORY.test(k);
    for (const k of Object.keys(y)) { if (skip(k)) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (skip(k)) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
}
const names = (d) => [...d.added, ...d.removed, ...d.changed].map((k) => k.replace(/job-[0-9a-f-]+/g, "<project>").replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{23}/g, "<id>"));
const snap = async (page) => { await page.waitForTimeout(1000); return snapshotStorage(page); };
const jobRecord = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")); } catch { return null; } });
async function addDrawing(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
  await chooser.setFiles(file);
}

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], gaps: [], observed: [] };
    evidence.runs.push(run);
    const size = vp.name.split("-")[0];
    const check = (id, pass, detail = {}) => { run.checks.push({ id, pass: Boolean(pass), ...detail }); console.log(`[${size}] ${pass ? "ok   " : "FAIL "}${id}${pass ? "" : " " + JSON.stringify(detail).slice(0, 320)}`); };
    const gap = (id, expected, observed) => { run.gaps.push({ id, status: "GAP", expected, observed }); console.log(`[${size}] GAP  ${id}`); };
    const observe = (id, value) => { run.observed.push({ id, value }); console.log(`[${size}] obs  ${id} = ${JSON.stringify(value).slice(0, 240)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { check(id + "-step-error", false, { error: squash(String(e.message ?? e)).slice(0, 320) }); } };
    const fresh = async (extra) => { const errors = []; const made = await bootPage(browser, vp, baseUrl, errors); made.page.setDefaultTimeout(20000); if (extra) await extra(made.page); return { ...made, errors }; };

    // ============================================================ A. hostile drawings
    if (wants("hostile")) for (const h of HOSTILE) await attempt("hostile-" + h.id, async () => {
      const { context, page, errors } = await fresh();
      const requests = []; page.on("request", (r) => requests.push(r.url()));
      await tab(page, "Drawings");
      await openSyntheticDrawing(page, "good-first.svg", GOOD_SVG); await page.waitForTimeout(1200);
      const jobBefore = await jobRecord(page), good = jobBefore.documents.find((d) => d.name === "good-first.svg");
      const before = await snap(page);
      await tab(page, "Drawings");
      await addDrawing(page, { name: h.name, mimeType: h.mime, buffer: Buffer.from(h.bytes) });
      let outcome = null;
      for (let i = 0; i < 160 && !outcome; i++) {
        await page.waitForTimeout(125);
        const s = await page.evaluate(async (name) => { const st = (await import("/src/studio/store.ts")).useStudio.getState(); return { error: st.documentError, has: st.job.documents.some((d) => d.name === name), saved: st.lastSavedJobRevision === st.job.revision }; }, h.name);
        if (s.error) outcome = { kind: "refused", words: squash(String(s.error)) }; else if (s.has && s.saved) outcome = { kind: "accepted" };
      }
      outcome ??= { kind: "undecided" };
      await page.waitForTimeout(1200);
      const after = await snap(page), d = storageDiff(before, after);
      const job = await jobRecord(page);
      const alive = await (async () => { const t0 = Date.now(); await tab(page, "Takeoff"); return Date.now() - t0 < 5000; })();
      check(h.id + "-has-an-outcome", outcome.kind !== "undecided", { outcome: outcome.kind });
      check(h.id + "-no-script-ran", (await page.evaluate(() => window.__xrayPwned)) === undefined, { value: await page.evaluate(() => window.__xrayPwned) });
      check(h.id + "-no-outside-request", !requests.some((u) => /q12-never\.invalid/.test(u)), { requests: requests.filter((u) => /invalid/.test(u)) });
      check(h.id + "-first-drawing-still-stored", Boolean(job?.documents.find((d) => d.name === "good-first.svg" && d.sha256 === good.sha256)), { stored: job?.documents.map((x) => x.name) });
      if (outcome.kind === "refused") {
        check(h.id + "-refusal-is-in-words", outcome.words.length > 0 && !RAW.test(outcome.words), { said: outcome.words.slice(0, 200) });
        check(h.id + "-refusal-wrote-nothing", d.same, { diff: names(d) });
      } else {
        observe(h.id + "-accepted", { stored: names(d).slice(0, 8), note: "the file was accepted as a drawing" });
      }
      check(h.id + "-the-page-still-answers", alive, {});
      check(h.id + "-no-uncaught-error", !errors.some((e) => /^pageerror/.test(e)), { errors: errors.slice(0, 3) });
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1800);
      const reloaded = await jobRecord(page);
      await tab(page, "Takeoff");
      check(h.id + "-project-opens-after-a-reload-with-the-first-drawing", Boolean(reloaded?.documents.some((x) => x.name === "good-first.svg")), { stored: reloaded?.documents.map((x) => x.name) });
      // the stored file is shown again after the reload: visit every main screen with it stored, then look for a script that ran or a request that left the page
      for (const t of ["Drawings", "Design", "Visualise", "Estimate", "Checks"]) await tab(page, t).catch(() => {});
      check(h.id + "-no-script-ran-after-visiting-every-screen", (await page.evaluate(() => window.__xrayPwned)) === undefined && !requests.some((u) => /q12-never\.invalid/.test(u)), { value: await page.evaluate(() => window.__xrayPwned), leaked: requests.filter((u) => /invalid/.test(u)) });
      await tab(page, "Takeoff");
      if (h.id === "svg-script" || h.id === "signature-only-dxf") await shot(page, vp.name, `${h.id === "svg-script" ? "01" : "02"}-${h.id}.png`, `${h.id}: outcome ${outcome.kind}`);
      if (/^signature-only/.test(h.id) && outcome.kind === "accepted") gap(h.id + "-file-is-accepted-as-a-drawing", "a file of a few bytes that is only a signature is refused as too small to be a drawing", { file: h.name, bytes: Buffer.byteLength(h.bytes), note: "owner question 2 of 2026-10-28, still open" });
      await context.close();
    });

    // ============================================================ B. cancel while running, whole-storage hashes
    if (wants("cancel")) await attempt("cancel", async () => {
      const errors = [];
      const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
      let served = 0;
      await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
      await page.route("**/api/architect-ai", async (route) => {
        const raw = route.request().postData(), body = JSON.parse(raw);
        await new Promise((resolve) => setTimeout(resolve, DELAY)); served++;
        const run = { schema: "xray.architect-ai/v1", id: body.requestId, projectId: body.projectId, designRevision: body.designRevision, result: LAYOUT, provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", requestDigest: createHash("sha256").update(raw).digest("hex") };
        try { await route.fulfill({ json: { run } }); } catch { /* the page aborted the request: that is the point */ }
      });
      await installProvider(page, { delayMs: DELAY });
      const jobId = (await jobRecord(page)).id;
      const design = () => page.evaluate(async (id) => { const { architectKey } = await import("/src/studio/architect/persistence.ts"); return localStorage.getItem(architectKey(id)); }, jobId);
      await tab(page, "Design");
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1800);
      const authored = await design();
      check("cancel-a-design-exists-to-protect", Boolean(authored), {});
      await page.getByRole("button", { name: "AI layout", exact: true }).click(); await page.waitForTimeout(1200);
      await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });
      const before = await snap(page);
      await page.getByRole("button", { name: "Generate AI proposal" }).click();
      await page.getByRole("button", { name: "Cancel", exact: true }).waitFor({ timeout: 4000 });
      await page.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(700);
      const alertText = squash((await page.locator('[role="alert"]').allInnerTexts()).join(" | "));
      const afterCancel = await snap(page);
      check("ai-layout-cancel-says-so", /AI layout cancelled\. Your design is unchanged\./.test(alertText) && !/abort/i.test(alertText), { said: alertText.slice(0, 200) });
      await shot(page, vp.name, "03-ai-layout-cancelled.png", "AI layout cancelled: the sentence, Generate available again", ".arch-ai");
      await page.waitForTimeout(DELAY + 1500);
      const afterLate = await snap(page), dCancel = storageDiff(before, afterCancel), dLate = storageDiff(before, afterLate);
      check("ai-layout-cancel-late-reply-is-discarded", (await page.locator('svg[aria-label="AI layout proposal preview"]').count()) === 0, {});
      check("ai-layout-cancel-wrote-nothing", dCancel.same && dLate.same, { afterCancel: names(dCancel), afterLateReply: names(dLate) });
      check("ai-layout-cancel-design-is-byte-for-byte-the-same", (await design()) === authored, {});
      // the Live assistant: Stop with a pending turn
      await openAssistant(page);
      const b2 = await snap(page);
      await send(page, "Say hello after a long wait.");
      await page.locator('button[aria-label="Stop assistant response"]').waitFor({ timeout: 8000 });
      await page.locator('button[aria-label="Stop assistant response"]').click(); await page.waitForTimeout(800);
      const panel = squash(await page.locator(".live-assistant").innerText());
      const a2 = await snap(page);
      await page.waitForTimeout(DELAY + 1500);
      const a3 = await snap(page), panelLate = squash(await page.locator(".live-assistant").innerText());
      const own = /assistant|chat|governed|context|work-packet|conversation/i;
      const dStop = storageDiff(b2, a2), dStopLate = storageDiff(b2, a3);
      const outsiders = (d) => names(d).filter((k) => !own.test(k));
      check("assistant-stop-says-what-remains", /Assistant stopped\. Completed tool actions remain in the project/.test(panel), { panel: panel.slice(-200) });
      check("assistant-stop-late-reply-never-appears", !/Fixture reply/.test(panelLate), {});
      check("assistant-stop-touches-only-the-assistants-own-stores", outsiders(dStop).length === 0 && outsiders(dStopLate).length === 0, { outsiders: outsiders(dStopLate) });
      check("assistant-stop-design-is-byte-for-byte-the-same", (await design()) === authored, {});
      check("assistant-stop-no-change-after-the-late-reply", storageDiff(a2, a3).same || names(storageDiff(a2, a3)).every((k) => own.test(k)), { late: names(storageDiff(a2, a3)) });
      observe("assistant-stop-stores-changed", { atStop: names(dStop), afterLateReply: names(storageDiff(a2, a3)) });
      await shot(page, vp.name, "04-assistant-stopped.png", "Live assistant stopped: completed actions remain; no late reply");
      check("cancel-no-browser-errors", errors.length === 0, { errors: errors.slice(0, 3) });
      await context.close();
    });

    // ============================================================ C. stale project list
    // What the code does on a stale list (read before the harness was written): every write takes the registry text the list was read from and refuses, in words, if the stored text differs at all
    // ("The project library changed. Refresh it before trying again."), then checks the entry (still listed, not already binned) and compares again at write time. So each scenario below is refused
    // by the first guard; the break in BREAKS removes all the guards together to show the checks can see a lost update.
    const REFUSAL = /changed|no longer|Refresh|already|not listed|not found/i, SUCCESS = /moved to the recycle bin|Opened |archived\. Its saved work/i;
    if (wants("stale")) for (const scenario of [
      { id: "stale-open-deleted", press: "Open", other: "the other window deleted the project for good" },
      { id: "stale-bin-twice", press: "Move to bin", other: "the other window already moved the project to the recycle bin" },
      { id: "stale-archive-confirm", press: "Archive", confirm: "Confirm archive", other: "the other window archived the project after this window opened the archive review" },
      { id: "stale-unrelated-change", press: "Move to bin", other: "the other window renamed a different project (nothing about this row changed)" },
    ]) await attempt(scenario.id, async () => {
      const { context, page, errors } = await fresh();
      // project 1 named, then a new project is made so project 1 is a row that can be opened, binned, archived
      await page.locator(".project-name").click();
      await page.getByLabel("Project name", { exact: true }).fill("Stale subject");
      await page.getByRole("button", { name: "Save project name" }).click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name === "Stale subject", null, { timeout: 30000 });
      await closeDialogs(page);
      const job1 = (await jobRecord(page)).id;
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
      await closeDialogs(page);
      const job2 = (await jobRecord(page)).id;
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(900);
      const row = page.locator(`li[data-project-id="${job1}"]`);
      check(scenario.id + "-the-row-is-listed-before-the-other-window-acts", (await row.count()) === 1, {});
      // an archive is a two-step flow: the review is opened on the list as it is NOW, the other window then acts, and Confirm archive is pressed afterwards
      if (scenario.confirm) { await row.getByRole("button", { name: scenario.press, exact: true }).click(); await page.getByRole("button", { name: scenario.confirm, exact: true }).waitFor(); }
      // the other window's change, written through the app's own registry module
      await page.evaluate(async ({ id, how }) => {
        const m = await import("/src/studio/projectRegistry.ts"), key = m.PROJECT_REGISTRY_KEY, reg = m.readRegistryStrict(localStorage);
        let next = reg;
        if (how === "stale-open-deleted") { next = { ...reg, entries: reg.entries.filter((e) => e.id !== id) }; localStorage.removeItem(m.shelfKey(id)); }
        if (how === "stale-bin-twice") next = { ...reg, entries: reg.entries.map((e) => e.id === id ? { ...e, deletedAt: "2026-01-01T00:00:00.000Z" } : e) };
        if (how === "stale-archive-confirm") next = { ...reg, entries: reg.entries.map((e) => e.id === id ? { ...e, archived: true } : e) };
        if (how === "stale-unrelated-change") next = { ...reg, entries: reg.entries.map((e) => e.id !== id ? { ...e, name: "Renamed in the other window" } : e) };
        localStorage.setItem(key, m.serializeRegistry(next));
      }, { id: job1, how: scenario.id });
      const registryOther = await page.evaluate(() => localStorage.getItem("xray:projects:v1"));
      const before = await snap(page);
      if (scenario.confirm) await page.getByRole("button", { name: scenario.confirm, exact: true }).click(); else await row.getByRole("button", { name: scenario.press, exact: true }).click();
      await page.waitForTimeout(1200);
      const said = squash((await page.locator(".project-library [role=alert], .project-library [role=status]").allInnerTexts()).join(" | "));
      const after = await snap(page), d = storageDiff(before, after);
      const registryNow = await page.evaluate(() => localStorage.getItem("xray:projects:v1"));
      const openId = (await jobRecord(page))?.id;
      // The app's own recovery journal records lifecycle attempts (a refused Open adds a line to it); it is the app's diary, not project data, so it is reported as an observation and left out of
      // "wrote nothing". Every other record, and the registry text itself, must be byte for byte what the other window left.
      const journalOnly = (x) => x.filter((k) => !/xray\.recovery-journal\/v1$/.test(k));
      const dData = { added: journalOnly(d.added), removed: journalOnly(d.removed), changed: journalOnly(d.changed) }, dataSame = !dData.added.length && !dData.removed.length && !dData.changed.length;
      if (!d.same && dataSame) observe(scenario.id + "-journal-line-added", { note: "only the app's recovery journal changed", keys: names(d) });
      check(scenario.id + "-refused-in-words", said.length > 0 && !SUCCESS.test(said) && !RAW.test(said), { pressed: scenario.confirm ?? scenario.press, said: said.slice(0, 260) });
      if (!/Refresh|try again|choose|Open another|Reload/i.test(said)) gap(scenario.id + "-does-not-say-what-to-do", "the refusal says what to do next (for example Refresh the library)", { said: said.slice(0, 260) });
      check(scenario.id + "-wrote-nothing", dataSame && registryNow === registryOther, { diff: names(dData), registryChanged: registryNow !== registryOther });
      check(scenario.id + "-the-open-project-is-unchanged", openId === job2, {});
      if (scenario.id === "stale-bin-twice") {
        const entry = JSON.parse(registryNow).entries.find((e) => e.id === job1);
        observe("stale-bin-twice-the-sentence", said.slice(0, 200));
        check("stale-bin-keeps-the-first-bin-date", entry?.deletedAt === "2026-01-01T00:00:00.000Z", { deletedAt: entry?.deletedAt });
        await shot(page, vp.name, "05-stale-bin-refused.png", "a stale Move to bin: the project is already in the recycle bin", ".project-library");
      }
      if (scenario.id === "stale-unrelated-change") {
        // recovery: the sentence says to refresh; after Refresh the same button works and the other window's rename is still there
        await shot(page, vp.name, "07-stale-unrelated-refused.png", "a stale Move to bin after an unrelated change in the other window: refused, says to refresh", ".project-library");
        await page.getByRole("button", { name: "Refresh", exact: true }).click(); await page.waitForTimeout(700);
        await row.getByRole("button", { name: "Move to bin", exact: true }).click(); await page.waitForTimeout(1200);
        const said2 = squash((await page.locator(".project-library [role=alert], .project-library [role=status]").allInnerTexts()).join(" | "));
        const regAfter = JSON.parse(await page.evaluate(() => localStorage.getItem("xray:projects:v1")));
        check("stale-unrelated-change-recovers-after-refresh", /moved to the recycle bin/i.test(said2) && Boolean(regAfter.entries.find((e) => e.id === job1)?.deletedAt) && regAfter.entries.some((e) => e.id === job2 && e.name === "Renamed in the other window"), { said: said2.slice(0, 220), names: regAfter.entries.map((e) => e.name) });
      }
      if (scenario.id === "stale-open-deleted") await shot(page, vp.name, "06-stale-open-refused.png", "a stale Open of a project the other window deleted", ".project-library");
      check(scenario.id + "-no-uncaught-error", !errors.some((e) => /^pageerror/.test(e)), { errors: errors.slice(0, 3) });
      await context.close();
    });

    evidence.browserErrors.push();
  }
  evidence.counts = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length, gaps: r.gaps.length, observed: r.observed.length }));
  const failed = [...new Set(evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => c.id)))].sort();
  evidence.failedChecks = failed;
  const perSize = Object.fromEntries(evidence.runs.map((r) => [r.name, r.checks.filter((c) => !c.pass).map((c) => c.id).sort()]));
  evidence.failedPerSize = perSize;
  if (!brk) assert.deepEqual(failed, [], "every check holds: " + failed.join(", "));
  else assert.ok(Object.values(perSize).every((ids) => JSON.stringify(ids) === JSON.stringify([...brk.red].sort())), `the break failed exactly its checks; failed ${JSON.stringify(perSize)} expected ${JSON.stringify(brk.red)}`);
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally {
  await browser?.close();
  if (original) {
    writeFileSync(original.path, original.bytes);
    const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
    evidence.restored = { [brk.file]: restored };
    evidence.result = evidence.result === "PASS" && restored ? "RED AS EXPECTED" : "UNEXPECTED";
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
  }
}
console.log(`Q-12 journey ${red ? "(red " + redArg + ") " : ""}${evidence.result}` + (evidence.failure ? " " + evidence.failure.slice(0, 500) : ""));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
