// I-13 (wk-i13, 2026-11-06): an invalid or cancelled import leaves the current project byte for byte unchanged, for every import path the register sentence covers
// that an earlier package had not held against EVERY stored record. Headless Chromium at desktop 1280x800 and tablet 834x1112, real pointer events, every file
// chosen through a real file chooser by path. For each case the SHA-256 of every IndexedDB record of every database and of every localStorage record is taken before,
// right after the outcome (and after the review was cancelled), and again after the next tab click.
//
//   node i13-imports.mjs [base url] [--viewport=desktop|tablet] [--group=design,...] [--only=id,id] [--expect-red=<break name>]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { makeEvidence, finish, selectedViewports, viewportFilter, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openDesignWithDemonstration, storedDesign } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
import { bootPage, launch, runCase, standardChecks, MAIN, timedTabClick, RAW } from "./engine.mjs";
import { snapshotStorage, diffSnapshots, projectState, sha256, sleep, squash } from "./lib.mjs";
import { GROUPS } from "./groups.mjs";
import { BREAKS } from "./i13-breaks.mjs";
import { smallPng, smallSvg } from "../../2026-11-05-z09-rest-of-limits/browser/z09-rest-files.mjs";

const arg = (name) => (process.argv.find((a) => a.startsWith("--" + name + "=")) ?? "").slice(name.length + 3);
const baseUrl = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:8126/";
const breakName = arg("expect-red") || null;
const red = breakName !== null;
if (red && !BREAKS[breakName]) { console.error("unknown break: " + breakName + " (known: " + Object.keys(BREAKS).join(", ") + ")"); process.exit(2); }
const def = red ? BREAKS[breakName] : null;
const onlyIds = red ? def.only : arg("only").split(",").filter(Boolean);
const wantedGroups = red ? def.groups : arg("group").split(",").filter(Boolean);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `i13-imports${red ? "-red-" + breakName : ""}${arg("tag") ? "-" + arg("tag") : ""}${wantedGroups.length ? "-" + wantedGroups.join("+") : ""}${vpSuffix}.json`);
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();

// Previously stored data, made once: a small SVG drawing and a small PNG photo (synthetic, from the Z-09 file builders).
const tmpDir = join(repoRoot, "node_modules", ".cache", "w-tmp"); mkdirSync(tmpDir, { recursive: true });
const STORED = { svg: join(tmpDir, "i13-already-stored.svg"), png: join(tmpDir, "i13-already-stored.png") };
writeFileSync(STORED.svg, smallSvg("I13 already stored drawing")); writeFileSync(STORED.png, smallPng().bytes);

let evidence, failure = null, browser = null, restoreReport = null;
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);
const want = (id) => !onlyIds.length || onlyIds.includes(id);
// ---- a deliberate break: one edit, applied once the dev server serves it, restored byte for byte afterwards
async function served(file) { try { const r = await fetch(new URL("/" + file, baseUrl)); return r.ok ? (await r.text()).replace(/\?t=\d+/g, "") : "HTTP " + r.status; } catch (e) { return "ERR " + e.message; } }
async function waitServed(file, predicate) { for (let i = 0; i < 160; i++) { if (predicate(await served(file))) return; await sleep(250); } throw Error("the dev server did not serve the change to " + file); }
let handle = null;
async function applyBreak() {
  const abs = join(repoRoot, def.file), original = readFileSync(abs), text = original.toString("utf8");
  if (text.split(def.from).length !== 2) throw Error("break anchor must appear exactly once in " + def.file);
  handle = { abs, original, blob: git(["hash-object", def.file]), before: await served(def.file) };
  writeFileSync(abs, text.replace(def.from, () => def.to));
  await waitServed(def.file, (t) => t !== handle.before);
}
async function restoreBreak() {
  if (!handle) return null;
  writeFileSync(handle.abs, handle.original);
  await waitServed(def.file, (t) => t === handle.before);
  const after = git(["hash-object", def.file]), srcChanges = git(["status", "--porcelain", "--", "src"]);
  return { file: def.file, blobBefore: handle.blob, blobAfter: after, identical: after === handle.blob, srcClean: srcChanges === "", srcChanges };
}
try {
  if (red) await applyBreak();
  evidence = makeEvidence({ schema: "xray.i13.imports-unchanged/v1", baseUrl, mode: red ? "red:" + breakName : "green", repoRoot,
    sourcePaths: ["src"] });
  evidence.cases = []; evidence.observations = []; evidence.defects = []; evidence.wording = [];
  evidence.harness = { sha256: sha256(readFileSync(import.meta.filename)), groups: sha256(readFileSync(join(import.meta.dirname, "groups.mjs"))), engine: sha256(readFileSync(join(import.meta.dirname, "engine.mjs"))) };
  const shotFn = (vpName) => async (page, file, kind) => {
    await page.waitForTimeout(300);
    const relative = (red ? "runs-red/" + breakName + "/" : "runs/") + vpName + "/" + file, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
    if (bytes.readUInt32BE(16) !== vp.width || bytes.readUInt32BE(20) !== vp.height) throw Error("capture size is not the viewport size");
    evidence.screenshots.push({ kind: kind ?? file, file: relative, viewport: vp, bytes: bytes.length, sha256: sha256(bytes) });
  };
  browser = await launch();
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { chromium } = await import("playwright");
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await context.newPage();
    try { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 180000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180000 }); await context.close(); break; }
    catch (error) { await context.close().catch(() => {}); if (attempt === 3) throw error; step("warm-up " + attempt + " failed"); void chromium; }
  }

  for (const vp of selectedViewports()) {
    const errors = [];
    const check = (id, pass, detail) => { evidence.checks.push({ run: vp.name, id, pass: !!pass, detail: detail === undefined ? null : detail }); if (!pass) console.log(`  CHECK FAILED [${vp.name}] ${id}: ${JSON.stringify(detail)?.slice(0, 500)}`); return !!pass; };
    const observe = (id, text) => evidence.observations.push({ run: vp.name, id, text: squash(typeof text === "string" ? text : JSON.stringify(text)).slice(0, 1200) });
    const shot = shotFn(vp.name);
    const env = {
      vp, baseUrl, check, observe, shot, step, errors, evidence, packageDir, repoRoot, red, breakName,
      want, record: (id, found) => evidence.cases.push({ run: vp.name, id, ...found }),
      async freshContext({ design = false, drawing = false, photo = false } = {}) {
        const { context, page } = await bootPage(browser, vp, baseUrl, errors);
        page.on("crash", () => check("no-page-crash-" + Date.now(), false, "the page crashed"));
        // previous data already stored, put there through the real choosers: a small SVG drawing and a small PNG photo
        if (drawing || photo) {
          const [drawChooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]);
          await drawChooser.setFiles(STORED.svg);
          await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.job.documents.some((d) => d.source !== "sample") && s.activePlanBinary !== null; }, null, { timeout: 60000 });
        }
        if (photo) {
          await MAIN(page, "Checks").click(); await page.waitForTimeout(700);
          await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
          const section = page.locator("section.photo-evidence-panel"); await section.waitFor();
          const [photoChooser] = await Promise.all([page.waitForEvent("filechooser"), section.getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]);
          await photoChooser.setFiles(STORED.png);
          await section.locator("article.photo-evidence-card").first().waitFor({ timeout: 30000 });
        }
        if (design) await openDesignWithDemonstration(page);
        await page.waitForTimeout(1500);
        // control: nothing stored changes by itself while the page is idle (so a changed record later is the file's doing)
        const first = await snapshotStorage(page); await page.waitForTimeout(3000); const second = await snapshotStorage(page);
        const idle = diffSnapshots(first, second);
        const ignoreLs = idle.changed.concat(idle.added, idle.removed).filter((k) => k.startsWith("ls:")).map((k) => k.slice(3));
        check("control-" + (design ? "design-" : "") + "idle-storage-quiescent", !idle.changed.concat(idle.added, idle.removed).some((k) => k.startsWith("idb:")) && ignoreLs.length === 0, { idle, ignoreLs });
        return { context, page, ignoreLs, jobId: (await projectState(page)).jobId };
      },
      async run(ctx, c, expect) {
        const r = await runCase(ctx, c, { shot: (page, file, kind) => shot(page, file, kind), step });
        const found = { id: c.id, label: c.label, expect, settled: r.settled, ms: r.ms, said: squash(r.seen.text ?? "").slice(0, 400), review: r.reviewSeen ? squash(r.reviewSeen.text ?? "").slice(0, 600) : null, tabMs: r.tabMs,
          storage: r.storage, project: { before: { revision: r.stateBefore.revision, documents: r.stateBefore.documents, photos: r.stateBefore.photos }, after: { revision: r.stateLate.revision, documents: r.stateLate.documents, photos: r.stateLate.photos } } };
        evidence.cases.push({ run: vp.name, ...found });
        standardChecks(check, r, expect, (id, pass, detail) => { evidence.wording.push({ run: vp.name, id, pass: !!pass, detail: detail ?? null }); if (!pass) console.log(`  WORDING [${vp.name}] ${id}: ${JSON.stringify(detail)?.slice(0, 300)}`); });
        step(`${vp.name} ${c.id}: ${expect}, ${r.ms} ms, storage same ${r.storage.diffOutcome.same && r.storage.diffLate.same}: ${squash(r.seen.text ?? "").slice(0, 100)}`);
        return r;
      },
    };
    for (const [name, group] of Object.entries(GROUPS)) {
      if (wantedGroups.length && !wantedGroups.includes(name)) continue;
      step(`${vp.name}: group ${name}`);
      try { await group(env); }
      catch (error) { check("group-" + name + "-completed", false, String(error.stack ?? error).slice(0, 700)); }
    }
    // every page error and console error seen in this viewport's pages (the one 'Failed to load resource' line the app's session call makes is filtered by watchErrors)
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + e));
    check("zero-browser-errors", errors.length === 0, errors.slice(0, 5));
  }
  if (!red) evidence.source.finalChanges = git(["status", "--porcelain", "--", "src"]);
} catch (error) { failure = error; console.error(error); }
finally {
  await browser?.close().catch(() => {});
  if (red) restoreReport = await restoreBreak().catch((e) => ({ error: String(e) }));
}
const failed = evidence?.checks.filter((c) => !c.pass) ?? [];
let ok = !failure && !failed.length;
if (evidence) {
  evidence.summary = { checks: evidence.checks.length, passed: evidence.checks.length - failed.length, failed: failed.map((c) => c.run + ":" + c.id) };
  if (red) {
    evidence.break = { name: breakName, file: def.file, from: def.from, to: def.to, groups: def.groups, only: def.only, expectFail: def.expectFail };
    evidence.restore = restoreReport;
    const runs = [...new Set(evidence.checks.map((c) => c.run))];
    const perRun = Object.fromEntries(runs.map((r) => [r, [...new Set(failed.filter((c) => c.run === r).map((c) => c.id))].sort()]));
    const want = [...def.expectFail].sort();
    evidence.redVerdict = { failedPerRun: perRun, expected: want, exactlyTheExpectedChecksFailedAtEverySize: runs.length > 0 && runs.every((r) => JSON.stringify(perRun[r]) === JSON.stringify(want)), restoredByteForByte: restoreReport?.identical === true && restoreReport?.srcClean === true };
    ok = evidence.redVerdict.exactlyTheExpectedChecksFailedAtEverySize && evidence.redVerdict.restoredByteForByte && !failure;
  }
  finish(evidence, resultPath, ok ? null : (failure ?? new Error(red ? "the red run did not fail exactly the expected checks, or the source was not restored" : failed.length + " checks failed")));
}
console.log(`${evidence?.summary?.passed}/${evidence?.summary?.checks} checks passed; result ${evidence?.result}; ${resultPath}`);
if (red && evidence) console.log(JSON.stringify(evidence.redVerdict));
process.exit(ok ? 0 : 1);
