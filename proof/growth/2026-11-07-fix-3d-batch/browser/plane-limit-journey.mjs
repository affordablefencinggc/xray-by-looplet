// Batch fix (b): a plane position past 1e12 typed into "Section plane position" must not raise an uncaught error, must say what is wrong in plain words, and must leave
// the section exactly as it was (the same cut on the canvas, the same value in the field). The synthetic R-03 design is restored through the real Restore control and the
// plane is typed with real key input. Soft checks: a failed check is recorded and the run goes on.
//   node plane-limit-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet]
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, viewports, makeEvidence, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const CANVAS = 'canvas[aria-label="Live architectural 3D model"]';
const FIXTURE = join(packageDir, "fixture", "r03-section-design.json");
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const PROBLEM = '[data-testid="model-section-plane-problem"]';

const canvasState = (page) => page.evaluate((sel) => {
  const c = document.querySelector(sel), o = document.createElement("canvas");
  o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let bin = ""; const chunk = 0x8000;
  for (let i = 0; i < d.length; i += chunk) bin += String.fromCharCode.apply(null, d.subarray(i, i + chunk));
  return { cam: c.dataset.cameraPosition, caps: Number(c.dataset.sectionCapCount ?? -1), ids: JSON.parse(c.dataset.visibleObjectIds ?? "[]"), frame: Number(c.dataset.frameCount ?? 0), b64: btoa(bin) };
}, CANVAS).then((r) => ({ cam: r.cam, caps: r.caps, ids: r.ids, frame: r.frame, hash: createHash("sha256").update(Buffer.from(r.b64, "base64")).digest("hex").slice(0, 16) }));
async function settled(page) {
  await page.waitForTimeout(450);
  let previous = await canvasState(page);
  for (let attempt = 0; attempt < 14; attempt++) {
    await page.waitForTimeout(220);
    const next = await canvasState(page);
    if (next.frame === previous.frame && next.hash === previous.hash) return next;
    previous = next;
  }
  return previous;
}
async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: "r03-section-design.json", mimeType: "application/json", buffer: readFileSync(FIXTURE) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 5 && Number(c.dataset.frameCount) > 1; }, CANVAS, { timeout: 60000 });
  await page.waitForTimeout(1500);
}
async function openControls(page) {
  const c = page.locator('[data-testid="architect-model-sections"] [data-testid="model-sections"]');
  await c.scrollIntoViewIfNeeded(); if (!(await c.evaluate((e) => e.open))) await c.locator("summary").click();
}
function makeRecorder(evidence, walk) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    evidence.checks.push({ viewport: walk.name, stage, id, pass: !!pass, detail });
    console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split("-")[0]} ${stage} ${id}: ${detail}`);
    return !!pass;
  };
}

async function walkOne(browser, vp, evidence) {
  const errors = [], pageErrors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk);
  try {
    await openDesign(page);
    await page.locator(CANVAS).scrollIntoViewIfNeeded();
    await openControls(page);
    await page.getByLabel("Enable single section plane", { exact: true }).check();
    await page.getByLabel("Section plane axis", { exact: true }).selectOption("y");
    await page.getByLabel("Section plane kept side", { exact: true }).selectOption("negative");
    const field = page.locator('input[type="number"][aria-label^="Section plane position in "]');
    const type = async (text) => { await field.click(); await field.fill(text); await field.press("Enter"); };

    // P0: a valid cut to come back to
    await type("1");
    const before = await settled(page);
    record("P0", "valid-cut-made", before.caps > 0 && (await field.inputValue()) === "1", `plane typed to 1 m: ${before.caps} cap surfaces, the field reads ${await field.inputValue()}`);
    await page.screenshot({ path: join(shotDir, `P0-valid-cut-${walk.name}.png`) });
    evidence.screenshots.push({ file: `runs/${tag}/P0-valid-cut-${walk.name}.png`, viewport: walk.name });

    // P1: 1e13 (10,000,000,000,000)
    const errorsBefore = pageErrors.length;
    await type("10000000000000");
    await page.waitForTimeout(500);
    const after = await settled(page);
    const newErrors = pageErrors.slice(errorsBefore);
    record("P1", "no-uncaught-error", newErrors.length === 0, newErrors.length ? `the page raised: ${newErrors.join(" | ").slice(0, 200)}` : "typing 10000000000000 raised nothing");
    const problem = page.locator(PROBLEM);
    const text = (await problem.count()) ? (await problem.first().innerText()).trim() : "";
    record("P1", "says-what-is-wrong-in-plain-words", text.length > 20 && /plane position/i.test(text) && !/error|invalid model section|undefined|nan|infinity/i.test(text), text ? `the page says: "${text}"` : "no sentence on the page");
    record("P1", "sentence-is-announced", (await problem.count()) > 0 && (await problem.first().getAttribute("role")) === "alert", `the sentence element has role ${(await problem.count()) ? await problem.first().getAttribute("role") : "(none)"}`);
    record("P1", "field-keeps-the-previous-position", (await field.inputValue()) === "1", `the field reads ${await field.inputValue()} (it must still read 1)`);
    record("P1", "section-is-unchanged", after.hash === before.hash && after.caps === before.caps && JSON.stringify(after.ids) === JSON.stringify(before.ids), `canvas image ${before.hash} before, ${after.hash} after; cap surfaces ${before.caps} then ${after.caps}; ${after.ids.length} objects drawn`);
    await page.screenshot({ path: join(shotDir, `P1-too-large-${walk.name}.png`) });
    evidence.screenshots.push({ file: `runs/${tag}/P1-too-large-${walk.name}.png`, viewport: walk.name });

    // P2: a valid position afterwards still works and clears the sentence
    await type("0.4");
    const moved = await settled(page);
    record("P2", "next-valid-entry-works", moved.hash !== before.hash && moved.caps > 0 && (await field.inputValue()) === "0.4" && (await page.locator(PROBLEM).count()) === 0, `plane typed to 0.4: image ${moved.hash} (was ${before.hash}), field ${await field.inputValue()}, sentence ${(await page.locator(PROBLEM).count()) ? "still shown" : "gone"}`);

    // P3: the limit itself is accepted (1e12), the next step past it in the negative direction is not
    await type("1000000000000");
    const atLimit = await settled(page);
    record("P3", "the-limit-itself-is-accepted", (await field.inputValue()) === "1000000000000" && (await page.locator(PROBLEM).count()) === 0 && atLimit.caps === 0 && atLimit.ids.length === 6, `1000000000000 accepted: the field reads ${await field.inputValue()}, no sentence, ${atLimit.ids.length} objects drawn, ${atLimit.caps} cap surfaces (nothing is cut that far out)`);
    await type("-10000000000000");
    await page.waitForTimeout(400);
    const negative = await settled(page);
    record("P3", "negative-past-the-limit-is-refused", (await page.locator(PROBLEM).count()) > 0 && (await field.inputValue()) === "1000000000000" && negative.hash === atLimit.hash, `-10000000000000: sentence ${(await page.locator(PROBLEM).count()) ? "shown" : "missing"}, field ${await field.inputValue()}, canvas ${negative.hash === atLimit.hash ? "unchanged" : "CHANGED"}`);
    record("end", "no-uncaught-error-in-the-whole-run", pageErrors.length === 0 && errors.length === 0, pageErrors.length || errors.length ? [...pageErrors, ...errors].join(" | ").slice(0, 300) : "no page errors or console errors in the whole run");
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.fix3d.plane-limit/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/ModelSectionControls.tsx", "src/studio/sectionPlaneInput.ts"], fixtures: { design: "proof/growth/2026-11-07-fix-3d-batch/fixture/r03-section-design.json" } });
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.runs = evidence.runs.map((w) => ({ name: w.name, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length }));
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", `plane-limit-${tag}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`plane-limit ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass`);
for (const f of failed) console.log("  FAIL", f.viewport.split("-")[0], `${f.stage}:${f.id}`);
process.exit(evidence.result === "PASS" ? 0 : 1);
