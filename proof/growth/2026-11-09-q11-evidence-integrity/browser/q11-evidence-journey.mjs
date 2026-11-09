// Q-11 "Evidence integrity and reproducibility": "Hashes bind source, app build, fixture and result." The in-app side, with real clicks and real downloads:
//   the evidence manifest names the source drawing by SHA-256 (checked against the SHA-256 of the file the harness itself gave the app), the export list records the SHA-256 and size of the EXACT bytes
//   downloaded (checked against hashes computed here from the downloaded files), the list survives a reload byte for byte, an export made before the project moved on reads "out of date" while the newest reads
//   current, and a second source drawing changes what the next manifest binds. Whether the manifest also names the app BUILD is recorded as an observation (it does not).
//   node q11-evidence-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone] [--expect-commit=<40 hex: the commit the dev server was started from>]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, makeEvidence, openDrawing, repoRootOf, SYNTHETIC_SVG, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const expectCommit = args.find((a) => a.startsWith("--expect-commit="))?.slice(16); // the commit the dev server was started from (the About page must name it)
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag), exportDir = join(packageDir, "exports", tag);
mkdirSync(shotDir, { recursive: true }); mkdirSync(exportDir, { recursive: true });
const sha = (b) => createHash("sha256").update(b).digest("hex");
const PDF_REL = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const PDF = readFileSync(join(repoRoot, PDF_REL)), PDF_NAME = "Synthetic-Printed-Scale-Plan.pdf", SVG = Buffer.from(SYNTHETIC_SVG), SVG_NAME = "viewpoint-source.svg";

const log = (page) => page.locator('section[aria-label="Exports from this project"]');
const rows = (page) => log(page).locator("li").evaluateAll((els) => els.map((e) => ({ kind: e.querySelector("strong")?.innerText ?? "", sha: e.querySelector("code:nth-of-type(2)")?.innerText ?? "", state: e.getAttribute("data-export-state"), text: e.innerText.replace(/\s+/g, " ") })));
const storedLog = (page) => page.evaluate(() => { const k = Object.keys(localStorage).filter((x) => x.startsWith("xray:export-log:v1:")); return k.length === 1 ? { key: k[0], raw: localStorage.getItem(k[0]), parsed: JSON.parse(localStorage.getItem(k[0])) } : { keys: k.length }; });
const openEvidence = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.waitForTimeout(900);
  await page.getByRole("button", { name: /Export current manifest/ }).waitFor({ timeout: 30000 }); await page.waitForTimeout(500);
};
async function downloadManifest(page, label) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: /Export current manifest/ }).click()]);
  const path = join(exportDir, `${label}-${dl.suggestedFilename()}`); await dl.saveAs(path); await page.waitForTimeout(1200);
  const bytes = readFileSync(path); return { bytes, filename: dl.suggestedFilename(), path, json: JSON.parse(bytes.toString("utf8")) };
}
const reloadApp = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const row = { viewport: walk.name, stage, id, pass: !!pass, detail };
    if (lookOnly) { evidence.observations.push(row); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push(row); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${says}`); };
// A viewport capture with the export list scrolled into view (an element capture lets the sticky bottom bar cover the rows).
async function listShot(page, evidence, walk, name) {
  await log(page).locator("li").last().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await shot(page, evidence, walk, name, null);
}
async function shot(page, evidence, walk, name, locator) {
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file);
  const bytes = locator ? await locator.screenshot({ path }) : await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const docsOf = (manifest) => (manifest.json.job?.documents ?? []);

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    // ---------------------------------------------------------------- S0 a source drawing goes in; its hash is computed here, from the bytes given to the app
    await openDrawing(page, PDF_NAME, "application/pdf", PDF, 3500);
    const wantPdf = sha(PDF);

    // ---------------------------------------------------------------- S1 the manifest binds the source by SHA-256
    await openEvidence(page);
    const m1 = await downloadManifest(page, "S1");
    const doc1 = docsOf(m1).find((d) => d.name === PDF_NAME);
    record("S1", "the-manifest-is-a-manifest", m1.json.schema === "xray-evidence-manifest/v1" && m1.json.product === "xray-by-looplet" && m1.filename === "xray-evidence.json", `schema ${m1.json.schema}, product ${m1.json.product}, file ${m1.filename}, ${m1.bytes.length} bytes`);
    record("S1", "the-manifest-names-the-source-by-the-sha256-of-the-file-given", !!doc1 && doc1.sha256 === wantPdf, `manifest says ${String(doc1?.sha256).slice(0, 16)}; the harness hashed the PDF it gave the app: ${wantPdf.slice(0, 16)}`);
    const text1 = m1.bytes.toString("utf8");
    const buildLike = [...text1.matchAll(/"([^"]*(?:commit|build|version)[^"]*)"\s*:/gi)].map((m) => m[1]);
    observe(evidence, walk, "S1", "the-manifest-carries-no-app-build-identity", { keys: Object.keys(m1.json), buildLikeKeys: buildLike, hex40: [...text1.matchAll(/\b[0-9a-f]{40}\b/g)].length }, `the manifest's top-level keys are ${Object.keys(m1.json).join(", ")}; keys that look like a build, commit or version: ${buildLike.length ? buildLike.join(", ") : "none"}; 40-hex strings in the file: ${[...text1.matchAll(/\b[0-9a-f]{40}\b/g)].length}`);

    // ---------------------------------------------------------------- S2 the export list records the exact bytes
    const s2 = await storedLog(page), entry1 = s2.parsed?.entries?.[0];
    record("S2", "the-log-holds-one-entry-for-the-manifest", s2.parsed?.entries?.length === 1 && entry1?.kind === "evidence-manifest" && entry1?.filename === "xray-evidence.json", `entries ${s2.parsed?.entries?.length}, kind ${entry1?.kind}, file ${entry1?.filename}`);
    record("S2", "the-recorded-sha256-is-the-sha256-of-the-downloaded-bytes", entry1?.sha256 === sha(m1.bytes), `recorded ${String(entry1?.sha256).slice(0, 16)}; the harness hashed the downloaded file: ${sha(m1.bytes).slice(0, 16)}`);
    record("S2", "the-recorded-size-is-the-size-of-the-downloaded-bytes", entry1?.bytes === m1.bytes.length, `recorded ${entry1?.bytes} bytes; the file is ${m1.bytes.length}`);
    let list = await rows(page);
    record("S2", "the-page-shows-that-hash-and-says-current", list.length === 1 && list[0].sha === sha(m1.bytes).slice(0, 12) && list[0].state === "current", `the page lists "${list[0]?.kind}" ${list[0]?.sha}, state ${list[0]?.state}`);
    await listShot(page, evidence, walk, "S2-export-list");

    // ---------------------------------------------------------------- S3 a reload: the list and the stored record are the same bytes
    await reloadApp(page); await openEvidence(page);
    const s3 = await storedLog(page); list = await rows(page);
    record("S3", "after-a-reload-the-stored-record-is-byte-for-byte-the-same", s3.raw === s2.raw, `${s3.raw?.length} characters before and after`);
    record("S3", "after-a-reload-the-page-lists-the-same-hash", list.length === 1 && list[0].sha === sha(m1.bytes).slice(0, 12), `the page lists ${list[0]?.sha}`);

    // ---------------------------------------------------------------- S4 a second export of the same project: a different file, its own hash, newest first
    const m2 = await downloadManifest(page, "S4");
    const s4 = await storedLog(page), e4 = s4.parsed?.entries ?? [];
    const sameButTime = JSON.stringify({ ...m1.json, exportedAt: 0 }) === JSON.stringify({ ...m2.json, exportedAt: 0 });
    record("S4", "the-second-manifest-has-its-own-recorded-hash", e4.length === 2 && e4[0].sha256 === sha(m2.bytes) && e4[1].sha256 === sha(m1.bytes) && sha(m1.bytes) !== sha(m2.bytes), `newest ${String(e4[0]?.sha256).slice(0, 12)} = hash of the second file ${sha(m2.bytes).slice(0, 12)}; the first entry still ${String(e4[1]?.sha256).slice(0, 12)}`);
    observe(evidence, walk, "S4", "two-exports-of-one-state-differ-only-in-their-time", { sameExceptExportedAt: sameButTime, exportedAt: [m1.json.exportedAt, m2.json.exportedAt] }, `the two manifests ${sameButTime ? "are equal except for exportedAt" : "differ in more than exportedAt"} (${m1.json.exportedAt} and ${m2.json.exportedAt}); so a manifest's hash binds the moment it was made as well as the state`);

    // ---------------------------------------------------------------- S5 the project moves on: a second source drawing; the next manifest binds both; earlier entries read out of date
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1200);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: SVG_NAME, mimeType: "image/svg+xml", buffer: SVG }); await page.waitForTimeout(3500);
    await openEvidence(page);
    list = await rows(page);
    record("S5", "after-the-project-moved-on-the-earlier-exports-read-out-of-date", list.length === 2 && list.every((r) => r.state === "out-of-date"), `states: ${list.map((r) => r.state).join(", ")}`);
    const m3 = await downloadManifest(page, "S5");
    const docs3 = docsOf(m3), d3a = docs3.find((d) => d.name === PDF_NAME), d3b = docs3.find((d) => d.name === SVG_NAME);
    record("S5", "the-new-manifest-binds-both-sources-by-sha256", !!d3a && !!d3b && d3a.sha256 === wantPdf && d3b.sha256 === sha(SVG), `PDF ${String(d3a?.sha256).slice(0, 12)} (harness ${wantPdf.slice(0, 12)}), SVG ${String(d3b?.sha256).slice(0, 12)} (harness ${sha(SVG).slice(0, 12)})`);
    const s5 = await storedLog(page), e5 = s5.parsed?.entries ?? [];
    record("S5", "the-newest-entry-is-current-and-the-earlier-two-are-unchanged", e5.length === 3 && e5[0].sha256 === sha(m3.bytes) && e5[1].sha256 === sha(m2.bytes) && e5[2].sha256 === sha(m1.bytes), `entry hashes ${e5.map((e) => String(e.sha256).slice(0, 8)).join(", ")}`);
    list = await rows(page);
    record("S5", "the-page-says-current-for-the-newest-only", list.length === 3 && list[0].state === "current" && list[1].state === "out-of-date" && list[2].state === "out-of-date", `states: ${list.map((r) => r.state).join(", ")}`);
    await listShot(page, evidence, walk, "S5-three-exports");

    // ---------------------------------------------------------------- S6 a file that was changed after it was downloaded no longer matches its recorded hash (the app has no verify control; the log is the stamp)
    const flipped = Buffer.from(m1.bytes); flipped[Math.floor(flipped.length / 2)] ^= 0x01;
    record("S6", "one-changed-byte-in-the-first-manifest-no-longer-matches-the-log", sha(flipped) !== e5[2].sha256 && sha(m1.bytes) === e5[2].sha256, `changed file ${sha(flipped).slice(0, 12)} against recorded ${String(e5[2].sha256).slice(0, 12)}; the original file matches`);
    const bodyText = await page.evaluate(() => document.body.innerText);
    observe(evidence, walk, "S6", "the-app-has-no-control-to-verify-a-file-against-the-log", { mentionsVerifyFile: /verify (?:a|this) file|check (?:a|this) file against/i.test(bodyText) }, `Evidence & exports lists the hashes; it offers no control to check a file against them (${/verify (?:a|this) file|check (?:a|this) file against/i.test(bodyText) ? "words found" : "no such words on the page"})`);
    // ---------------------------------------------------------------- S7 the app states which source it was built from (Settings > About this build); the exported manifest does not carry it
    await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(900);
    await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "About this build", exact: true }).click(); await page.waitForTimeout(900);
    const aboutCopy = (await page.locator('[data-testid="about-this-copy"]').innerText()).replace(/\s+/g, " "), aboutKnown = await page.locator('[data-testid="about-this-copy"]').getAttribute("data-source-known");
    const aboutFull = await page.locator('[data-testid="about-this-copy-full"]').innerText().then((t) => t.replace(/\s+/g, " ")).catch(() => "");
    const aboutCommit = (/\b([0-9a-f]{40})\b/.exec(aboutFull) ?? [])[1];
    record("S7", "the-about-page-names-the-commit-this-copy-was-built-from", aboutKnown === "true" && !!aboutCommit && (!expectCommit || aboutCommit === expectCommit), `says "${aboutCopy.slice(0, 120)}"; full line "${aboutFull.slice(0, 80)}"; ${expectCommit ? "the commit the server was started from is " + expectCommit.slice(0, 12) : "no commit given to compare"}`);
    const allManifestText = [m1, m2, m3].map((m) => m.bytes.toString("utf8")).join("\n");
    observe(evidence, walk, "S7", "the-build-commit-is-in-the-app-but-not-in-the-manifest", { aboutCommit: aboutCommit ?? null, commitAppearsInAnyDownloadedManifest: !!aboutCommit && allManifestText.includes(aboutCommit), shortCommitAppears: !!aboutCommit && allManifestText.includes(aboutCommit.slice(0, 12)) }, `the About page names commit ${String(aboutCommit).slice(0, 12)}; that commit ${aboutCommit && allManifestText.includes(aboutCommit.slice(0, 12)) ? "DOES" : "does not"} appear in any of the three manifests downloaded in this walk, so a manifest alone does not say which build made it`);
    await shot(page, evidence, walk, "S7-about-this-build", page.locator(".settings-content"));
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.q11-evidence/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/exportLog.ts", "src/studio/ExportLogPanel.tsx", "src/studio/Studio.tsx", "src/studio/sourceIdentityLabel.ts", "src/studio/AboutBuildSection.tsx"], fixtures: { pdf: PDF_REL } });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", `q11-evidence-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`q11-evidence ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
