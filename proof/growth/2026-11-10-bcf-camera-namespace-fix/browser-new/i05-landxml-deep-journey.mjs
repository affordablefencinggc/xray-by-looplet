// I-05 "LandXML and civil exchange": "Alignments, surfaces and units pass independent readback." Analysis journey, real clicks (the real file chooser, the real review dialog, the real Export LandXML button), ONE project (the demonstration design).
// Nine synthetic files, one per linear unit, hold the SAME ground points as a surveyor writes them (three decimals in the unit); the ground truth in metres is exact rational arithmetic done in ../fixture/make_landxml_units.py, never read back from the app.
// For every unit: import and confirm, read the stored millimetres from localStorage, export, read the export with Python's standard library (../verify/read_landxml_deep.py), then offer the app its OWN export again through the file chooser.
//   per unit:  unit-<u>:import-review-offers-one-alignment-and-one-TIN | stored-millimetres-equal-the-exact-arithmetic | export-metres-equal-the-exact-arithmetic | own-export-is-accepted-on-re-import
//   variants:  a curve, LandXML 1.1, no namespace, a prefixed namespace, no Units, a line without dir and length
//   node i05-landxml-deep-journey.mjs [<base url>] --tag=<name> [--viewport=desktop|tablet|phone] [--mutate=<name>]     phone 390x844 is a look only (checks recorded as observations)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, clean, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")).slice(6);
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const mutateName = args.find((a) => a.startsWith("--mutate="))?.slice(9) ?? null; // an expected-red run: ONE served module is changed in flight by a browser route; no source file is edited
const MUTATION = mutateName ? JSON.parse(readFileSync(join(import.meta.dirname, "predictions-breaks.json"), "utf8")).breaks[mutateName] : null;
if (mutateName && !MUTATION) throw new Error(`no such mutation ${mutateName}`);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const UNITS = ["millimeter", "centimeter", "meter", "kilometer", "inch", "foot", "USSurveyFoot", "yard", "mile"];
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const readLx = (file) => JSON.parse(execFileSync("python", ["-I", join(packageDir, "verify", "read_landxml_deep.py"), file], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26, timeout: 60000 }).trim().split("\n").at(-1));
const storedOf = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k ? { key: k, raw: localStorage.getItem(k) } : null; });

function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const r = { viewport: walk.name, stage, id, pass: !!pass, detail: clean(detail) };
    if (lookOnly) { evidence.observations.push(r); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    else { evidence.checks.push(r); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says: clean(says) }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${clean(says)}`); };
async function shot(page, evidence, walk, name, locator) {
  if (MUTATION && !name.startsWith("X1")) return; // expected-red runs keep one capture per size
  if (locator) { await locator.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); }
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file), bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const close = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  let served = 0;
  if (MUTATION) {
    await context.route((url) => url.pathname.endsWith(MUTATION.module), async (route) => {
      const resp = await route.fetch(); const body = await resp.text(); const n = body.split(MUTATION.from).length - 1;
      if (n !== 1) { console.error(`mutation ${mutateName}: the served ${MUTATION.module} contains the old text ${n} times`); await route.fulfill({ response: resp, body }); return; }
      served += 1; await route.fulfill({ response: resp, body: body.replace(MUTATION.from, () => MUTATION.to) });
    });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
  }
  const panelOf = () => page.locator(".arch-landxml-exchange");
  const openPanel = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Sketch & redesign", exact: true }).click();
    const panel = panelOf(); await panel.waitFor({ state: "visible", timeout: 30000 }); await panel.scrollIntoViewIfNeeded();
    if (!(await panel.evaluate((el) => el.open))) await panel.locator("summary").click();
    return panel;
  };
  const reopen = async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1200); return openPanel(); };
  /** the real file chooser, then either the review dialog or the refusal; the page is reloaded first so an earlier alert cannot be mistaken for this import's */
  const offer = async (file) => {
    await reopen();
    const panel = panelOf();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 30000 }), panel.locator(".arch-landxml-import").click()]);
    await chooser.setFiles(file);
    const dialog = page.getByRole("dialog", { name: "Review design change" }), alert = page.locator(".arch-error[role='alert']");
    const outcome = await Promise.race([dialog.waitFor({ state: "visible", timeout: 30000 }).then(() => "dialog"), alert.first().waitFor({ state: "visible", timeout: 30000 }).then(() => "alert")]);
    const text = outcome === "dialog" ? flat(await dialog.innerText()) : flat(await alert.first().innerText());
    return { outcome, text, dialog };
  };
  try {
    console.log(`--- ${vp.name}`);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(800);
    const confirmDemo = page.getByRole("button", { name: "Confirm design change", exact: true }); if (await confirmDemo.count()) await confirmDemo.click();
    await page.waitForTimeout(1500);
    const base = await storedOf(page);
    record("S0", "the-demonstration-is-loaded", !!base && JSON.parse(base.raw).walls.length === 5 && !JSON.parse(base.raw).landXml?.alignments?.length, `walls ${JSON.parse(base.raw).walls.length}; civil records ${JSON.parse(base.raw).landXml?.alignments?.length ?? 0}`);
    const fixDir = join(shotDir, `${walk.name}-fixtures`); mkdirSync(fixDir, { recursive: true });
    execFileSync("python", ["-I", join(packageDir, "fixture", "make_landxml_units.py"), fixDir], { cwd: repoRoot, encoding: "utf8" });
    const truth = JSON.parse(readFileSync(join(fixDir, "truth.json"), "utf8")).units;
    const restore = async () => { await page.evaluate(([k, v]) => localStorage.setItem(k, v), [base.key, base.raw]); };

    for (const unit of UNITS) {
      const st = `unit-${unit}`, t = truth[unit], fileName = join(fixDir, `units-${unit}.landxml`);
      // import and confirm
      const o = await offer(fileName);
      record(st, "import-review-offers-one-alignment-and-one-TIN", o.outcome === "dialog" && /Add 1 straight alignment\(s\) and 1 TIN surface\(s\)/.test(o.text), `${o.outcome}: "${o.text.slice(0, 230)}"`);
      if (o.outcome !== "dialog") { await restore(); continue; }
      await o.dialog.getByRole("button", { name: "Confirm design change", exact: true }).click();
      await page.waitForFunction(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return k && JSON.parse(localStorage[k]).landXml?.alignments?.length === 1; }, null, { timeout: 30000 });
      const stored = JSON.parse((await storedOf(page)).raw).landXml, al = stored.alignments[0], tin = stored.surfaces[0];
      const mmTol = 1e-5; // 10 nanometres: a double holds a coordinate of 7e9 mm to about 1e-6 mm
      const alOk = al.points.length === 3 && al.points.every((p, i) => close(p[0], t.alignment.pointsEN_m[i][0] * 1000, mmTol) && close(p[1], t.alignment.pointsEN_m[i][1] * 1000, mmTol)) && close(al.stationStartMm, t.alignment.staStart_m * 1000, mmTol);
      const tinOk = tin.points.length === 3 && tin.points.every((p, i) => p.every((v, k) => close(v, t.tin.pointsENZ_m[i][k] * 1000, mmTol))) && JSON.stringify(tin.faces) === JSON.stringify(t.tin.facesZeroBased);
      record(st, "stored-millimetres-equal-the-exact-arithmetic", alOk && tinOk, `${al.points.length} alignment points, station ${al.stationStartMm} mm (truth ${t.alignment.staStart_m * 1000}); first point ${JSON.stringify(al.points[0])} (truth ${JSON.stringify(t.alignment.pointsEN_m[0].map((v) => v * 1000))}); TIN ${tin.points.length} points, faces ${JSON.stringify(tin.faces)}`);
      if (unit === "USSurveyFoot") await shot(page, evidence, walk, "X1-US-survey-foot-imported", panelOf());
      // export and read it independently
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), panelOf().getByRole("button", { name: "Export LandXML", exact: true }).click()]);
      const exported = join(fixDir, `export-${unit}.landxml`); await dl.saveAs(exported);
      const r = readLx(exported), ra = r.alignments[0], rs = r.surfaces[0];
      const lines = ra?.segments ?? [];
      const exTol = 5.1e-7; // the export writes metres to six decimals
      const exAl = r.namespace === "http://www.landxml.org/schema/LandXML-1.2" && r.version === "1.2" && r.units?.linearUnit === "meter" && lines.length === 2 && lines.every((s, i) => s.type === "Line" && close(s.startNE[1], t.alignment.pointsEN_m[i][0], exTol) && close(s.startNE[0], t.alignment.pointsEN_m[i][1], exTol) && close(s.endNE[1], t.alignment.pointsEN_m[i + 1][0], exTol) && close(s.endNE[0], t.alignment.pointsEN_m[i + 1][1], exTol)) && close(Number(ra.staStart), t.alignment.staStart_m, exTol);
      const ids = Object.keys(rs?.pointsById ?? {});
      const exTin = !!rs && rs.surfType === "TIN" && ids.length === 3 && ids.every((id, i) => close(rs.pointsById[id][1], t.tin.pointsENZ_m[i][0], exTol) && close(rs.pointsById[id][0], t.tin.pointsENZ_m[i][1], exTol) && close(rs.pointsById[id][2], t.tin.pointsENZ_m[i][2], exTol)) && JSON.stringify(rs.faces.map((f) => f.map((id) => ids.indexOf(id)))) === JSON.stringify(t.tin.facesZeroBased);
      const dirDelta = lines.filter((s) => s.type === "Line").map((s) => { const az = (Math.atan2(s.endNE[1] - s.startNE[1], s.endNE[0] - s.startNE[0]) * 180 / Math.PI + 360) % 360, d = Math.abs(((az - Number(s.dir)) % 360 + 540) % 360 - 180); return d; });
      observe(evidence, walk, st, "how-far-the-exported-dir-is-from-the-exported-coordinates", { degrees: dirDelta }, `${unit}: the azimuth of the exported coordinates differs from the exported dir by ${dirDelta.map((d) => d.toExponential(2)).join(" and ")} degrees (the importer allows about 1.5e-9 for a dir written to nine decimals)`);
      record(st, "export-metres-equal-the-exact-arithmetic", exAl && exTin, `read back by ${r.reader.slice(0, 22)}: ${lines.length} lines, first start N E ${JSON.stringify(lines[0]?.startNE)} (truth N ${t.alignment.pointsEN_m[0][1]} E ${t.alignment.pointsEN_m[0][0]}), staStart ${ra?.staStart} (truth ${t.alignment.staStart_m}); TIN ids ${ids.join(",")} faces ${JSON.stringify(rs?.faces)}`);
      // offer the app its own export
      const again = await offer(exported);
      record(st, "own-export-is-accepted-on-re-import", again.outcome === "dialog", `${again.outcome}: "${again.text.slice(0, 230)}"`);
      observe(evidence, walk, st, "what-the-app-said-to-its-own-export", { outcome: again.outcome, text: again.text }, `${unit}: the app's own export, offered again: ${again.outcome}: "${again.text.slice(0, 200)}"`);
      if (unit === "USSurveyFoot" && again.outcome === "alert") await shot(page, evidence, walk, "X1-US-survey-foot-own-export-offered-again", page.locator(".arch-error[role='alert']").first());
      if (again.outcome === "dialog") await again.dialog.getByRole("button", { name: "Cancel change", exact: true }).click();
      await restore();
    }

    // variants without ground truth
    const variants = [
      ["variant-curve", "variant-curve.landxml", "a-curved-alignment", "refused"],
      ["variant-version-1.1", "variant-version-1.1.landxml", "a-LandXML-1.1-file", "refused"],
      ["variant-no-namespace", "variant-no-namespace.landxml", "a-file-without-the-LandXML-namespace", "refused"],
      ["variant-no-units", "variant-no-units.landxml", "a-file-without-Units", "refused"],
      ["variant-prefixed-namespace", "variant-prefixed-namespace.landxml", "a-file-whose-root-uses-a-namespace-prefix", "observe"],
      ["variant-no-dir-no-length", "variant-no-dir-no-length.landxml", "a-line-without-dir-and-length-attributes", "accepted"],
    ];
    for (const [key, file, words, expect] of variants) {
      const before = await storedOf(page), o = await offer(join(fixDir, file)), after = await storedOf(page);
      if (expect === "refused") record("variant", `${words}-is-refused-in-words-and-the-saved-design-is-unchanged`, o.outcome === "alert" && before.raw === after.raw, `${o.outcome}: "${o.text.slice(0, 240)}"; saved design ${before.raw === after.raw ? "byte-identical" : "CHANGED"}`);
      else if (expect === "accepted") record("variant", `${words}-is-accepted`, o.outcome === "dialog", `${o.outcome}: "${o.text.slice(0, 240)}"`);
      observe(evidence, walk, "variant", key, { outcome: o.outcome, text: o.text, savedUnchanged: before.raw === after.raw }, `${words}: ${o.outcome}: "${o.text.slice(0, 220)}"`);
      if (o.outcome === "dialog") await o.dialog.getByRole("button", { name: "Cancel change", exact: true }).click();
    }
    if (MUTATION) record("end", "the-changed-module-was-served", served >= 1, `${mutateName}: ${MUTATION.module} was served changed ${served} time(s)`);
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.i05-landxml-deep/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/landXmlExchange.ts", "src/studio/architect/ArchitectCadExchange.tsx", "src/studio/architect/model.ts"] });
evidence.observations = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) await walkOne(browser, vp, evidence); } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `i05-landxml-deep-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`i05-landxml-deep ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
