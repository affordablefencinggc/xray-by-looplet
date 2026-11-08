// The four components whose cleanup-only effect breaks when React hides a tree and shows it again (useDesignConfirmation, TakeoffTransferPanel, ProjectPortableArchive, NccLibrary), REAL, in the running app's page,
// on the app's own React, under <Activity>: a real click on Hide, a real click on Show, then what a person does next. Plus the same four under <StrictMode> (what the app does in development) with nothing hidden.
// Headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer events on every button (the file chooser is answered with setFiles; two holds are test controls, named below).
//
//   node hide-show-journey.mjs [http://127.0.0.1:8128/]               green run: every check of every scenario must hold
//   node hide-show-journey.mjs [http://127.0.0.1:8128/] --expect-red  one deliberate break of the fix at a time (restored byte for byte): exactly the matching "fix:" checks must fail, every "ctl:" check must still hold
//
// Checks are named "ctl:" (a control: holds with and without the defect) or "fix:" (what the repair is for). The two holds are test controls, not features: a File.text() that waits until released (so a file read is still under way when
// the tree is hidden), and a SubtleCrypto.digest that waits until released (so an archive export is still under way). Both pass straight through when not holding.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: a viewport name part
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8128/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "hide-show-journey.red.json" : "hide-show-journey.json");
const S = "src/studio/";
const SOURCE_PATHS = [S + "architect/useDesignConfirmation.tsx", S + "TakeoffTransferPanel.tsx", S + "persistence/ProjectPortableArchive.tsx", S + "assistant/NccLibraryPanel.tsx", S + "WorkspaceRails.tsx", S + "BackupRestoreReview.tsx", S + "assistant/AssistantFiles.tsx", S + "assistant/WorkPacketPanel.tsx"];
const BREAKS = [
  { scenarios: ["confirm"], file: S + "architect/useDesignConfirmation.tsx", from: "useEffect(() => () => { pending.current?.(false); setMessage(null); }, []);", to: "useEffect(() => () => { pending.current?.(false); }, []);", what: "useDesignConfirmation: the cleanup answers the question but leaves its dialog open (the original code)", expectFail: ["fix: no dialog is left open after the show", "fix: a question asked after the show is answered yes with Confirm design change"] },
  { scenarios: ["takeoff"], file: S + "TakeoffTransferPanel.tsx", from: "useEffect(() => () => { leave.current(); }, []);", to: "useEffect(() => () => { generation.current++; }, []);", what: "TakeoffTransferPanel: the cleanup only bumps the read ticket (the original code)", expectFail: ["fix: nothing says Reading file... after the show and the release", "fix: the parent's busy flag is false after the show and the release", "fix: Import materials CSV is enabled again", "fix: a CSV picked after the show is read and previewed"] },
  { scenarios: ["archive"], file: S + "persistence/ProjectPortableArchive.tsx", from: "useEffect(() => () => { scope.cancel(); if (flight.current) busyChange.current(false); }, [scope]);", to: "useEffect(() => () => { scope.cancel(); }, [scope]);", what: "ProjectPortableArchive: the cleanup cancels the export and never lowers the busy flag it raised (the original code)", expectFail: ["fix: the parent's busy flag is false after the show and the release", "fix: Export and Import are enabled again", "fix: a new export after the show downloads a .xray file"] },
  { scenarios: ["ncc"], file: S + "assistant/NccLibraryPanel.tsx", from: "    if (preview && released.current === preview.url) setPreview(null);\n", to: "", what: "NccLibrary: the setup does not drop a link whose object URL the hide released (the original behaviour)", expectFail: ["fix: no link on screen points at a released object URL after the show"] },
];

const evidence = makeEvidence({ schema: "xray.hide-show-journey.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PANEL_MODULES = { confirm: "/src/studio/architect/useDesignConfirmation.tsx", takeoff: "/src/studio/TakeoffTransferPanel.tsx", altitude: "/src/studio/construction/altitudeTakeoff.ts", archive: "/src/studio/persistence/ProjectPortableArchive.tsx", ncc: "/src/studio/assistant/NccLibraryPanel.tsx" };
const harnessSource = readFileSync(join(import.meta.dirname, "activity-harness.mjs"), "utf8");

/** A synthetic one-page NCC-style PDF (no real standard text): a section number and a sentence the search can find. */
async function syntheticPdf() {
  const doc = await PDFDocument.create(), font = await doc.embedStandardFont(StandardFonts.Helvetica), page = doc.addPage([420, 300]);
  page.drawText("H1D2 Footings and slabs", { x: 40, y: 240, size: 14, font });
  page.drawText("Synthetic provision for the proof: footings are checked against the site report.", { x: 40, y: 215, size: 9, font });
  return Buffer.from(await doc.save());
}

/** Open the app, then mount the real components in the harness (panels: which ones; wrap: "activity" or "strict"). */
async function start(page, panels, wrap) {
  await page.evaluate(async ({ harnessSource, panels, wrap, modules }) => {
    const urls = performance.getEntriesByType("resource").map((e) => e.name);
    const react = await import(urls.find((u) => /\/node_modules\/\.vite\/deps\/react\.js/.test(u))), dom = await import(urls.find((u) => /\/node_modules\/\.vite\/deps\/react-dom_client\.js/.test(u)));
    const mods = {};
    for (const [key, path] of Object.entries(modules)) mods[key] = await import(path);
    const harness = await import(URL.createObjectURL(new Blob([harnessSource], { type: "text/javascript" })));
    harness.mountHarness({ React: react.default ?? react, createRoot: (dom.default ?? dom).createRoot ?? dom.createRoot, mods, panels, wrap });
  }, { harnessSource, panels, wrap, modules: PANEL_MODULES });
  await page.waitForSelector("#hide-show-harness [data-harness-panel]", { timeout: 120000 });
  await page.waitForTimeout(800);
}
/** The app's own template (header only) plus one synthetic material line, so the import has something to preview. */
const materialsCsv = async (page) => (await page.evaluate(async () => (await import("/src/studio/construction/takeoffTransfer.ts")).materialCsvTemplate())) + "STUD90,Stud 90 mm timber (synthetic),24,each,1,,,,,unit,Synthetic proof line\r\n";
const overlay = (page) => page.locator("#hide-show-harness");
const btn = (page, id) => overlay(page).locator(`[data-harness="${id}"]`);
const flag = async (page, id) => ((await btn(page, id).innerText()).match(/: (true|false)$/) ?? [])[1];
const text = (page) => overlay(page).innerText().then((t) => t.replace(/\s+/g, " "));
/** A press that gives up (returns false) instead of waiting a minute when the control is disabled or covered: that is a result in a red run. */
async function tryPress(page, locator, ms = 4000) {
  try { await locator.scrollIntoViewIfNeeded({ timeout: ms }); await locator.click({ timeout: ms }); await page.waitForTimeout(500); return true; } catch { return false; }
}
async function tryDownload(page, locator, waitMs = 9000) {
  const wait = page.waitForEvent("download", { timeout: waitMs }).catch(() => null);
  const pressed = await tryPress(page, locator);
  const d = pressed ? await wait : (await wait.catch(() => null), null);
  return d ? { name: d.suggestedFilename(), bytes: readFileSync(await d.path()).length } : null;
}
const hold = {
  reads: (page) => page.evaluate(() => { window.__holdReads = true; if (window.__textPatched) return; window.__textPatched = true; const real = File.prototype.text; File.prototype.text = function () { if (!window.__holdReads) return real.call(this); return new Promise((resolve) => { window.__releaseRead = () => resolve(real.call(this)); }); }; }),
  digest: (page) => page.evaluate(() => { window.__holdDigest = true; if (window.__digestPatched) return; window.__digestPatched = true; const real = SubtleCrypto.prototype.digest; window.__held = []; SubtleCrypto.prototype.digest = function (...args) { if (!window.__holdDigest) return real.apply(this, args); return new Promise((resolve, reject) => { window.__held.push(() => real.apply(this, args).then(resolve, reject)); }); }; window.__releaseDigest = () => { window.__holdDigest = false; const held = window.__held; window.__held = []; held.forEach((f) => f()); }; }),
};
const hideShow = async (page, key) => { await press(page, btn(page, `hide-${key}`)); await press(page, btn(page, `show-${key}`)); await page.waitForTimeout(500); };

// ---- scenarios: each builds on a fresh page; "ctl:" checks hold with or without the defect, "fix:" checks are what the repair is for ----
const scenarios = {
  async confirm({ page, vp, check }) {
    await start(page, ["confirm"], "activity");
    const dialog = page.getByRole("dialog", { name: "Review design change" });
    await press(page, btn(page, "ask"));
    check("ctl: the question opens as a dialog with Confirm design change and Cancel change", (await dialog.isVisible()) && (await page.getByRole("button", { name: "Confirm design change" }).isVisible()) && (await page.getByRole("button", { name: "Cancel change" }).isVisible()));
    await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(500);
    check("ctl: pressing Confirm design change answers yes and closes the dialog", /answered yes/.test(await text(page)) && !(await dialog.isVisible()), await text(page));
    await press(page, btn(page, "ask"));
    await shot(page, vp.name, "01-confirm-question-open-before-hide.png", "the real design-change question open (synthetic text), before the tree is hidden", null);
    // The question is a modal dialog, which makes the rest of the page inert: the harness's switch is called from the page, as a router or a tab layer would call it.
    await page.evaluate(() => window.__harnessSet("confirm", "hidden")); await page.waitForTimeout(500);
    await page.evaluate(() => window.__harnessSet("confirm", "visible")); await page.waitForTimeout(900);
    check("ctl: hiding the tree answered the open question no (the caller sees a cancelled change)", /answered no/.test(await text(page)), await text(page));
    await shot(page, vp.name, "02-confirm-after-hide-and-show.png", "the same panel after the tree was hidden and shown again", null);
    check("fix: no dialog is left open after the show", (await dialog.count()) === 0 || !(await dialog.isVisible()), { dialogs: await dialog.count() });
    // Without the repair the dialog is still modal here, so a press on Ask is refused by the page: that is the result.
    const asked = await tryPress(page, btn(page, "ask"));
    const confirmed = asked && (await tryPress(page, page.getByRole("button", { name: "Confirm design change" })));
    check("fix: a question asked after the show is answered yes with Confirm design change", asked && confirmed && /answered yes/.test(await text(page)), { asked, confirmed, text: (await text(page)).slice(0, 160) });
  },

  async takeoff({ page, vp, check }) {
    await start(page, ["takeoff"], "activity");
    await hold.reads(page);
    const csv = await materialsCsv(page);
    const importButton = overlay(page).getByRole("button", { name: "Import materials CSV", exact: true });
    const choose = async () => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press(page, importButton)]);
      await chooser.setFiles({ name: "materials.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); await page.waitForTimeout(500);
    };
    const reading = () => overlay(page).getByText("Reading file" + String.fromCharCode(0x2026)).count();
    await choose();
    check("ctl: a CSV picked shows Reading file... and raises the parent's busy flag", (await reading()) === 1 && (await flag(page, "takeoff-parent-busy")) === "true", { reading: await reading(), busy: await flag(page, "takeoff-parent-busy") });
    await page.evaluate(() => window.__releaseRead()); await page.waitForTimeout(900);
    check("ctl: once read, the preview shows and the parent is still busy until the person applies or cancels", (await overlay(page).getByRole("heading", { name: "Preview material import" }).count()) === 1 && (await flag(page, "takeoff-parent-busy")) === "true");
    await tryPress(page, overlay(page).getByRole("button", { name: "Cancel import" }).last());
    check("ctl: Cancel import closes the preview and lowers the flag", (await overlay(page).getByRole("heading", { name: "Preview material import" }).count()) === 0 && (await flag(page, "takeoff-parent-busy")) === "false");
    // The hide: a read under way.
    await choose();
    await shot(page, vp.name, "03-takeoff-reading-before-hide.png", "the real transfer panel reading a CSV (held), before the tree is hidden", null);
    await hideShow(page, "takeoff");
    await page.evaluate(() => window.__releaseRead()); await page.waitForTimeout(900);
    await shot(page, vp.name, "04-takeoff-after-hide-show-release.png", "the transfer panel after hide, show and the held read finishing", null);
    check("fix: nothing says Reading file... after the show and the release", (await reading()) === 0, { reading: await reading() });
    check("fix: the parent's busy flag is false after the show and the release", (await flag(page, "takeoff-parent-busy")) === "false", await flag(page, "takeoff-parent-busy"));
    check("fix: Import materials CSV is enabled again", await importButton.isEnabled());
    await page.evaluate(() => { window.__holdReads = false; });
    let previewed = false;
    try { await choose(); previewed = (await overlay(page).getByRole("heading", { name: "Preview material import" }).count()) === 1; } catch { previewed = false; }
    check("fix: a CSV picked after the show is read and previewed", previewed);
  },

  async archive({ page, vp, check }) {
    await start(page, ["archive"], "activity");
    let downloads = 0; page.on("download", () => { downloads++; });
    const exportButton = overlay(page).getByRole("button", { name: /Export Portable Archive/ }), importButton = overlay(page).getByRole("button", { name: /Import Archive/ });
    const first = await tryDownload(page, exportButton);
    check("ctl: Export Portable Archive downloads a .xray file and leaves the parent not busy", !!first && /\.xray$/.test(first.name) && first.bytes > 200 && (await flag(page, "archive-parent-busy")) === "false", { first, busy: await flag(page, "archive-parent-busy") });
    await hold.digest(page);
    await tryPress(page, exportButton);
    await page.waitForTimeout(600);
    check("ctl: an export held under way raises the parent's busy flag and says what it is doing", (await flag(page, "archive-parent-busy")) === "true" && /Exporting the archive|Preparing and verifying/.test(await text(page)), { busy: await flag(page, "archive-parent-busy"), text: (await text(page)).slice(0, 200) });
    await shot(page, vp.name, "05-archive-export-under-way-before-hide.png", "the real archive panel with an export held under way, before the tree is hidden", null);
    const before = downloads;
    await hideShow(page, "archive");
    await page.evaluate(() => window.__releaseDigest()); await page.waitForTimeout(1800);
    await shot(page, vp.name, "06-archive-after-hide-show-release.png", "the archive panel after hide, show and the held export finishing (cancelled)", null);
    check("ctl: the export the hide cancelled delivers nothing", downloads === before, { downloads, before });
    check("fix: the parent's busy flag is false after the show and the release", (await flag(page, "archive-parent-busy")) === "false", await flag(page, "archive-parent-busy"));
    check("fix: Export and Import are enabled again", (await exportButton.isEnabled()) && (await importButton.isEnabled()), { exportEnabled: await exportButton.isEnabled(), importEnabled: await importButton.isEnabled() });
    const again = await tryDownload(page, exportButton);
    check("fix: a new export after the show downloads a .xray file", !!again && /\.xray$/.test(again.name) && again.bytes > 200, again);
  },

  async ncc({ page, vp, check }) {
    await start(page, ["ncc"], "activity");
    const pdf = await syntheticPdf();
    await typeInto(page, overlay(page).getByLabel("Document edition and volume"), "2022 synthetic");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press(page, overlay(page).getByRole("button", { name: "Add NCC PDF", exact: true }))]);
    await chooser.setFiles({ name: "synthetic-ncc.pdf", mimeType: "application/pdf", buffer: pdf });
    await overlay(page).getByText(/indexed: \d+ PDF pages/).waitFor({ timeout: 60000 });
    await typeInto(page, overlay(page).getByLabel("Find a topic or section"), "footings"); await overlay(page).getByRole("button", { name: "View original page" }).first().waitFor({ timeout: 30000 });
    const link = () => overlay(page).locator("a", { hasText: /^Open .*PDF page \d+$/ });
    const live = (href) => page.evaluate(async (href) => { try { const r = await fetch(href); const b = await r.blob(); return { ok: r.ok, size: b.size }; } catch (e) { return { ok: false, error: String(e).slice(0, 80) }; } }, href);
    await press(page, overlay(page).getByRole("button", { name: "View original page" }).first());
    const href = (await link().count()) ? await link().first().getAttribute("href") : null;
    const first = href ? await live(href) : null;
    check("ctl: View original page shows a link to a live object URL of the uploaded PDF", !!href && /^blob:/.test(href) && !!first?.ok && first.size > 300, { href: href?.slice(0, 40), first });
    await shot(page, vp.name, "07-ncc-page-link-before-hide.png", "the real NCC library with a synthetic page link open, before the tree is hidden", null);
    await hideShow(page, "ncc");
    const shownHref = (await link().count()) ? await link().first().getAttribute("href") : null;
    const shown = shownHref ? await live(shownHref) : null;
    await shot(page, vp.name, "08-ncc-after-hide-and-show.png", "the NCC library after the tree was hidden and shown again", null);
    const topicAfterShow = await overlay(page).getByLabel("Find a topic or section").inputValue();
    check("fix: no link on screen points at a released object URL after the show", !shownHref || !!shown?.ok, { linkOnScreen: !!shownHref, fetchedOk: shown?.ok, error: shown?.error, topicBoxAfterShow: topicAfterShow });
    // NccLibrary's own topic effect sets the search box back to its initial value when it is shown again (not part of the repair): the person types the topic again.
    if (!topicAfterShow) await typeInto(page, overlay(page).getByLabel("Find a topic or section"), "footings");
    await overlay(page).getByRole("button", { name: "View original page" }).first().waitFor({ timeout: 15000 }).catch(() => {});
    await tryPress(page, overlay(page).getByRole("button", { name: "View original page" }).first());
    const again = (await link().count()) ? await link().first().getAttribute("href") : null;
    const live2 = again ? await live(again) : null;
    check("ctl: viewing the page again after the show gives a live link", !!again && !!live2?.ok, { again: again?.slice(0, 40), live2 });
  },

  // The same four, mounted under StrictMode (development: setup, cleanup, setup at mount), nothing hidden: what a person gets in the development app today.
  async strict({ page, vp, check }) {
    await start(page, ["confirm", "takeoff", "archive", "ncc"], "strict");
    const dialog = page.getByRole("dialog", { name: "Review design change" });
    await press(page, btn(page, "ask"));
    await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(500);
    check("ctl: under StrictMode a design question is answered yes with Confirm design change", /answered yes/.test(await text(page)) && !(await dialog.isVisible()), (await text(page)).slice(0, 120));
    await hold.reads(page); await page.evaluate(() => { window.__holdReads = false; });
    const csv = await materialsCsv(page);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), press(page, overlay(page).getByRole("button", { name: "Import materials CSV", exact: true }))]);
    await chooser.setFiles({ name: "materials.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }); await page.waitForTimeout(900);
    check("ctl: under StrictMode a CSV is read and previewed, and Cancel import lowers the parent's flag", (await overlay(page).getByRole("heading", { name: "Preview material import" }).count()) === 1 && (await tryPress(page, overlay(page).getByRole("button", { name: "Cancel import" }).last())) && (await flag(page, "takeoff-parent-busy")) === "false");
    const exported = await tryDownload(page, overlay(page).getByRole("button", { name: /Export Portable Archive/ }));
    check("ctl: under StrictMode Export Portable Archive downloads a .xray file", !!exported && /\.xray$/.test(exported.name) && exported.bytes > 200 && (await flag(page, "archive-parent-busy")) === "false", exported);
    const pdf = await syntheticPdf();
    await typeInto(page, overlay(page).getByLabel("Document edition and volume"), "2022 synthetic");
    const [pdfChooser] = await Promise.all([page.waitForEvent("filechooser"), press(page, overlay(page).getByRole("button", { name: "Add NCC PDF", exact: true }))]);
    await pdfChooser.setFiles({ name: "synthetic-ncc.pdf", mimeType: "application/pdf", buffer: pdf });
    await overlay(page).getByText(/indexed: \d+ PDF pages/).waitFor({ timeout: 60000 });
    await typeInto(page, overlay(page).getByLabel("Find a topic or section"), "footings"); await overlay(page).getByRole("button", { name: "View original page" }).first().waitFor({ timeout: 30000 });
    await press(page, overlay(page).getByRole("button", { name: "View original page" }).first());
    const href = await overlay(page).locator("a", { hasText: /^Open .*PDF page \d+$/ }).first().getAttribute("href").catch(() => null);
    const ok = href ? await page.evaluate(async (h) => { try { return (await fetch(h)).ok; } catch { return false; } }, href) : false;
    check("ctl: under StrictMode an NCC page link points at a live object URL", !!href && /^blob:/.test(href) && ok, { href: href?.slice(0, 40), ok });
    await shot(page, vp.name, "09-strictmode-four-components-working.png", "the four real components under StrictMode, after their actions (nothing hidden)", null);
  },
};

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), source = bytes.toString("utf8");
  // The sources use CRLF line endings: a break that spans lines is written with the file's own ending.
  const eol = (value) => (source.includes("\r\n") ? value.replaceAll("\n", "\r\n") : value), from = eol(b.from), to = eol(b.to);
  const count = source.split(from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, source.replace(from, () => to)); await sleep(2500); return await body(); }
  finally { writeFileSync(file, bytes); await sleep(2500); if (createHash("sha256").update(readFileSync(file)).digest("hex") !== createHash("sha256").update(bytes).digest("hex")) throw new Error("NOT RESTORED: " + b.file); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        for (const name of Object.keys(scenarios).filter((s) => (!wanted || s === wanted) && (!b || b.scenarios.includes(s)) && (!red || s !== "strict"))) {
          const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await scenarios[name]({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) {
    // Exactly the matching "fix:" checks fail (more may fail because the next step depends on the repaired state, but never a "ctl:" check, and every named one must).
    for (const { b } of cases) for (const vp of runViewports) {
      const mine = evidence.checks.filter((c) => c.run === `${vp.name}/${b.scenarios[0]} (${b.what})`);
      const missing = b.expectFail.filter((n) => !mine.some((c) => c.name === clean(n) && !c.ok));
      const controlsFailed = mine.filter((c) => c.name.startsWith("ctl:") && !c.ok);
      if (missing.length || controlsFailed.length) throw new Error(`${vp.name}/${b.scenarios[0]}: checks that should have failed but held: ${JSON.stringify(missing)}; controls that failed: ${JSON.stringify(controlsFailed.map((c) => c.name))}`);
    }
    if (evidence.browserErrors.length) throw new Error(`${evidence.browserErrors.length} browser errors`);
  } else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught, every control held" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
