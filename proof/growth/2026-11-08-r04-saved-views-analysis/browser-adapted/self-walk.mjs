// R-04 self-walk: the awkward inputs the main journey does not use, at both sizes with real pointer input.
//   empty      a design with nothing drawn: what the viewers say and do (no error, nothing invented)
//   duplicate  the same filter clicked twice in a row: back where it was, nothing stored that is not true
//   odd        layer names with quotes, a colon, angle brackets, an ampersand, an accent, a slash and a backslash, and one at the 120 character limit: listed with their exact
//              words, hidden, stored byte for byte, kept over a reload, carried by a recorded view in the Model viewer and restored
//   huge       150 walls: one filter hides exactly the walls with that layer, quickly, and is kept over a reload
// These read the viewer's own drawn list (the objects here are not laid out for the independent pixel reading of the main journey) and the stored records.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, openDrawing, SYNTHETIC_SVG, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { goToVisualise3D, showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";
import { canvasInfo, controlsState, same, scrollTo, sha, storedFilters, storedViews } from "./r04-lib.mjs";

/** A real button by its filter key. The key goes into a CSS string, so a backslash or a double quote in a layer name (free text) is escaped first. */
const cssString = (value) => value.split(String.fromCharCode(92)).join(String.fromCharCode(92, 92)).split('"').join(String.fromCharCode(92) + '"');
// The parts list is a closed "Show or hide parts" row since the wave 70 first-screen change: a click on a chip opens every visible closed one with a real click first.
const openParts = async (page) => { const closed = page.locator('[data-testid="model-visibility-details"]:not([open]) > summary'), n = await closed.count(); for (let i = 0; i < n; i++) { const summary = closed.nth(i); if (await summary.isVisible()) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); } } };
const facetButton = (page, key) => { const chip = page.locator(`[data-visibility-facet="${cssString(key)}"]`), click = chip.click.bind(chip); chip.click = async (options) => { await openParts(page); return click(options); }; return chip; };

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const D = 'canvas[aria-label="Live architectural 3D model"]', M = ".building-canvas canvas";
const git = (a) => { try { return execFileSync("git", a, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim(); } catch { return null; } };
const fixtureBytes = (name) => readFileSync(join(packageDir, "fixture", name));
const BACKSLASH = String.fromCharCode(92), E_ACUTE = String.fromCharCode(233);
const ODD = [`Brick "A" : <1> & caf${E_ACUTE}`, "W".repeat(120), `Timber/cladding${BACKSLASH}x`];
const statuses = ["existing", "new", "demolished", "repaired", null];
const evidence = { schema: "xray.r04.self-walk/v1", baseUrl, startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src"]) ?? "" }, runs: [], result: "RUNNING" };

const shotDir = join(packageDir, "runs-selfwalk"); mkdirSync(shotDir, { recursive: true });
const waitDesignCanvas = (page) => page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 0 && Number(c.dataset.frameCount) > 1; }, D, { timeout: 90000 });
const gotoDesign = async (page) => { await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200); await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200); };
async function restoreDesign(page, file) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: file, mimeType: "application/json", buffer: fixtureBytes(file) });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await waitDesignCanvas(page); await page.waitForTimeout(1500);
}
const reloadApp = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
const goRenders = async (page) => { await page.getByRole("button", { name: "Renders", exact: true }).click(); await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ timeout: 30000 }); await page.waitForTimeout(800); };
const awaitModelCanvas = async (page) => { await page.locator(M).first().waitFor({ timeout: 90000 }); await page.waitForFunction((s) => Number(document.querySelector(s)?.dataset.frameCount ?? 0) > 2, M, { timeout: 60000 }); await page.waitForTimeout(1500); };
const expectedFor = (walls, hidden) => walls.filter((w) => { const phases = w.status === "new" ? ["proposed"] : w.status === "demolished" ? ["before"] : w.status ? ["before", "proposed"] : ["unassigned"]; return !(hidden.includes("kind:wall") || hidden.includes("layer:" + w.layer) || phases.every((p) => hidden.includes("phase:" + p))); }).map((w) => w.id).sort();
const wallsOfModel = (ids) => ids.map((id) => id.replace(/^wall-(wall-\d+)-brick$/, "$1")).sort();

async function walk(browser, vp) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors), run = { name: vp.name, checks: [], observations: [] };
  evidence.runs.push(run);
  const short = vp.name.split("-")[0];
  const check = (id, pass, text) => { run.checks.push({ id, pass: !!pass, text }); console.log(`  ${pass ? "ok  " : "FAIL"} ${short} ${id}  ${text}`); };
  const observe = (id, data, says) => { run.observations.push({ id, says, data }); console.log(`  obs  ${short} ${id}  ${says}`); };
  try {
    await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);

    // ---- empty: nothing drawn
    await gotoDesign(page); await page.waitForTimeout(1500);
    const emptyCanvas = await page.locator(D).count();
    const emptyBox = await page.locator('[data-testid="architect-model-visibility"]').count();
    const emptyText = emptyBox ? (await controlsState(page)).text : "";
    observe("empty:design-workspace", { canvas: emptyCanvas, controlsBox: emptyBox, text: emptyText.slice(0, 300) }, `Design workspace with nothing drawn: 3D canvas ${emptyCanvas ? "present" : "absent"}, visibility controls ${emptyBox ? "present" : "absent"}${emptyText ? ': "' + emptyText.slice(0, 160) + '"' : ""}`);
    check("empty:no-invented-filters", emptyBox === 0 || (await page.locator('[data-visibility-facet]').count()) === 0, "no filter button is offered for a design with no objects");
    await goToVisualise3D(page);
    const offered = await page.getByTestId("show-design-in-viewer").count();
    observe("empty:model-viewer", { showDesignButton: offered }, `Visualise > 3D viewer with nothing drawn: the Show my design button is ${offered ? "offered" : "not offered"}`);
    if (offered) {
      await page.getByTestId("show-design-in-viewer").click(); await page.waitForTimeout(1500);
      const problem = await page.getByTestId("show-design-problem").innerText().catch(() => "");
      check("empty:says-why", problem.length > 0, `Show my design with nothing drawn says why it cannot: "${problem.slice(0, 140)}"`);
    } else check("empty:says-why", true, "no button is offered, so nothing can be shown without a design");

    // ---- duplicate: the same filter clicked twice
    await gotoDesign(page);
    await restoreDesign(page, "r04-design.json");
    const proposed = facetButton(page, "phase:proposed");
    await proposed.scrollIntoViewIfNeeded(); await proposed.click(); await proposed.click(); await page.waitForTimeout(600);
    const dup = await controlsState(page), dupInfo = await canvasInfo(page, D), dupStored = (await storedFilters(page)).filter((f) => f.value.projectId === dupInfo.projectId && String(f.value.revision) === dupInfo.rev);
    check("duplicate:back-where-it-was", dup.facets["phase:proposed"] === "true" && dup.status === null && dupInfo.ids.length === 11, `two clicks on Proposed leave it on (status line ${dup.status}); ${dupInfo.ids.length} of 11 objects drawn`);
    check("duplicate:stored-is-true", dupStored.length === 1 && same(dupStored[0].value.visibility.hidden, []), `the stored record holds ${JSON.stringify(dupStored.map((f) => f.value.visibility.hidden))} (nothing hidden)`);

    // ---- odd layer names
    await restoreDesign(page, "r04-selfwalk-odd.json");
    const oddWalls = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `wall-${i + 1}`, layer: ODD[i % 3], status: statuses[i % 5] }));
    const listed = (await controlsState(page)).groups.layer ?? [];
    check("odd:listed-with-exact-words", same(listed, ODD.map((n) => "layer:" + n)), `the layer filters are ${listed.map((k) => JSON.stringify(k.slice(6, 40))).join(", ")} (the 120 character name is ${listed.some((k) => k.length === 126) ? "whole" : "NOT whole"})`);
    const hideOdd = `layer:${ODD[0]}`;
    await facetButton(page, hideOdd).click(); await page.waitForTimeout(600);
    const oddInfo = await canvasInfo(page, D), oddExpected = expectedFor(oddWalls, [hideOdd]);
    check("odd:hides-exactly-those-walls", same(oddInfo.ids, oddExpected), `with the awkward layer off the viewer draws ${oddInfo.ids.join(", ")}; the design says ${oddExpected.join(", ")}`);
    const oddStored = (await storedFilters(page)).filter((f) => f.value.projectId === oddInfo.projectId && String(f.value.revision) === oddInfo.rev);
    check("odd:stored-byte-for-byte", oddStored.length === 1 && same(oddStored[0].value.visibility.hidden, [hideOdd]), `the stored record holds ${JSON.stringify(oddStored.map((f) => f.value.visibility.hidden))}`);
    await reloadApp(page); await gotoDesign(page); await waitDesignCanvas(page); await page.waitForTimeout(1500);
    const oddAfter = await canvasInfo(page, D);
    check("odd:kept-over-reload", same(oddAfter.ids, oddExpected) && (await controlsState(page)).facets[hideOdd] === "false", `after a reload the viewer draws ${oddAfter.ids.join(", ")}; the awkward layer is still off`);
    await facetButton(page, ODD[1] ? `layer:${ODD[1]}` : "").click(); await page.waitForTimeout(600);
    const longHidden = [hideOdd, `layer:${ODD[1]}`], longInfo = await canvasInfo(page, D);
    check("odd:120-character-name-hides", same(longInfo.ids, expectedFor(oddWalls, longHidden)), `with the 120 character layer off too the viewer draws ${longInfo.ids.join(", ")}; the design says ${expectedFor(oddWalls, longHidden).join(", ")}`);
    // the Model viewer: the same awkward name carried by a recorded view, restored after a reload
    await showDesignWithButton(page);
    const mFacets = (await controlsState(page)).groups.layer ?? [];
    check("odd:model-lists-them", same(mFacets, ODD.map((n) => "layer:" + n)), "the Model viewer lists the same three layer filters");
    await facetButton(page, hideOdd).click(); await page.waitForTimeout(600);
    const mHidden = [hideOdd], mInfo = await canvasInfo(page, M);
    const mWalls = oddWalls.map((w) => ({ ...w })); const wantModel = expectedFor(mWalls, mHidden);
    check("odd:model-hides-exactly-those-walls", same(wallsOfModel(mInfo.ids), wantModel), `the Model viewer draws ${wallsOfModel(mInfo.ids).join(", ")}; the design says ${wantModel.join(", ")}`);
    await goRenders(page); await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
    const rec1 = (await storedViews(page)).find((v) => v.value.documentId === "designed");
    check("odd:recorded-byte-for-byte", !!rec1 && same(rec1.value.visibility.hidden, mHidden) && rec1.raw.includes(JSON.stringify(hideOdd).slice(1, -1)), `the stored view holds ${JSON.stringify(rec1?.value.visibility.hidden)}`);
    await reloadApp(page); await showDesignWithButton(page); await goRenders(page);
    await page.getByRole("button", { name: "Restore camera in Model", exact: true }).click(); await awaitModelCanvas(page);
    const mBack = await canvasInfo(page, M);
    check("odd:restored-after-reload", same(wallsOfModel(mBack.ids), wantModel), `after a reload and Restore the Model viewer draws ${wallsOfModel(mBack.ids).join(", ")}`);

    // ---- huge: 150 walls
    await gotoDesign(page); await waitDesignCanvas(page);
    await restoreDesign(page, "r04-selfwalk-huge.json");
    const hugeWalls = Array.from({ length: 150 }, (_, i) => ({ id: `wall-${i + 1}`, layer: ["Brickwork", "Timber cladding", "Face brick"][i % 3], status: statuses[i % 5] }));
    const hugeInfo0 = await canvasInfo(page, D);
    check("huge:all-drawn", hugeInfo0.ids.length === 150, `${hugeInfo0.ids.length} of 150 walls drawn`);
    const t0 = Date.now(); await facetButton(page, "layer:Face brick").click();
    await page.waitForFunction((sel) => JSON.parse(document.querySelector(sel).dataset.visibleObjectIds).length < 150, D, { timeout: 60000 });
    const took = Date.now() - t0, hugeInfo = await canvasInfo(page, D), hugeWant = expectedFor(hugeWalls, ["layer:Face brick"]);
    check("huge:one-filter-hides-exactly", same(hugeInfo.ids, hugeWant), `with Face brick off ${hugeInfo.ids.length} walls are drawn; the design says ${hugeWant.length} (took ${took} ms)`);
    check("huge:quick", took < 10000, `the filter took ${took} ms to show`);
    await reloadApp(page); await gotoDesign(page); await waitDesignCanvas(page); await page.waitForTimeout(1500);
    const hugeAfter = await canvasInfo(page, D);
    check("huge:kept-over-reload", same(hugeAfter.ids, hugeWant), `after a reload ${hugeAfter.ids.length} walls are drawn`);
    check("z:no-browser-errors", errors.length === 0, errors.length ? errors.slice(0, 3).join(" | ") : "no page errors and no console errors");
  } catch (error) {
    check("z:self-walk-completed", false, `stopped: ${String(error?.message ?? error).split("\n")[0].slice(0, 300)}`);
    try { await page.screenshot({ path: join(shotDir, `stopped-${vp.name}.png`) }); } catch { /* the page may be gone */ }
  } finally { await context.close(); }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await walk(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.summary = evidence.runs.map((r) => ({ viewport: r.name, checks: r.checks.length, passed: r.checks.filter((c) => c.pass).length }));
evidence.result = evidence.runs.every((r) => r.checks.every((c) => c.pass)) && !evidence.source.changes ? "PASS" : "FAIL";
writeFileSync(join(packageDir, "evidence-self-walk.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R04 self-walk ${evidence.result}: ${evidence.summary.map((s) => `${s.viewport} ${s.passed}/${s.checks}`).join("; ")}`);
process.exitCode = evidence.result === "PASS" ? 0 : 1;
