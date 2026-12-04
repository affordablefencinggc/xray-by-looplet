// D-11 "Suggested names are reviewable and uncertainty is visible", one journey at desktop 1280x800 and tablet 834x1112, headless, real clicks and keys.
// Drawings > Open drawing (a synthetic five-page PDF: 1 vector title, 2 clean scan, 3 linework only, 4 degraded scan, 5 vector title) > Sheet register >
// Suggest names from page text. Every page's suggestion line is read from the page (the words, where it came from, "not confirmed", the OCR confidence,
// the nothing-found wording); then Ignore on page 5, Edit first on page 2 (the OCR suggestion) with the person's own wording, Accept on page 1; reload and
// read the names back. Every network request made while the pages are read is recorded: none may leave this app's origin.
//
//   node d11-review-and-uncertainty.mjs [<base url> | --url <base url>] [--out <dir>] [--red <break>]
//
// --out <dir>   where the result JSON (<dir>/browser/...) and captures (<dir>/runs/...) go; default: this package. A verifier can re-run into a scratch folder.
// --red <name>  serve ONE rewritten app module through a Playwright route (no source file is edited) and expect the named check to fail at both sizes.
//               Breaks: ocr-off, floor-off, unconfirmed-off, ignore-noop. Result: <dir>/browser/d11-review-and-uncertainty-red-<name>.json, captures in
//               <dir>/runs-red/<name>/<viewport>/. Exit 0 only if the module was served rewritten at both sizes AND the expected check failed at both.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf("--" + name); if (i >= 0) return argv[i + 1]; const eq = argv.find((a) => a.startsWith("--" + name + "=")); return eq ? eq.slice(name.length + 3) : null; };
const baseUrl = opt("url") ?? argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8133/";
const outDir = resolve(opt("out") ?? packageDir);
const red = opt("red");
const HARNESS = "d11-review-and-uncertainty";
const resultPath = join(outDir, "browser", red ? `${HARNESS}-red-${red}.json` : `${HARNESS}.json`);
const fixtures = { pdf: "proof/growth/2026-11-10-d11-review-and-uncertainty/fixtures/synthetic-review-5-page.pdf" };
const SOURCE_PATHS = ["src/studio/sheetSuggestions.ts", "src/studio/sheetSuggestionsPdf.ts", "src/studio/sheetOcr.ts", "src/studio/SheetManager.tsx", "src/studio/sheetManager.css", "src/studio/sheetSuggestions.test.ts"];

// Each break rewrites the module text the dev server sends (the TRANSFORMED text, checked with curl first) and names the check that must go red.
const BREAKS = {
  "ocr-off": { module: "/src/studio/sheetSuggestionsPdf.ts", find: "const read = scanned.slice(0, OCR_PAGE_LIMIT);", put: "const read = scanned.slice(0, 0);", expect: "page-2-scan-read-by-ocr-labelled-not-confirmed-with-its-confidence" },
  "floor-off": { module: "/src/studio/sheetSuggestions.ts", find: "line.confidence >= OCR_MIN_CONFIDENCE && usable(line.text)", put: "usable(line.text)", expect: "page-4-degraded-scan-unsure-text-is-not-offered-and-the-page-says-so" },
  "unconfirmed-off": { module: "/src/studio/SheetManager.tsx", find: [["(not confirmed, OCR confidence ", "(OCR confidence "], ["Suggested name from the page text (not confirmed): ", "Suggested name from the page text: "]], expect: "page-1-page-text-suggestion-labelled-not-confirmed-without-a-confidence" },
  "ignore-noop": { module: "/src/studio/SheetManager.tsx", find: /onClick: \(\) => setSuggestions\(\(\{ \[pageIndex\]: _gone, \.\.\.rest \}\) => rest\),(\s*children: "Ignore")/, put: "onClick: () => {},$1", expect: "ignore-drops-the-page-5-suggestion-renames-nothing-and-saves-nothing" },
};
if (red && !BREAKS[red]) throw Error("unknown break " + red + "; one of " + Object.keys(BREAKS).join(", "));

const evidence = makeEvidence({ schema: "xray.d11.review-and-uncertainty/v1", baseUrl, mode: red ? "red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures });
evidence.harness = `proof/growth/2026-11-10-d11-review-and-uncertainty/browser/${HARNESS}.mjs`;
evidence.outDir = outDir;
if (red) evidence.break = { name: red, module: BREAKS[red].module, find: String(BREAKS[red].find), put: BREAKS[red].put ?? null, expect: BREAKS[red].expect, servedRewritten: {} };

const register = (page) => page.locator('section[aria-label="Manage source sheets"]');
const row = (page, n) => register(page).locator(`li[data-original-page="${n}"]`);
const names = (page) => register(page).locator(".sheet-manager-title strong").allInnerTexts();
const flat = (t) => clean(t).replace(/\s+/g, " ").trim();
const GENERIC = ["Sheet 1", "Sheet 2", "Sheet 3", "Sheet 4", "Sheet 5"];
const EDITED = "A-102 SITE PLAN - CHECKED";

/** A viewport screenshot; records which pages' suggestion lines are fully visible in it (not clipped by a scroller, not covered by a bar). */
async function capture(page, vp, file, kind, run) {
  await page.waitForTimeout(300);
  const relative = (red ? `runs-red/${red}/` : "runs/") + vp.name + "/" + file, path = join(outDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const linesSeen = await page.evaluate(() => [...document.querySelectorAll('section[aria-label="Manage source sheets"] li[data-original-page]')].flatMap((li) => {
    const el = li.querySelector(".sheet-suggestion"); if (!el) return [];
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return [];
    const inside = r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
    const y = r.top + Math.min(r.height / 2, 10), pts = [r.left + 4, r.left + r.width / 2, r.right - 4];
    const hit = pts.every((x) => { const at = document.elementFromPoint(x, y); return at && (at === el || el.contains(at)); });
    return inside && hit ? [Number(li.getAttribute("data-original-page"))] : [];
  }));
  const bytes = await page.screenshot({ path, fullPage: false }), size = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), size.width); assert.equal(bytes.readUInt32BE(20), size.height);
  evidence.screenshots.push({ kind, file: relative, viewport: size, bytes: bytes.length, sha256: sha(bytes), suggestionLinesFullyVisible: linesSeen });
  run.captures.push({ file: relative, suggestionLinesFullyVisible: linesSeen });
  return linesSeen;
}

let browser = null, failure = null;
const failedChecks = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic five-page review set", steps: [], observations: [], captures: [] };
    evidence.runs.push(run);
    const check = (id, text, pass) => { run.steps.push({ id, pass: Boolean(pass), text: clean(text) }); if (!pass) failedChecks.push(`${vp.name}: ${id}`); console.log(`[${vp.name}] ${pass ? "PASS" : "FAIL"} ${id}: ${clean(text).slice(0, 300)}`); };
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    if (red) {
      const b = BREAKS[red]; evidence.break.servedRewritten[vp.name] = 0;
      await context.route((url) => url.pathname === b.module, async (route) => {
        const response = await route.fetch(), before = await response.text();
        let body = before;
        if (Array.isArray(b.find)) for (const [f, p] of b.find) body = body.split(f).join(p); else body = body.replace(b.find, b.put);
        if (body !== before) evidence.break.servedRewritten[vp.name]++;
        const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
        await route.fulfill({ response, body, headers });
      });
    }
    // The same start as walk-lib's boot, but on a context made here, so that a red run's route is installed before the first request.
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(); page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push("console: " + m.text()); });
    const origin = new URL(baseUrl).origin;
    let reading = null;
    page.on("request", (request) => { if (reading) reading.push(request.url()); });
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2200);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, fixtures.pdf));
      await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
      await register(page).waitFor({ timeout: 20000 });

      // 1. Before asking: generic names, no suggestion.
      const before = await names(page), shown = await register(page).locator("[data-suggestion]").count();
      check("five-generic-names-and-no-suggestion-before", `names ${JSON.stringify(before)}; suggestion lines ${shown}`, JSON.stringify(before) === JSON.stringify(GENERIC) && shown === 0);
      await register(page).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await capture(page, vp, "01-names-before.png", "the five pages carry generic names and no suggestion until asked", run);

      // 2. Ask. Every request made until the summary appears is recorded.
      reading = [];
      const started = Date.now();
      await register(page).getByRole("button", { name: "Suggest names from page text" }).click();
      await register(page).locator('[role="status"]', { hasText: "Nothing was renamed." }).waitFor({ timeout: 240000 });
      const seconds = Math.round((Date.now() - started) / 100) / 10;
      const requests = reading; reading = null;
      const status = flat(await register(page).locator('[role="status"]').innerText());
      check("the-summary-counts-each-kind-and-renames-nothing", `status: ${status} (${seconds} s)`, status === "3 of 5 pages have a suggested name: 2 from their printed text, 1 read by OCR from a scanned page image. Nothing was renamed.");
      const afterAsk = await names(page);
      check("names-are-unchanged-after-suggesting", `names ${JSON.stringify(afterAsk)}`, JSON.stringify(afterAsk) === JSON.stringify(GENERIC));

      // 3. Every page's line, read from the page.
      const line = async (n) => { const el = row(page, n).locator(".sheet-suggestion"); return (await el.count()) ? { text: flat(await el.innerText()), kind: await el.getAttribute("data-suggestion"), basis: await el.getAttribute("data-basis"), name: flat(await el.locator("strong").innerText().catch(() => "")), buttons: await el.getByRole("button").allInnerTexts() } : { text: "", kind: null, basis: null, name: "", buttons: [] }; };
      const lines = {}; for (let n = 1; n <= 5; n++) lines[n] = await line(n);
      run.suggestionLines = lines;
      const noConfidence = (t) => !/confidence|%/i.test(t);
      check("page-1-page-text-suggestion-labelled-not-confirmed-without-a-confidence", `page 1 reads: ${lines[1].text}`, lines[1].kind === "suggested" && lines[1].basis === "page text" && lines[1].text.startsWith("Suggested name from the page text (not confirmed): A-101 GROUND FLOOR PLAN") && noConfidence(lines[1].text));
      const ocr = /^Suggested name read by OCR from the page image \(not confirmed, OCR confidence (\d+)%\): (.+?) Accept Edit first Ignore$/.exec(lines[2].text);
      const confidence = ocr ? Number(ocr[1]) : null; run.page2OcrConfidence = confidence;
      check("page-2-scan-read-by-ocr-labelled-not-confirmed-with-its-confidence", `page 2 reads: ${lines[2].text}`, lines[2].kind === "suggested" && lines[2].basis === "OCR" && Boolean(ocr) && ocr[2] === "A-102 SITE PLAN" && confidence >= 60 && confidence <= 100);
      check("page-3-linework-only-says-ocr-found-no-text", `page 3 reads: ${lines[3].text}`, lines[3].kind === "none" && lines[3].text === "No suggested name: OCR found no text on the page image.");
      check("page-4-degraded-scan-unsure-text-is-not-offered-and-the-page-says-so", `page 4 reads: ${lines[4].text}`, lines[4].kind === "none" && lines[4].text === "No suggested name: OCR found no text it is sure of.");
      check("page-5-page-text-suggestion-labelled-not-confirmed", `page 5 reads: ${lines[5].text}`, lines[5].kind === "suggested" && lines[5].basis === "page text" && lines[5].text.startsWith("Suggested name from the page text (not confirmed): A-105 SECTIONS") && noConfidence(lines[5].text));
      const offers = [1, 2, 3, 4, 5].map((n) => `${n}:${lines[n].buttons.join("/")}`);
      check("each-suggestion-offers-accept-edit-first-ignore-and-a-page-without-one-offers-nothing", offers.join(" "), [1, 2, 5].every((n) => lines[n].buttons.join("/") === "Accept/Edit first/Ignore") && [3, 4].every((n) => lines[n].buttons.length === 0));

      // 4. Captures scrolled so every page's line is fully visible in at least one of them.
      const seen = new Set();
      await row(page, 1).evaluate((el) => el.scrollIntoView({ block: "start" }));
      for (const n of await capture(page, vp, "02-suggestions-1.png", "the suggestion lines from the top of the register", run)) seen.add(n);
      let extra = 2;
      for (let n = 1; n <= 5 && extra <= 6; n++) {
        if (seen.has(n)) continue;
        await row(page, n).locator(".sheet-suggestion").evaluate((el) => el.scrollIntoView({ block: "center" }));
        for (const m of await capture(page, vp, `02-suggestions-${extra}.png`, `the register scrolled to page ${n}'s line`, run)) seen.add(m);
        extra++;
      }
      check("every-page-line-is-fully-visible-in-a-viewport-capture", `pages seen: ${[...seen].sort().join(", ")} in ${extra - 1} captures`, [1, 2, 3, 4, 5].every((n) => seen.has(n)));

      // 5. Review. Ignore page 5: its line goes, its name stays, nothing is saved.
      const savedRegister = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray.sheet-lifecycle.v1:")).sort().map((k) => k + "=" + localStorage.getItem(k)).join("\n"));
      const storedBefore = await savedRegister();
      await row(page, 5).locator(".sheet-suggestion").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await row(page, 5).getByRole("button", { name: "Ignore", exact: true }).click();
      await page.waitForTimeout(800);
      const p5after = await row(page, 5).locator(".sheet-suggestion").count(), n5 = (await names(page))[4], storedAfter = await savedRegister();
      const statusAfterIgnore = flat(await register(page).locator('[role="status"]').innerText().catch(() => ""));
      // (Before the first rename the register has not been written at all, so "nothing saved" is: the saved sheet register is byte for byte what it was.
      // The Accept check below shows the same read does see a write.)
      check("ignore-drops-the-page-5-suggestion-renames-nothing-and-saves-nothing", `page 5 suggestion lines ${p5after}; page 5 name ${n5}; saved sheet register unchanged ${storedBefore === storedAfter} (${storedBefore.length} chars before, ${storedAfter.length} after); status: ${statusAfterIgnore}`, p5after === 0 && n5 === "Sheet 5" && storedBefore === storedAfter && !statusAfterIgnore.includes("saved"));
      await capture(page, vp, "03-after-ignore.png", "page 5's suggestion is gone after Ignore; its name is still Sheet 5", run);

      // Edit first on page 2 (the OCR suggestion): the rename form opens holding the OCR text; the person's own wording is typed and saved.
      const ocrText = lines[2].name;
      await row(page, 2).locator(".sheet-suggestion").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await row(page, 2).getByRole("button", { name: "Edit first", exact: true }).click();
      const field = row(page, 2).getByLabel("Sheet name");
      await field.waitFor({ timeout: 10000 });
      const prefilled = await field.inputValue();
      check("edit-first-opens-the-rename-form-holding-the-ocr-text", `form opened on page 2 holding "${prefilled}"; the OCR suggestion read "${ocrText}"; name still ${(await names(page))[1]}`, prefilled === ocrText && ocrText === "A-102 SITE PLAN" && (await names(page))[1] === "Sheet 2");
      await capture(page, vp, "04-edit-first-form.png", "Edit first on the OCR suggestion opens the rename form holding the OCR text; nothing is renamed yet", run);
      await field.click();
      await page.keyboard.press("Control+A");
      await page.keyboard.type(EDITED, { delay: 15 });
      await row(page, 2).getByRole("button", { name: "Save name", exact: true }).click();
      await register(page).locator('[role="status"]', { hasText: "Sheet organisation saved." }).waitFor({ timeout: 20000 });
      const n2 = (await names(page))[1];
      check("edit-first-saves-the-persons-own-wording", `page 2 is named "${n2}"`, n2 === EDITED);
      const lingering = await row(page, 2).locator(".sheet-suggestion").count();
      run.observations.push({ id: "suggestion-line-after-edit-first-save", text: lingering ? `page 2 still shows its suggestion line after the edited name was saved: ${flat(await row(page, 2).locator(".sheet-suggestion").innerText())}` : "page 2 shows no suggestion line after the edited name was saved", lingering });

      // Accept on page 1: renamed to its suggestion through the saved sheet register.
      await row(page, 1).locator(".sheet-suggestion").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await row(page, 1).getByRole("button", { name: "Accept", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('section[aria-label="Manage source sheets"] li[data-original-page="1"] .sheet-manager-title strong')?.textContent === "A-101 GROUND FLOOR PLAN", null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(600);
      const n1 = (await names(page))[0], p1after = await row(page, 1).locator(".sheet-suggestion").count(), storedAfterAccept = await savedRegister();
      const savedNames = (() => { try { return JSON.parse(storedAfterAccept.slice(storedAfterAccept.indexOf("=") + 1)).pages.slice().sort((a, b) => a.pageIndex - b.pageIndex).map((p) => p.name); } catch { return null; } })();
      check("accept-renames-page-1-to-its-suggestion", `page 1 is named "${n1}"; its suggestion lines ${p1after}; saved sheet register now ${storedAfterAccept.length} chars, names ${JSON.stringify(savedNames)}; status: ${flat(await register(page).locator('[role="status"]').innerText().catch(() => ""))}`, n1 === "A-101 GROUND FLOOR PLAN" && p1after === 0 && Array.isArray(savedNames) && savedNames[0] === "A-101 GROUND FLOOR PLAN" && savedNames[1] === EDITED);
      await row(page, 1).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await capture(page, vp, "05-after-review.png", "after Accept on page 1, Edit first on page 2 and Ignore on page 5", run);

      // 6. Reload: the accepted and edited names are kept; suggestions are not.
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2500);
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
      await register(page).waitFor({ timeout: 20000 });
      const reloaded = await names(page), after = await register(page).locator(".sheet-suggestion").count();
      check("names-survive-a-reload-and-suggestions-are-not-kept", `after reload: ${JSON.stringify(reloaded)}; suggestion lines ${after}`, JSON.stringify(reloaded) === JSON.stringify(["A-101 GROUND FLOOR PLAN", EDITED, "Sheet 3", "Sheet 4", "Sheet 5"]) && after === 0);
      await register(page).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await capture(page, vp, "06-after-reload.png", "after a reload: page 1 keeps the accepted name, page 2 the edited one, pages 3 to 5 their generic names", run);

      // 7. Where the reading went: every request made while the pages were read.
      const isLocal = (u) => u.startsWith(origin + "/") || u.startsWith("data:") || u.startsWith("blob:");
      const foreign = requests.filter((u) => !isLocal(u)), local = [...new Set(requests.filter(isLocal).map((u) => u.startsWith(origin) ? u.slice(origin.length).replace(/\?.*$/, "") : u.slice(0, 5)))];
      run.requestsWhileReading = { total: requests.length, local, foreign };
      check("every-request-while-reading-stays-on-this-app-and-the-ocr-data-is-the-apps-own", `${requests.length} requests; to this app: ${JSON.stringify(local)}; to other hosts: ${JSON.stringify(foreign.slice(0, 5))}`, requests.length > 0 && foreign.length === 0 && local.includes("/ocr/eng.traineddata") && local.includes("/ocr/worker.min.js"));
    } catch (error) {
      check("journey-ran-to-the-end", `stopped: ${error instanceof Error ? error.message.split("\n")[0] : error}`, false);
      await page.screenshot({ path: join(outDir, (red ? `runs-red/${red}/` : "runs/") + vp.name + "/stopped.png") }).catch(() => {});
    }
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    run.browserErrors = errors.map(clean);
    await context.close();
  }
  if (failedChecks.length) failure = Error(`${failedChecks.length} checks failed: ${failedChecks.join(" | ")}`);
  else if (evidence.browserErrors.length) failure = Error(`browser errors: ${evidence.browserErrors.slice(0, 3).join(" | ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
evidence.failedChecks = failedChecks;
mkdirSync(dirname(resultPath), { recursive: true });
finish(evidence, resultPath, failure);
const total = evidence.walks.reduce((a, r) => a + r.steps.length, 0);
if (red) {
  const b = BREAKS[red], served = evidence.break.servedRewritten, sizes = viewports.map((v) => v.name);
  const servedEverywhere = sizes.every((s) => served[s] > 0), expectedEverywhere = sizes.every((s) => failedChecks.includes(`${s}: ${b.expect}`));
  const ok = Boolean(failure) && servedEverywhere && expectedEverywhere;
  console.log(`D-11 red run "${red}": ${ok ? "RED AS EXPECTED" : "NOT A VALID RED"}; module served rewritten ${JSON.stringify(served)}; expected check "${b.expect}" failed at ${sizes.filter((s) => failedChecks.includes(`${s}: ${b.expect}`)).join(", ") || "no size"}; ${failedChecks.length} of ${total} checks failed: ${failedChecks.join(" | ")}`);
  process.exitCode = ok ? 0 : 1;
} else if (failure) { console.error("D-11 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`D-11 review and uncertainty PASS: ${evidence.runs.length} runs, ${total} checks, ${evidence.screenshots.length} captures, source ${String(evidence.source.commit).slice(0, 9)}, changes ${JSON.stringify(evidence.source.changes)}`);
