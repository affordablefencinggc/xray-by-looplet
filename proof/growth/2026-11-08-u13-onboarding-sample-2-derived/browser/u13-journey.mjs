// U-13 Onboarding and sample isolation: one fresh journey (wk-b12, 2026-11-07). Headless Chromium, a fresh browser context per size (empty storage), real pointer and
// keyboard events, real file choosers, desktop 1280x800 and tablet 834x1112.
//
// What the app calls "sample" (read from the source, see README): (1) the placeholder document "No source plan" every new project starts with (source "sample",
// domain.ts createDefaultJob), (2) Design > Load demonstration (the labelled "Courtyard studio / demonstration" design, architect/model.ts demonstration()),
// (3) the three bundled catalogue buildings (only offered next to a matching real drawing), (4) labelled sample data in two industry worksheets.
// This journey walks (1) and (2) end to end and the project operations around them. (3) and (4) are not run (README).
//
//   A first run on EMPTY storage: card, placeholder labelled SAMPLE, nothing stored for a design, six screens name no catalogue building, reload.
//   B Design > Load demonstration, edited (wall deleted, design renamed in the Inspector): what is written, where, and what the other screens say.
//   C a real project created beside it (Project > New): nothing of the sample in it, the sample project's records byte for byte unchanged.
//   D the real project gets a real drawing and a drawn wall; Load demonstration over real work asks first, Cancel changes nothing, Confirm then Undo restores it.
//   E reload; the sample project reopened from the library byte for byte; the real project byte for byte.
//   F design Backup of the sample project, Restore into the real project: review, Cancel (nothing written), Confirm, Undo.
//   G Move to bin and Restore (whole storage identical), then Delete permanently of the sample project: every record of it gone, the real project byte for byte.
// Storage is measured with the Z-09 / I-13 technique (storage-lib.mjs, a verbatim copy of 2026-11-06-i13-i14/browser/lib.mjs): SHA-256 of every IndexedDB
// record and every localStorage record, before, DURING (while a review dialog is open) and after.
//   node u13-journey.mjs <base url> [--viewport=desktop|tablet] [--tag=<red name>]
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, selectedViewports, sha, shotWriter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8128/";
const tag = (args.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const red = tag !== "";
const viewports = selectedViewports();
const vpShort = viewports.length === 1 ? viewports[0].name.split("-")[0] : "";
const resultPath = join(browserDir, red ? `u13-journey-red-${tag}-${vpShort || "both"}.json` : vpShort ? `u13-journey-${vpShort}.json` : "u13-journey.json");

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic U-13 source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const SAMPLE_TEXT = "Courtyard|demonstration";
const CATALOGUE = ["Crown Wharf", "Caroline", "Ruffles"];
const TABS = ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"];
// Navigation memory the app writes when a person changes tab or opens a screen: not project data.
const UI_MEMORY = /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$)/;

const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const tab = async (page, name) => { await MAIN(page, name).click(); await page.waitForTimeout(900); };
const bodyText = async (page) => squash(await page.evaluate(() => document.body.innerText));
const jobIdOf = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id; } catch { return null; } });
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const ownedBy = (key, id) => key.includes(id) || key.includes(encodeURIComponent(id));
const snap = async (page) => { await page.waitForTimeout(1300); return snapshotStorage(page); };
function diffStorage(a, b) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part], skip = (k) => part === "ls" && UI_MEMORY.test(k);
    for (const k of Object.keys(y)) { if (skip(k)) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (skip(k)) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
}
const keysOf = (s, id) => [...Object.keys(s.ls).filter((k) => ownedBy(k, id)).map((k) => "ls:" + k), ...Object.keys(s.idb).filter((k) => ownedBy(k, id)).map((k) => "idb:" + k)];
const hashOf = (s, k) => (k.startsWith("ls:") ? s.ls[k.slice(3)] : s.idb[k.slice(4)]);
/** keys of project `id` whose hash differs between two snapshots (or are missing in one), as a list. */
const projectDiff = (a, b, id) => { const ks = new Set([...keysOf(a, id), ...keysOf(b, id)]); return [...ks].filter((k) => hashOf(a, k) !== hashOf(b, k)).filter((k) => !UI_MEMORY.test(k.replace(/^ls:/, ""))); };
const scanFor = (page, source) => page.evaluate(async (src) => {
  const re = new RegExp(src, "i"), hits = [];
  for (const k of Object.keys(localStorage)) if (re.test(k + "=" + localStorage.getItem(k))) hits.push("ls:" + k);
  for (const info of (await indexedDB.databases()).filter((d) => d.name)) {
    const db = await new Promise((resolve) => { const r = indexedDB.open(info.name); r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null); r.onblocked = () => resolve(null); });
    if (!db) continue;
    for (const store of [...db.objectStoreNames]) {
      const rows = await new Promise((resolve) => { const tx = db.transaction(store, "readonly"), os = tx.objectStore(store), vals = os.getAll(), keys = os.getAllKeys(); tx.oncomplete = () => resolve({ keys: keys.result, vals: vals.result }); tx.onerror = tx.onabort = () => resolve({ keys: [], vals: [] }); });
      rows.keys.forEach((k, i) => { let text = ""; try { text = JSON.stringify(k) + "=" + JSON.stringify(rows.vals[i]); } catch { /* binary or cyclic: skip */ } if (re.test(text)) hits.push("idb:" + info.name + "/" + store + "/" + JSON.stringify(k)); });
    }
    db.close();
  }
  return hits;
}, source);

// ---- Design screen
const designHeader = async (page) => squash(await page.locator(".architect-header").first().innerText()).replace(/ Load demonstration Backup Restore$/, "");
const wallsIn = (h) => Number((h.match(/(\d+) walls/) ?? [])[1] ?? NaN);
async function openDesign(page) {
  await tab(page, "Design");
  // With a source drawing open Design may start on its source annotations: the architectural workspace is one click away.
  if (!(await page.locator(".architect-header").first().isVisible().catch(() => false))) { await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(900); }
  await page.locator(".architect-header").first().waitFor({ timeout: 30000 }); await page.waitForTimeout(700);
}
async function planBox(page) { const svg = page.locator("svg.architect-plan").first(); await svg.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); return svg.boundingBox(); }
async function drawWall(page, fx0, fx1, fy) {
  await MAIN(page, "Wall").click();
  const b = await planBox(page), y = b.y + b.height * fy;
  for (const fx of [fx0, fx1]) { await page.mouse.move(b.x + b.width * fx, y); await page.waitForTimeout(150); await page.mouse.click(b.x + b.width * fx, y); await page.waitForTimeout(350); }
  await page.keyboard.press("Escape"); await page.waitForTimeout(600);
}
async function deselect(page) {
  await MAIN(page, "Select").click();
  const b = await planBox(page);
  for (const [fx, fy] of [[0.15, 0.8], [0.8, 0.85], [0.85, 0.15], [0.5, 0.92], [0.92, 0.5], [0.08, 0.08]]) {
    if (await page.getByLabel("Design name").count()) return true;
    await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(150);
    await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(500);
  }
  return (await page.getByLabel("Design name").count()) > 0;
}
const reviewDialog = (page) => page.locator('dialog[open], [role="dialog"]').filter({ has: page.getByRole("button", { name: "Confirm design change" }) }).last();
async function reviewText(page) { const d = reviewDialog(page); return (await d.count()) ? squash(await d.innerText()) : ""; }
async function architectRecord(page, id) { const raw = await lsRaw(page, "xray:architect:v1:" + encodeURIComponent(id)); return raw === null ? null : { raw, sha: sha(Buffer.from(raw)), json: JSON.parse(raw) }; }

// ---- Project dialog and library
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
async function openProjectDialog(page) { await closeDialogs(page); await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(700); }
async function openLibrary(page) { await openProjectDialog(page); await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForTimeout(1200); }
const libraryEntry = (page, id) => page.locator("li, article, div").filter({ hasText: id }).filter({ has: page.getByRole("button", { name: /^(Open|Restore|Move to bin)/ }) }).last();
async function newProject(page) {
  await openProjectDialog(page);
  await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
  await closeDialogs(page);
  return jobIdOf(page);
}
async function waitJob(page, id) { await page.waitForFunction((want) => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id === want; } catch { return false; } }, id, { timeout: 30000 }); await page.waitForTimeout(1500); }
async function reload(page) { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); }

const evidence = makeEvidence({ schema: "xray.u13.onboarding-sample-journey/v1", baseUrl, mode: red ? "expected-red:" + tag : "journey", repoRoot,
  sourcePaths: ["src/studio/GettingStarted.tsx", "src/studio/gettingStartedSteps.ts", "src/studio/gettingStarted.css", "src/studio/Studio.tsx", "src/studio/CalibrationPanel.tsx", "src/studio/projectData.ts", "src/studio/projectRecycleBin.ts", "src/studio/ProjectLibrary.tsx", "src/studio/architect/model.ts", "src/studio/architect/persistence.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/ArchitectInspector.tsx"] });
evidence.fixtures = { "synthetic drawing (inline SVG)": { sha256: sha(Buffer.from(SVG)) } };
evidence.gaps = []; evidence.observations = [];
const shot = shotWriter({ packageDir, evidence, red });
let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(20000);
    const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], gaps: [], observations: [] };
    const check = (id, pass, detail = {}) => { run.checks.push({ id, pass: Boolean(pass), ...detail }); console.log("[" + vp.name + "] " + (pass ? "ok   " : "FAIL ") + id + (pass ? "" : " " + JSON.stringify(detail).slice(0, 300))); };
    const gap = (id, metNow, expected, observed) => { run.gaps.push({ id, status: metNow ? "met" : "GAP", expected, observed }); console.log("[" + vp.name + "] " + (metNow ? "met  " : "GAP  ") + id); };
    const observe = (id, value) => { run.observations.push({ id, value }); console.log("[" + vp.name + "] obs  " + id + " = " + JSON.stringify(value).slice(0, 200)); };
    const attempt = async (id, fn) => { try { return await fn(); } catch (e) { check(id + "-step-error", false, { error: squash(String(e.message ?? e)).slice(0, 300) }); return null; } };
    evidence.runs.push(run);

    // ============ A. first run on empty storage
    const sFirst = await snap(page), job1 = await jobIdOf(page);
    const card = page.locator('[aria-label="Getting started"]');
    await attempt("a1", async () => {
      await card.waitFor({ timeout: 15000 });
      const text = squash(await card.innerText()), steps = await card.locator("li").allInnerTexts();
      check("a1-first-run-card", /This project starts empty\. Nothing you see is an example/.test(text) && steps.length === 6, { text: text.slice(0, 160), steps: steps.length });
      await shot(page, vp.name, "01-first-run-card.png", "first run, empty storage: the Getting started card says the project starts empty and nothing is an example");
    });
    const jobRaw0 = JSON.parse(await lsRaw(page, "xray:fencing-job:v2"));
    const scan0 = await scanFor(page, SAMPLE_TEXT);
    check("a2-first-run-stored", jobRaw0.documents.length === 1 && jobRaw0.documents[0].id === "doc-sample" && jobRaw0.documents[0].source === "sample" && jobRaw0.documents[0].name === "No source plan"
      && !Object.keys(sFirst.ls).some((k) => k.startsWith("xray:architect")) && scan0.length === 0,
      { documents: jobRaw0.documents.map((d) => d.id + ":" + d.source), architectKeys: Object.keys(sFirst.ls).filter((k) => k.startsWith("xray:architect")), sampleTextHits: scan0 });
    const text0 = {};
    for (const t of ["Takeoff", "Estimate", "Checks"]) { await tab(page, t); text0[t] = await bodyText(page); if (t === "Takeoff") { check("a3-placeholder-says-sample", /SAMPLE/.test(text0.Takeoff) && /No source plan/.test(text0.Takeoff), { hasSample: /SAMPLE/.test(text0.Takeoff), hasName: /No source plan/.test(text0.Takeoff) }); await shot(page, vp.name, "02-takeoff-placeholder-sample.png", "Takeoff on a first run: the placeholder is labelled SAMPLE and named No source plan"); } }
    const named = [];
    for (const t of TABS) { await tab(page, t); const body = await bodyText(page); for (const c of CATALOGUE) if (body.includes(c)) named.push(t + ":" + c); if (t === "Visualise") observe("visualise-empty-sentence", /No example building is shown as your job/.test(body)); }
    check("a4-six-screens-name-no-catalogue-building", named.length === 0, { named });
    await tab(page, "Drawings");
    const sBeforeReload = await snap(page);
    await reload(page);
    const sAfterReload = await snap(page), dReload = diffStorage(sBeforeReload, sAfterReload);
    check("a5-reload-changes-no-project-record", dReload.same && (await jobIdOf(page)) === job1, { diff: dReload, job: [job1, await jobIdOf(page)] });

    // ============ B. Design > Load demonstration, then edit it
    await openDesign(page);
    const sB0 = await snap(page);
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1800);
    const hdrDemo = await designHeader(page), recDemo = await architectRecord(page, job1), sB1 = await snap(page);
    check("b1a-demo-loaded-with-notice", wallsIn(hdrDemo) === 5 && /Demonstration design loaded/.test(hdrDemo) && /not your PDF/.test(hdrDemo), { header: hdrDemo.slice(0, 220) });
    check("b1b-demo-marker-in-name-and-record", /Design: Courtyard studio \/ demonstration/.test(hdrDemo) && recDemo !== null && /demonstration/i.test(recDemo.json.name), { header: hdrDemo.slice(0, 160), storedName: recDemo?.json.name ?? null });
    await shot(page, vp.name, "03-demo-loaded.png", "Design after Load demonstration: the design is named Courtyard studio / demonstration and the notice says not your PDF");
    const dB = diffStorage(sB0, sB1), strangers = [...dB.added, ...dB.changed, ...dB.removed].filter((k) => !ownedBy(k, job1));
    check("b2-demo-writes-only-this-project", !dB.same && strangers.length === 0 && !dB.changed.includes("ls:xray:fencing-job:v2"), { added: dB.added, changed: dB.changed, removed: dB.removed, notThisProject: strangers });
    const text1 = {};
    for (const t of ["Takeoff", "Estimate", "Checks"]) { await tab(page, t); text1[t] = await bodyText(page); }
    // The Checks screen has a design section (a design check, and an Information requirements panel) that appears once a design is saved: everything above it must be unchanged.
    const upToDesignCheck = (t) => t.slice(0, Math.max(0, t.indexOf("Design model check")));
    const designSection = (t) => t.slice(Math.max(0, t.indexOf("Design model check")), t.indexOf("Design model check") + 230);
    check("b3-demo-adds-nothing-to-takeoff-estimate-or-the-drawing-checks", text0.Takeoff === text1.Takeoff && text0.Estimate === text1.Estimate && upToDesignCheck(text0.Checks) === upToDesignCheck(text1.Checks) && upToDesignCheck(text1.Checks).length > 100,
      { takeoffSame: text0.Takeoff === text1.Takeoff, estimateSame: text0.Estimate === text1.Estimate, checksAboveDesignSectionSame: upToDesignCheck(text0.Checks) === upToDesignCheck(text1.Checks) });
    observe("checks-design-section-after-demo", designSection(text1.Checks));
    gap("g1b-checks-says-the-design-result-is-the-demonstrations", /demonstration|sample/i.test(designSection(text1.Checks)), "the design check the Checks screen shows for a project holding the demonstration says it is the demonstration", { designSection: designSection(text1.Checks) });
    await tab(page, "Checks");
    await shot(page, vp.name, "03b-checks-after-demo.png", "Checks after Load demonstration: the design section reports on the saved design without naming the demonstration");
    await tab(page, "Drawings");
    const cardAfterDemo = (await bodyText(page)).includes("Nothing you see is an example");
    observe("drawings-card-after-demo-still-says-nothing-is-an-example", cardAfterDemo);
    gap("g1-drawings-card-matches-a-project-holding-the-demonstration", !cardAfterDemo, "a project that holds the demonstration design does not tell the person nothing on screen is an example", { cardStillSaysNothingIsAnExample: cardAfterDemo });
    // edit the sample: delete a wall with the Inspector button, then rename the design
    await openDesign(page);
    await attempt("b4", async () => {
      // select the internal wall with a real click on it in the plan (its id is read from the object tree)
      const wallId = await page.locator(".arch-design-tree button", { hasText: /^Wall 5$/ }).first().getAttribute("data-id");
      const wallEl = page.locator('svg.architect-plan path[data-entity-id="' + wallId + '"]').first();
      await wallEl.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      const wb = await wallEl.boundingBox();
      await MAIN(page, "Select").click();
      await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2); await page.waitForTimeout(150);
      await page.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2); await page.waitForTimeout(700);
      await page.getByRole("button", { name: /^Delete selected/ }).first().click(); await page.waitForTimeout(700);
      if (await reviewDialog(page).count()) { await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(700); }
      const h = await designHeader(page);
      check("b4-sample-edited-one-wall-fewer", wallsIn(h) === 4, { header: h.slice(0, 180) });
    });
    let renamed = false;
    await attempt("b5", async () => {
      const ok = await deselect(page);
      assert.ok(ok, "the Design name field did not appear after deselecting");
      const input = page.getByLabel("Design name"); await input.fill("Studio plan A"); await input.blur(); await page.waitForTimeout(900);
      renamed = true;
    });
    const hdrRen = await designHeader(page), recRen = await architectRecord(page, job1);
    check("b5-sample-renamed-in-inspector", renamed && /Design: Studio plan A/.test(hdrRen) && recRen?.json.name === "Studio plan A", { header: hdrRen.slice(0, 160), storedName: recRen?.json.name ?? null });
    await shot(page, vp.name, "04-demo-renamed.png", "the sample after a wall was deleted and the design renamed in the Inspector: the header carries no mention of a demonstration", ".architect-header");
    const markerHits = (await scanFor(page, "demonstration")).filter((k) => ownedBy(k, job1));
    const currentRecordSaysDemo = /demonstration/i.test(recRen?.raw ?? ""), screenSaysDemo = /demonstration/i.test(hdrRen);
    gap("g2-demonstration-marker-survives-a-rename", currentRecordSaysDemo || screenSaysDemo, "after the design is renamed the saved design or the screen still says it began as the demonstration", { currentDesignRecord: currentRecordSaysDemo, designHeader: screenSaysDemo, otherStoredRecordsNamingIt: markerHits.filter((k) => !/xray:architect:v1:/.test(k)) });
    const sB2 = await snap(page), recSample = await architectRecord(page, job1), wallsSample = wallsIn(hdrRen);

    // ============ C. a real project beside it
    const sC0 = sB2;
    const job2 = await newProject(page);
    const sC1 = await snap(page);
    check("c0-second-project-has-its-own-id", Boolean(job2) && job2 !== job1, { job1, job2 });
    await tab(page, "Drawings");
    const cardNew = squash(await card.innerText().catch(() => ""));
    const text2 = {};
    for (const t of ["Takeoff", "Estimate", "Checks"]) { await tab(page, t); text2[t] = await bodyText(page); }
    await openDesign(page);
    const hdrNew = await designHeader(page);
    check("c1-new-project-looks-like-a-first-run", /This project starts empty/.test(cardNew) && wallsIn(hdrNew) === 0 && /Design: Untitled architectural design/.test(hdrNew) && ["Takeoff", "Estimate", "Checks"].every((t) => text2[t] === text0[t]),
      { card: cardNew.slice(0, 80), header: hdrNew.slice(0, 160), sameAsFirstRun: Object.fromEntries(["Takeoff", "Estimate", "Checks"].map((t) => [t, text2[t] === text0[t]])) });
    await shot(page, vp.name, "05-new-project-design.png", "the real project beside it: its Design screen is empty (0 walls, Untitled architectural design)");
    const hitsAfterNew = await scanFor(page, SAMPLE_TEXT + "|Studio plan A"), strangersHit = hitsAfterNew.filter((k) => !ownedBy(k, job1));
    const ownedByJob2 = keysOf(sC1, job2);
    check("c2-new-project-holds-nothing-of-the-sample", strangersHit.length === 0 && !ownedByJob2.some((k) => k.startsWith("ls:xray:architect")), { sampleTextOutsideProject1: strangersHit, architectKeysOfProject2: ownedByJob2.filter((k) => k.startsWith("ls:xray:architect")) });
    const changedOfJob1 = projectDiff(sC0, sC1, job1);
    const shelf = await lsRaw(page, "xray:project-shelf:v1:" + job1);
    let shelfId = null; try { shelfId = JSON.parse(shelf).id ?? JSON.parse(shelf).job?.id ?? null; } catch { /* not parseable */ }
    check("c3-sample-project-records-unchanged-by-creating-another", changedOfJob1.filter((k) => !/project-shelf/.test(k)).length === 0 && shelf !== null, { changedRecordsOfProject1: changedOfJob1, shelfPresent: shelf !== null, shelfId });
    await openLibrary(page);
    const libText = squash(await page.evaluate(() => { const t = document.body.innerText, i = t.indexOf("Find a project"); return t.slice(Math.max(0, i - 50), i + 600); }));
    const listed = [job1, job2].map((id) => libText.includes(id));
    check("c4-library-lists-both-projects", listed.every(Boolean), { listed, library: libText.slice(0, 400) });
    const names = [...libText.matchAll(/New project Revision/g)].length + [...libText.matchAll(/New project Open now/g)].length;
    observe("library-entries-share-the-name-new-project", names >= 2);
    gap("g3-library-tells-the-sample-project-from-the-empty-one", !(names >= 2) && /demonstration|sample/i.test(libText), "the library entry of the project that holds the demonstration says so, or its name differs", { entries: libText.slice(0, 300) });
    await libraryEntry(page, job1).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await shot(page, vp.name, "06-library-two-projects.png", "Project library with the two projects: both are named New project; only the id differs");
    await closeDialogs(page);

    // ============ D. real work in project 2, then Load demonstration over it
    await tab(page, "Drawings");
    await attempt("d1", async () => {
      await openSyntheticDrawing(page, "u13-real-drawing.svg", SVG); await page.waitForTimeout(1500);
      const gone = (await page.locator('[aria-label="Getting started"]').count()) === 0;
      const jobNow = JSON.parse(await lsRaw(page, "xray:fencing-job:v2"));
      check("d1-real-drawing-opened-in-project-2", gone && jobNow.id === job2 && jobNow.documents.some((d) => d.source !== "sample" && d.name === "u13-real-drawing.svg"), { cardGone: gone, documents: jobNow.documents.map((d) => d.name + ":" + d.source) });
    });
    await openDesign(page);
    const wallsBeforeDraw = wallsIn(await designHeader(page));
    await attempt("d2", async () => {
      await drawWall(page, 0.3, 0.5, 0.4);
      const ok = await deselect(page); assert.ok(ok, "Design name field did not appear");
      const input = page.getByLabel("Design name"); await input.fill("My real house plan"); await input.blur(); await page.waitForTimeout(900);
    });
    const hdrReal = await designHeader(page), recReal = await architectRecord(page, job2), sD0 = await snap(page);
    check("d2-real-wall-drawn-and-named", wallsIn(hdrReal) === wallsBeforeDraw + 1 && /Design: My real house plan/.test(hdrReal) && recReal?.json.walls.length === wallsBeforeDraw + 1, { header: hdrReal.slice(0, 160), storedWalls: recReal?.json.walls.length ?? null });
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1200);
    const reviewTxt = await reviewText(page), sDuring = await snap(page), dDuring = diffStorage(sD0, sDuring);
    check("d3a-replace-asks-first", /Replace this design with the labelled demonstration\? Undo will remain available\./.test(reviewTxt) && /Cancel change/.test(reviewTxt) && /Confirm design change/.test(reviewTxt), { review: reviewTxt.slice(0, 240) });
    check("d3b-nothing-written-while-the-review-is-open", dDuring.same, { diff: dDuring });
    await shot(page, vp.name, "07-replace-asks-first.png", "Load demonstration over a real design: the review dialog asks before replacing, nothing stored yet");
    if (await reviewDialog(page).count()) { await page.getByRole("button", { name: "Cancel change" }).click(); await page.waitForTimeout(900); }
    const sD1 = await snap(page), dCancel = diffStorage(sD0, sD1), hdrCancel = await designHeader(page);
    check("d3c-cancel-changes-nothing", dCancel.same && wallsIn(hdrCancel) === wallsBeforeDraw + 1 && /My real house plan/.test(hdrCancel), { diff: dCancel, header: hdrCancel.slice(0, 160) });
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1000);
    if (await reviewDialog(page).count()) { await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(1500); }
    const hdrRepl = await designHeader(page), recRepl = await architectRecord(page, job2);
    check("d4a-confirm-replaces-with-the-labelled-demonstration", wallsIn(hdrRepl) === 5 && /demonstration/i.test(recRepl?.json.name ?? ""), { header: hdrRepl.slice(0, 160), storedName: recRepl?.json.name ?? null });
    await page.getByRole("button", { name: /^Undo/ }).first().click(); await page.waitForTimeout(1500);
    const hdrUndo = await designHeader(page), recUndo = await architectRecord(page, job2);
    check("d4b-undo-restores-the-real-design", wallsIn(hdrUndo) === wallsBeforeDraw + 1 && recUndo?.json.name === "My real house plan" && JSON.stringify(recUndo.json.walls) === JSON.stringify(recReal.json.walls), { header: hdrUndo.slice(0, 160), walls: [recUndo?.json.walls.length ?? null, recReal?.json.walls.length ?? null], sameWalls: recUndo ? JSON.stringify(recUndo.json.walls) === JSON.stringify(recReal.json.walls) : null });
    await shot(page, vp.name, "08-after-undo-real-design.png", "after Confirm then Undo: the real project's own design is back");
    const sD2 = await snap(page), recRealFinal = await architectRecord(page, job2);

    // ============ E. reload; each project byte for byte
    await reload(page);
    const sE1 = await snap(page), dE1 = diffStorage(sD2, sE1);
    check("e1-reload-changes-no-record-of-either-project", dE1.same, { diff: dE1 });
    await openLibrary(page);
    await libraryEntry(page, job1).getByRole("button", { name: "Open", exact: true }).click(); await waitJob(page, job1); await closeDialogs(page);
    const sE2 = await snap(page), recSample2 = await architectRecord(page, job1);
    await openDesign(page);
    const hdrSample2 = await designHeader(page);
    check("e2-sample-project-reopened-byte-for-byte", recSample2?.sha === recSample?.sha && projectDiff(sC1, sE2, job1).filter((k) => !/project-shelf|fencing-job/.test(k)).length === 0 && /Design: Studio plan A/.test(hdrSample2) && wallsIn(hdrSample2) === wallsSample,
      { architectSha: [recSample?.sha.slice(0, 16), recSample2?.sha.slice(0, 16)], changedRecords: projectDiff(sC1, sE2, job1), header: hdrSample2.slice(0, 160) });
    // ============ F. design Backup of the sample project, Restore into the real project
    const download = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Backup", exact: true }).first().click()]).then(([d]) => d);
    const backupPath = join(packageDir, "runs", vp.name, "design-backup-of-the-edited-sample.json");
    mkdirSync(dirname(backupPath), { recursive: true }); await download.saveAs(backupPath);
    const backup = JSON.parse(readFileSync(backupPath, "utf8"));
    check("f0-backup-file-is-the-edited-sample", backup.name === "Studio plan A" && backup.walls.length === wallsSample, { name: backup.name, walls: backup.walls.length });
    await openLibrary(page);
    await libraryEntry(page, job2).getByRole("button", { name: "Open", exact: true }).click(); await waitJob(page, job2); await closeDialogs(page);
    await openDesign(page);
    const sF0 = await snap(page), recF0 = await architectRecord(page, job2);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Restore", exact: true }).first().click()]);
    await chooser.setFiles(backupPath); await page.waitForTimeout(1500);
    const reviewR = await reviewText(page), sFDuring = await snap(page), dFDuring = diffStorage(sF0, sFDuring);
    check("f1a-restore-shows-both-designs-before-replacing", /Review the design backup before replacing the current design/.test(reviewR) && /Studio plan A/.test(reviewR) && reviewR.includes(recF0.json.name), { review: reviewR.slice(0, 300), currentDesign: recF0.json.name });
    check("f1b-nothing-written-while-the-restore-review-is-open", dFDuring.same, { diff: dFDuring });
    await shot(page, vp.name, "09-restore-review.png", "Restore of the sample's design backup into the real project: the review names the backup and the design it would replace");
    await page.getByRole("button", { name: "Cancel change" }).click(); await page.waitForTimeout(900);
    const sF1 = await snap(page), dFCancel = diffStorage(sF0, sF1);
    check("f1c-cancel-changes-nothing", dFCancel.same, { diff: dFCancel });
    // Choosing the SAME file again after a Cancel: the file box is only cleared after a confirmed restore, so the browser sees no change (observed, not asserted).
    const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Restore", exact: true }).first().click()]);
    await chooser2.setFiles(backupPath); await page.waitForTimeout(2000);
    const sameFileAgainShowsReview = (await reviewDialog(page).count()) > 0;
    observe("restore-the-same-file-again-after-cancel-shows-the-review", sameFileAgainShowsReview);
    if (!sameFileAgainShowsReview) {
      const copyPath = join(packageDir, "runs", vp.name, "design-backup-of-the-edited-sample-copy.json");
      copyFileSync(backupPath, copyPath);
      const [chooser3] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Restore", exact: true }).first().click()]);
      await chooser3.setFiles(copyPath); await page.waitForTimeout(1500);
    }
    await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(1500);
    const hdrF2 = await designHeader(page), recF2 = await architectRecord(page, job2), strangerF = (await scanFor(page, "Studio plan A")).filter((k) => !ownedBy(k, job1) && !ownedBy(k, job2));
    check("f2-confirm-puts-the-backup-in-this-project-only", /Design: Studio plan A/.test(hdrF2) && recF2?.json.id === job2 && strangerF.length === 0, { header: hdrF2.slice(0, 160), recordId: recF2?.json.id ?? null, recordsOfOtherProjectsOrGlobal: strangerF });
    await page.getByRole("button", { name: /^Undo/ }).first().click(); await page.waitForTimeout(1500);
    const recF3 = await architectRecord(page, job2);
    check("f3-undo-restores-the-real-design", recF3?.json.name === recF0.json.name && JSON.stringify(recF3.json.walls) === JSON.stringify(recF0.json.walls), { name: recF3?.json.name ?? null, expectedName: recF0.json.name, sameWalls: recF3 ? JSON.stringify(recF3.json.walls) === JSON.stringify(recF0.json.walls) : null });

    // ============ G. delete the sample project
    const sG0 = await snap(page), job2Keys = keysOf(sG0, job2), job1KeysBefore = keysOf(sG0, job1);
    const job1Changed = projectDiff(sC1, sG0, job1).filter((k) => !/project-shelf|fencing-job/.test(k));
    check("f4-nothing-done-in-the-real-project-touched-the-sample-project", job1Changed.length === 0, { changedRecordsOfProject1: job1Changed });
    await openLibrary(page);
    await libraryEntry(page, job1).getByRole("button", { name: "Move to bin" }).click(); await page.waitForTimeout(1200);
    // The registry and the assistant's project tabs are the two records binning a project changes; no project record is touched.
    const REGISTRY_RECORDS = ["ls:xray:projects:v1", "ls:xray:assistant-project-tabs:v1"];
    const sG1 = await snap(page), dBin = diffStorage(sG0, sG1);
    // DERIVED (2026-11-08): binning a project now also adds the record xray:assistant-project-tabs:binned:v1 (B-08, wave 100: the assistant's tab of a binned project is remembered so Restore puts it back); it is allowed here.
    check("g1a-move-to-bin-touches-only-the-registry-and-the-assistant-tabs", dBin.added.every((k) => k === "ls:xray:assistant-project-tabs:binned:v1") && dBin.removed.length === 0 && dBin.changed.every((k) => REGISTRY_RECORDS.includes(k)) && dBin.changed.includes("ls:xray:projects:v1"), { diff: dBin });
    await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Restore", exact: true }).first().click(); await page.waitForTimeout(1500);
    const sG2 = await snap(page), dRestoreBin = diffStorage(sG0, sG2);
    const restoreRest = { added: dRestoreBin.added, removed: dRestoreBin.removed, changed: dRestoreBin.changed.filter((k) => k !== "ls:xray:assistant-project-tabs:v1") };
    check("g1b-restore-from-bin-brings-every-project-record-back-identical", !restoreRest.added.length && !restoreRest.removed.length && !restoreRest.changed.length, { diff: dRestoreBin });
    observe("restore-from-bin-leaves-the-assistant-project-tabs-record-different", dRestoreBin.changed.includes("ls:xray:assistant-project-tabs:v1"));
    await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(800);
    await libraryEntry(page, job1).getByRole("button", { name: "Move to bin" }).click(); await page.waitForTimeout(1200);
    const sGBin2 = await snap(page);
    await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Delete permanently" }).first().click(); await page.waitForTimeout(1000);
    const delText = squash(await page.evaluate(() => { const b = document.body.innerText, i = b.indexOf("This will remove"); return i < 0 ? "" : b.slice(i, i + 260); }));
    const countSaid = Number((delText.match(/remove (\d+) saved records/) ?? [])[1] ?? NaN);
    const sGDuring = await snap(page), dGDuring = diffStorage(sGBin2, sGDuring);
    observe("delete-review-says-records", { said: countSaid, ownedLocalStorageKeys: job1KeysBefore.filter((k) => k.startsWith("ls:")).length, ownedIdbRecords: job1KeysBefore.filter((k) => k.startsWith("idb:")).length });
    check("g2a-delete-review-open-writes-nothing", /This will remove \d+ saved records/.test(delText) && dGDuring.same, { review: delText, diff: dGDuring });
    await shot(page, vp.name, "10-delete-review.png", "Delete permanently of the sample project: the review counts the records and asks for the project name");
    await page.getByLabel("Type the project name to confirm").fill("New project"); await page.waitForTimeout(300);
    // the review's own confirm button comes before the bin entry's button in the page order
    await page.getByRole("button", { name: "Delete permanently" }).first().click(); await page.waitForTimeout(2500);
    const binAfter = squash(await page.evaluate(() => { const t = document.body.innerText, i = t.indexOf("Find a project"); return t.slice(Math.max(0, i - 20), i + 500); }));
    const sG3 = await snap(page), left1 = keysOf(sG3, job1), dDel = diffStorage(sGBin2, sG3);
    const changedOfJob2 = projectDiff(sG0, sG3, job2);
    check("g2b-delete-removes-every-record-of-the-sample-project", left1.length === 0 && job1KeysBefore.length > 0, { recordsOfProject1Before: job1KeysBefore.length, recordsLeft: left1 });
    check("g2c-delete-leaves-the-real-project-byte-for-byte", changedOfJob2.length === 0 && job2Keys.every((k) => hashOf(sG3, k) !== undefined) && (await jobIdOf(page)) === job2, { changedRecordsOfProject2: changedOfJob2, project2Records: job2Keys.length });
    const residue = (await scanFor(page, "Studio plan A|Courtyard|demonstration|" + job1.replace(/[^a-z0-9-]/gi, ""))).filter((k) => !UI_MEMORY.test(k.replace(/^ls:/, "")));
    // The real project's own undo history legitimately holds the designs the person loaded or restored into it (steps D and F): not residue.
    const residueElsewhere = residue.filter((k) => !ownedBy(k, job2));
    observe("records-of-the-real-project-that-still-hold-the-sample-designs-in-their-undo-history", residue.filter((k) => ownedBy(k, job2)).map((k) => k.replace(job2, "<project 2>")));
    gap("g4-nothing-of-the-deleted-sample-is-left-anywhere", residueElsewhere.length === 0, "after Delete permanently no stored record outside the real project names the sample project, its design or the demonstration", { residueElsewhere });
    observe("delete-diff-summary", { removed: dDel.removed.length, changed: dDel.changed, added: dDel.added });
    check("g2d-bin-no-longer-lists-the-sample-project", !binAfter.includes(job1), { bin: binAfter.slice(0, 260) });
    await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(900);
    const libAfter =squash(await page.evaluate(() => { const t = document.body.innerText, i = t.indexOf("Find a project"); return t.slice(Math.max(0, i - 50), i + 500); }));
    check("g3-library-lists-only-the-real-project", libAfter.includes(job2) && !libAfter.includes(job1), { library: libAfter.slice(0, 300) });
    await shot(page, vp.name, "11-after-delete.png", "Project library after the permanent delete: only the real project is left");
    await closeDialogs(page);

    check("z-no-browser-errors", errors.length === 0, { errors: errors.slice(0, 5) });
    evidence.browserErrors.push(...errors.map((m) => vp.name + ": " + clean(m)));
    await context.close();
  }
  evidence.gaps = evidence.runs.map((r) => ({ viewport: r.name, gaps: r.gaps }));
  const failed = evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => r.name + ":" + c.id));
  evidence.failedChecks = failed;
  evidence.counts = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length, gaps: r.gaps.filter((g) => g.status === "GAP").length }));
  finish(evidence, resultPath, failed.length ? "failed checks: " + failed.join(", ") : null);
  console.log(JSON.stringify(evidence.counts));
  if (failed.length) process.exitCode = 1;
} catch (error) {
  finish(evidence, resultPath, error);
  console.error(clean(error instanceof Error ? error.stack : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
