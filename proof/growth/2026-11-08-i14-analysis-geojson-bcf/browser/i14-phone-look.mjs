// A copy of i14-reports.mjs that differs only in the viewport (phone 390x844) and the result file name: the global rule asks for a phone look at any UI change. LOOK ONLY: the
// checks are the same ones, the phone is not a size the standing brief gates on.
// I-14 (wk-i13, 2026-11-06): the GeoJSON reference-line export and the BCF 2.1 export list their supported scope and the losses detected for the design on screen, and what each
// report says is held against the downloaded file by a reader that is not the app's: JSON.parse for GeoJSON; a ZIP reader written here from the ZIP format description (end record,
// central directory, local headers, raw inflate) for BCF. The expectations come from the design record the app saved, never from the report code.
//
//   node i14-reports.mjs [base url] [--viewport=desktop|tablet] [--expect-red=<break name>]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { makeEvidence, finish } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openDesignWithDemonstration } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
import { bootPage, launch, MAIN } from "./engine.mjs";
import { sha256, squash, sleep } from "./lib.mjs";

const arg = (name) => (process.argv.find((a) => a.startsWith("--" + name + "=")) ?? "").slice(name.length + 3);
const baseUrl = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:8126/";
const breakName = arg("expect-red") || null, red = breakName !== null;
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const resultPath = join(import.meta.dirname, "i14-reports-phone-look.json");
const selectedViewports = () => [{ name: "phone-390x844", width: 390, height: 844 }];
const TMP = join(repoRoot, "node_modules", ".cache", "w-tmp"); mkdirSync(TMP, { recursive: true });
const GEOJSON_FIXTURE = join(packageDir, "fixtures", "i07-one-line.geojson");
const git = (a) => execFileSync("git", a, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();

// ---------------------------------------------------------------------------------------------- deliberate breaks (one at a time, restored byte for byte)
const BREAKS = {
  "silent-wall-loss": { file: "src/studio/architect/exchangeReports.ts", from: '      entry("walls", p.walls.length, plural(p.walls.length, "wall"), "walls are not written, so a GIS application will not see them"),', to: '      entry("walls", 0, plural(0, "wall"), "walls are not written, so a GIS application will not see them"),',
    expectFail: ["geojson-report-names-each-loss-with-its-count"] },
  "silent-snapshot-loss": { file: "src/studio/architect/exchangeReports.ts", from: '      entry("snapshots", viewpoints,', to: '      entry("snapshots", 0,',
    expectFail: ["bcf-report-names-each-loss-with-its-count", "bcf-notice-names-the-losses"] },
  "bcf-notice-without-losses": { file: "src/studio/architect/BcfIssuesPanel.tsx", from: ' + exchangeLossSummary(bcfReport(project, store.issues)));', to: ');',
    expectFail: ["bcf-notice-names-the-losses"] },
  "geojson-report-not-shown": { file: "src/studio/architect/GeoJsonExchangeControls.tsx", from: '<ExchangeReportDetails title="What GeoJSON export keeps and does not carry" reports={[geoJsonReport(project)]} />', to: '',
    expectFail: ["geojson-report-is-offered-before-export", "geojson-report-names-each-loss-with-its-count", "geojson-report-says-what-it-keeps"] },
};
if (red && !BREAKS[breakName]) { console.error("unknown break; known: " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const def = red ? BREAKS[breakName] : null;
async function served(file) { try { const r = await fetch(new URL("/" + file, baseUrl)); return r.ok ? (await r.text()).replace(/\?t=\d+/g, "") : "HTTP " + r.status; } catch (e) { return "ERR " + e.message; } }
async function waitServed(file, predicate) { for (let i = 0; i < 120; i++) { if (predicate(await served(file))) return; await sleep(250); } throw Error("the dev server did not serve the change to " + file); }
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

// ---------------------------------------------------------------------------------------------- an independent ZIP reader (APPNOTE 4.3: end record, central directory, local header, raw deflate)
function readZip(buf) {
  let end = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw Error("no end of central directory record");
  const count = buf.readUInt16LE(end + 10); let offset = buf.readUInt32LE(end + 16); const files = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw Error("bad central directory entry");
    const method = buf.readUInt16LE(offset + 10), csize = buf.readUInt32LE(offset + 20), nameLen = buf.readUInt16LE(offset + 28), extraLen = buf.readUInt16LE(offset + 30), commentLen = buf.readUInt16LE(offset + 32), local = buf.readUInt32LE(offset + 42);
    const name = buf.toString("utf8", offset + 46, offset + 46 + nameLen);
    const lh = local, lnameLen = buf.readUInt16LE(lh + 26), lextraLen = buf.readUInt16LE(lh + 28), dataStart = lh + 30 + lnameLen + lextraLen;
    const raw = buf.subarray(dataStart, dataStart + csize);
    files[name] = method === 0 ? Buffer.from(raw) : method === 8 ? inflateRawSync(raw) : (() => { throw Error("unsupported method " + method); })();
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

let evidence, failure = null, browser = null, restoreReport = null;
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);
try {
  if (red) await applyBreak();
  evidence = makeEvidence({ schema: "xray.i14.exchange-reports/v1", baseUrl, mode: red ? "red:" + breakName : "green", repoRoot, sourcePaths: ["src"] });
  evidence.observations = []; evidence.defects = []; evidence.files = {};
  evidence.harness = { sha256: sha256(readFileSync(import.meta.filename)) };
  if (red) evidence.break = { name: breakName, ...def };
  browser = await launch();
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await context.newPage();
    try { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 180000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180000 }); await context.close(); break; }
    catch (error) { await context.close().catch(() => {}); if (attempt === 3) throw error; }
  }
  for (const vp of selectedViewports()) {
    const errors = [];
    const check = (id, pass, detail) => { evidence.checks.push({ run: vp.name, id, pass: !!pass, detail: detail === undefined ? null : detail }); if (!pass) console.log(`  CHECK FAILED [${vp.name}] ${id}: ${JSON.stringify(detail)?.slice(0, 500)}`); return !!pass; };
    const observe = (id, text) => evidence.observations.push({ run: vp.name, id, text: squash(typeof text === "string" ? text : JSON.stringify(text)).slice(0, 1500) });
    const shot = async (page, file, kind) => {
      await page.waitForTimeout(300);
      const relative = (red ? "runs-i14-red/" + breakName + "/" : "runs-i14/") + vp.name + "/" + file, path = join(packageDir, relative);
      mkdirSync(dirname(path), { recursive: true });
      const bytes = await page.screenshot({ path, fullPage: false }), size = page.viewportSize();
      if (bytes.readUInt32BE(16) !== size.width || bytes.readUInt32BE(20) !== size.height) throw Error("capture size is not the viewport size");
      evidence.screenshots.push({ kind: kind ?? file, file: relative, viewport: size, bytes: bytes.length, sha256: sha256(bytes) });
    };
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    try {
      await openDesignWithDemonstration(page);
      const storedProject = () => page.evaluate(() => { const key = Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k)); return key ? JSON.parse(localStorage.getItem(key)) : null; });
      const footer = page.locator("footer.arch-exchange");
      // ---- GeoJSON: one reference line comes in through the real import (so the export is offered), then the report is read
      await footer.scrollIntoViewIfNeeded();
      const geo = page.locator("details.arch-geojson-exchange");
      await geo.scrollIntoViewIfNeeded(); await geo.locator("summary").first().click();
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator("label.arch-file-button", { hasText: /Import X-Ray GeoJSON/ }).first().click()]);
      await chooser.setFiles(GEOJSON_FIXTURE);
      await page.getByRole("button", { name: "Confirm design change" }).click();
      await page.waitForTimeout(1200);
      const design = await storedProject();
      const counts = { lines: design.lines.length, walls: design.walls.length, openings: design.openings.length, slabs: design.slabs.length, roofs: design.roofs.length, rooms: design.roomTags.length, dimensions: design.dimensions.length + (design.freeDimensions?.length ?? 0), grids: design.grids.length, curves: (design.polylines?.length ?? 0) + (design.splines?.length ?? 0), circlesArcs: design.circles.length + design.arcs.length };
      observe("saved-design-counts", counts);
      const reportBox = geo.locator('details[data-exchange-report~="geojson"]');
      check("geojson-report-is-offered-before-export", (await reportBox.count()) === 1, { found: await reportBox.count() });
      if (await reportBox.count()) {
        await reportBox.locator("summary").click();
        await reportBox.scrollIntoViewIfNeeded();
        await shot(page, "01-geojson-report.png", "the GeoJSON report before export");
        const read = await reportBox.evaluate((d) => ({ scope: d.querySelector("p")?.innerText ?? "", entries: Object.fromEntries([...d.querySelectorAll("li[data-entry]")].map((li) => [(li.closest("ul")?.hasAttribute("data-lost") ? "lost:" : "kept:") + li.getAttribute("data-entry"), Number(li.getAttribute("data-count"))])) }));
        const lostWant = { walls: counts.walls, openings: counts.openings, slabs: counts.slabs, roofs: counts.roofs, rooms: counts.rooms, dimensions: counts.dimensions, grids: counts.grids };
        if (counts.curves) lostWant.curves = counts.curves; if (counts.circlesArcs) lostWant["circles-arcs"] = counts.circlesArcs;
        const lostGot = Object.fromEntries(Object.entries(read.entries).filter(([k]) => k.startsWith("lost:")).map(([k, v]) => [k.slice(5), v]));
        const wantPresent = Object.fromEntries(Object.entries(lostWant).filter(([, v]) => v > 0));
        check("geojson-report-names-each-loss-with-its-count", JSON.stringify(Object.keys(lostGot).sort()) === JSON.stringify(Object.keys(wantPresent).sort()) && Object.keys(wantPresent).every((k) => lostGot[k] === wantPresent[k]), { onScreen: lostGot, fromSavedDesign: wantPresent });
        check("geojson-report-says-what-it-keeps", read.entries["kept:lines"] === counts.lines && /straight reference lines/.test(read.scope), { kept: read.entries["kept:lines"], scope: read.scope.slice(0, 160) });
        observe("geojson-report-on-screen", read);
      } else {
        // no report on screen: there is nothing to read the counts from, so these two fail too
        check("geojson-report-names-each-loss-with-its-count", false, { reason: "no report is shown, so no loss is named" });
        check("geojson-report-says-what-it-keeps", false, { reason: "no report is shown, so nothing it keeps is stated" });
      }
      // ---- GeoJSON export: the anchor is typed, Export GeoJSON is clicked, the downloaded file is read
      await geo.getByLabel("Anchor longitude (WGS84 degrees)").fill("151.2");
      await geo.getByLabel("Anchor latitude (WGS84 degrees)").fill("-33.86");
      const [download] = await Promise.all([page.waitForEvent("download"), geo.getByRole("button", { name: "Export GeoJSON" }).click()]);
      const geoPath = join(TMP, `i14-${vp.name.slice(0, 3)}.geojson`); await download.saveAs(geoPath);
      const geoText = readFileSync(geoPath, "utf8"), collection = JSON.parse(geoText);
      evidence.files.geojson = { name: download.suggestedFilename(), bytes: geoText.length, sha256: sha256(geoText) };
      check("geojson-file-keeps-the-lines-and-nothing-else", collection.features.length === counts.lines && collection.features.every((f) => f.properties.xrayType === "reference-line" && f.geometry.type === "LineString"), { features: collection.features.length, lines: counts.lines });
      const lostIds = [...design.walls, ...design.slabs, ...design.roofs, ...design.openings].map((e) => e.id);
      check("geojson-file-holds-none-of-what-the-report-calls-lost", lostIds.every((id) => !geoText.includes(id)), { checked: lostIds.length });
      await page.waitForTimeout(800);
      const notice = squash(await footer.locator("p.arch-note").first().innerText().catch(() => ""));
      observe("geojson-export-notice", notice);
      evidence.defects.push({ run: vp.name, id: "geojson-export-notice-lists-no-loss", text: "the notice after Export GeoJSON is: " + notice.slice(0, 200) + " (the hook is in ArchitectCadExchange.tsx, which ticked rows list, so it is recorded, not made)" });
      await shot(page, "02-geojson-after-export.png", "the GeoJSON export notice");

      // ---- BCF: one topic is made like a person, the report is read, Export BCF 2.1 is clicked, the downloaded package is read by the ZIP reader above
      await page.getByRole("button", { name: "BCF issues", exact: true }).click();
      const panel = page.getByRole("region", { name: "BCF issue exchange" });
      await panel.waitFor({ state: "visible", timeout: 60000 });
      await panel.getByRole("checkbox", { name: /wall/i }).first().click();
      await panel.getByRole("textbox", { name: "BCF topic title" }).click(); await page.keyboard.type("BCF review I14", { delay: 1 });
      await panel.getByRole("button", { name: "Create issue" }).click();
      await panel.getByRole("status").filter({ hasText: "Created BCF topic" }).waitFor({ timeout: 30000 });
      await panel.getByRole("textbox", { name: "BCF discussion comment" }).click(); await page.keyboard.type("A synthetic comment", { delay: 1 });
      await panel.getByRole("button", { name: "Add comment" }).click();
      await panel.getByText("A synthetic comment", { exact: true }).waitFor({ timeout: 30000 });
      const bcfBox = panel.locator('details[data-exchange-report~="bcf"]');
      check("bcf-report-is-offered-before-export", (await bcfBox.count()) === 1, { found: await bcfBox.count() });
      if (await bcfBox.count()) {
        await bcfBox.locator("summary").click(); await bcfBox.scrollIntoViewIfNeeded();
        await shot(page, "03-bcf-report.png", "the BCF report before export");
        const read = await bcfBox.evaluate((d) => ({ scope: d.querySelector("p")?.innerText ?? "", entries: Object.fromEntries([...d.querySelectorAll("li[data-entry]")].map((li) => [(li.closest("ul")?.hasAttribute("data-lost") ? "lost:" : "kept:") + li.getAttribute("data-entry"), Number(li.getAttribute("data-count"))])) }));
        observe("bcf-report-on-screen", read);
        const [bcfDownload] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Export BCF 2.1" }).click()]);
        const bcfPath = join(TMP, `i14-${vp.name.slice(0, 3)}.bcf`); await bcfDownload.saveAs(bcfPath);
        const bytes = readFileSync(bcfPath), files = readZip(bytes), names = Object.keys(files);
        evidence.files.bcf = { name: bcfDownload.suggestedFilename(), bytes: bytes.length, sha256: sha256(bytes), entries: names };
        const topics = names.filter((n) => /\/markup\.bcf$/.test(n)).length, comments = names.filter((n) => /\/markup\.bcf$/.test(n)).reduce((n, name) => n + (files[name].toString("utf8").match(/<Comment /g) ?? []).length, 0);
        const viewpointFiles = names.filter((n) => /\.bcfv$/.test(n)), guids = new Set(viewpointFiles.flatMap((n) => [...files[n].toString("utf8").matchAll(/IfcGuid="([^"]+)"/g)].map((m) => m[1])));
        const pictures = names.filter((n) => /\.(png|jpe?g|webp)$/i.test(n));
        check("bcf-report-says-what-it-keeps", read.entries["kept:topics"] === topics && read.entries["kept:comments"] === comments && read.entries["kept:parts"] === guids.size && read.entries["kept:viewpoints"] === viewpointFiles.length, { onScreen: read.entries, inPackage: { topics, comments, parts: guids.size, viewpoints: viewpointFiles.length } });
        check("bcf-report-names-each-loss-with-its-count", read.entries["lost:snapshots"] === viewpointFiles.length && pictures.length === 0 && !("lost:stale-parts" in read.entries), { onScreen: read.entries, picturesInPackage: pictures.length, viewpoints: viewpointFiles.length });
        const bcfNotice = squash(await panel.getByRole("status").filter({ hasText: /Exported a BCF 2\.1 package/ }).first().innerText());
        observe("bcf-export-notice", bcfNotice);
        check("bcf-notice-names-the-losses", /does not carry: .*snapshot picture/.test(bcfNotice), { notice: bcfNotice });
        await shot(page, "04-bcf-after-export.png", "the BCF export notice");
      }
    } catch (error) { check("journey-completed-" + vp.name, false, String(error.stack ?? error).slice(0, 800)); }
    await context.close();
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + e));
    check("zero-browser-errors", errors.length === 0, errors.slice(0, 5));
    step(`${vp.name} done`);
  }
} catch (error) { failure = error; console.error(error); }
finally {
  await browser?.close().catch(() => {});
  if (red) restoreReport = await restoreBreak().catch((e) => ({ error: String(e) }));
}
const failed = evidence?.checks.filter((c) => !c.pass) ?? [];
if (evidence) {
  if (red) {
    evidence.restore = restoreReport;
    const failedIds = [...new Set(failed.map((c) => c.id))].sort(), want = [...def.expectFail].sort();
    evidence.redVerdict = { failedChecks: failedIds, expected: want, exactlyTheExpectedChecksFailed: JSON.stringify(failedIds) === JSON.stringify(want), restoredByteForByte: restoreReport?.identical === true && restoreReport?.srcClean === true };
  } else evidence.source.finalChanges = git(["status", "--porcelain", "--", "src"]);
  evidence.summary = { checks: evidence.checks.length, passed: evidence.checks.length - failed.length, failed: failed.map((c) => c.run + ":" + c.id) };
  const ok = red ? evidence.redVerdict.exactlyTheExpectedChecksFailed && evidence.redVerdict.restoredByteForByte : !failed.length && !failure;
  finish(evidence, resultPath, ok ? null : (failure ?? new Error(red ? "the red run did not fail exactly the expected checks, or the source was not restored" : failed.length + " checks failed")));
  console.log(`${evidence.summary.passed}/${evidence.summary.checks} checks passed; result ${evidence.result}; ${resultPath}`);
  if (red) console.log(JSON.stringify(evidence.redVerdict));
  process.exit(ok ? 0 : 1);
}
process.exit(1);
