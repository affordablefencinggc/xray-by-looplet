// R-11 browser journey (w-services, 2026-10-29): "Alternative model changes are inspectable against baseline".
// Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112. The alternative is made in the Design workspace with the UI, not
// injected into the app's store: a wall is deleted with "Delete selected wall", another wall's height is typed in its inspector field, and a
// new wall is drawn with the Wall tool (two pointer clicks on the plan). There is no button that shows the design in the 3D viewer; it is put
// there with the app's own "show_design_in_model" function (the assistant tool), exactly as walk-lib's openDesignInVisualise does.
// 1. Load the demonstration design, show it in the 3D viewer, save it as the baseline "Option A" in "Compare model revisions".
// 2. Back in Design: delete one wall, raise another wall's height from 2700 to 3000 mm, draw a new wall.
// 3. Show the design in the 3D viewer again, compare with Option A: the new wall's parts listed as added, the deleted wall's part as removed and
//    the raised wall as changed, each named by its stable element ID and by a wall name no other wall has; the added wall is highlighted in the
//    model with "Highlight in model", then the roof is turned off with its own button so the highlighted inside wall can be seen.
// The expected IDs are read from the app's saved design before and after the edits (read only).
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, modelPixels, openDesignInVisualise, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const runsName = red ? "runs-red" : "runs";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r11.design-option-against-baseline/v1", baseUrl, mode: red ? "expected-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "Playwright bundled Chromium headless; real clicks, typing and two pointer clicks on the plan; the design is shown in 3D through the app's show_design_in_model function (no button exists)",
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const EM = String.fromCharCode(0x2014); // the em dash between a wall name and its layer in the comparison rows
const MODEL = 'canvas[aria-label="Interactive source building model"]';

async function showDesignInModel(page) {
  const mounted = await page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { appTools } = await import("/src/studio/assistant/appTools.ts");
    const result = await appTools.find((t) => t.name === "show_design_in_model").execute({ expectedJobId: useStudio.getState().job.id });
    return { isError: !!result.isError, text: result.content?.[0]?.text?.slice(0, 200) };
  });
  assert.equal(mounted.isError, false, "the design is shown in the 3D viewer: " + mounted.text);
  await page.getByRole("button", { name: /^Authored design/ }).click();
  await page.locator(MODEL).first().waitFor({ state: "visible", timeout: 90000 });
  await page.waitForTimeout(2500);
}

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, checks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  // The saved design (localStorage "xray:architect:v1:<project>"), read only.
  const design = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const raw = localStorage.getItem("xray:architect:v1:" + encodeURIComponent(useStudio.getState().job.id));
    if (!raw) return null;
    const stored = JSON.parse(raw), p = stored.walls ? stored : stored.project ?? stored.value ?? null;
    return p ? { walls: p.walls.map((w) => ({ id: w.id, name: w.name, height: w.height })) } : null;
  });
  try {
    // 1. Baseline.
    await openDesignInVisualise(page);
    const before = await design();
    run.before = before;
    assert.ok(before && before.walls.length >= 4, "the demonstration design has walls");
    const revision = page.getByTestId("model-revision-comparison");
    await revision.scrollIntoViewIfNeeded();
    if (!(await revision.evaluate((el) => el.open))) await revision.locator("summary").click();
    await page.getByTestId("model-revision-label").fill("Option A");
    await page.getByTestId("model-revision-save").click();
    await page.getByTestId("model-revision-baseline").waitFor({ state: "visible" });
    await shot("01-baseline-saved.png", "Option A saved as the baseline");
    // The baseline list and its Compare button sit side by side without overlapping, inside the window.
    const selectBox = await page.getByTestId("model-revision-baseline").boundingBox(), compareBox = await page.getByTestId("model-revision-compare").boundingBox();
    const innerWidth = await page.evaluate(() => window.innerWidth);
    const overlap = !(compareBox.x >= selectBox.x + selectBox.width - 0.5 || compareBox.x + compareBox.width <= selectBox.x + 0.5 || compareBox.y >= selectBox.y + selectBox.height - 0.5 || compareBox.y + compareBox.height <= selectBox.y + 0.5);
    run.checks.push({ id: "baseline-row-layout", selectBox, compareBox, innerWidth, overlap });
    assert.ok(!overlap && selectBox.x + selectBox.width <= innerWidth && compareBox.x + compareBox.width <= innerWidth,
      `the baseline list (x ${Math.round(selectBox.x)} to ${Math.round(selectBox.x + selectBox.width)}) and Compare with current (x ${Math.round(compareBox.x)} to ${Math.round(compareBox.x + compareBox.width)}) do not overlap and fit the ${innerWidth} px window`);

    // 2. Edits in Design, with the UI.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    const tree = page.locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
    const removed = before.walls[1], raised = before.walls[2];
    await tree.getByRole("button", { name: removed.name, exact: true }).click();
    await page.getByRole("button", { name: /^Delete selected wall/ }).click();
    // The app reviews a deletion that also removes a dimension and changes a room boundary; it is confirmed in its dialog.
    const review = page.locator("dialog.workspace-dialog[open]");
    await review.waitFor();
    run.deleteReview = (await review.innerText()).replace(/\s+/g, " ").slice(0, 300);
    await review.getByRole("button", { name: "Confirm design change" }).click();
    await page.waitForTimeout(800);
    if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
    const raisedButton = tree.getByRole("button", { name: raised.name, exact: true });
    await raisedButton.scrollIntoViewIfNeeded();
    await raisedButton.click({ timeout: 15000 });
    const heightField = page.getByLabel("Wall height mm", { exact: true });
    await heightField.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("3000");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    // A new wall: the W key selects the Wall tool; two clicks inside the plan draw it; Escape ends the chain.
    const plan = page.locator("svg.architect-plan").first();
    await plan.waitFor({ timeout: 30000 });
    await plan.click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press("Escape");
    await page.keyboard.press("w");
    const box = await plan.boundingBox();
    await page.mouse.click(box.x + box.width * 0.30, box.y + box.height * 0.40);
    await page.mouse.click(box.x + box.width * 0.30, box.y + box.height * 0.62);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    const after = await design();
    run.after = after;
    const added = after.walls.filter((w) => !before.walls.some((b) => b.id === w.id));
    await shot("02-design-edited.png", "Design edited with the UI: one wall deleted, one raised to 3000 mm, one new wall drawn");
    assert.equal(added.length, 1, `one new wall was drawn (${added.length})`);
    assert.equal(after.walls.filter((w) => w.name === added[0].name).length, 1, `the new wall's name (${added[0].name}) is not used by another wall: ${after.walls.map((w) => w.name).join(", ")}`);
    assert.ok(!after.walls.some((w) => w.id === removed.id), "the deleted wall is gone");
    assert.equal(after.walls.find((w) => w.id === raised.id)?.height, 3000, "the raised wall is 3000 mm");

    // 3. Compare in the 3D viewer.
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await showDesignInModel(page);
    const revision2 = page.getByTestId("model-revision-comparison");
    await revision2.scrollIntoViewIfNeeded();
    if (!(await revision2.evaluate((el) => el.open))) await revision2.locator("summary").click();
    await page.getByTestId("model-revision-baseline").waitFor({ state: "visible" });
    await page.getByTestId("model-revision-compare").click();
    const diff = page.getByTestId("model-revision-diff");
    await diff.waitFor({ state: "visible" });
    await diff.scrollIntoViewIfNeeded();
    await shot("03-compared-with-option-a.png", "Compared with Option A");
    const counts = { added: await diff.getAttribute("data-added-count"), removed: await diff.getAttribute("data-removed-count"), changed: await diff.getAttribute("data-changed-count") };
    const diffText = (await diff.innerText()).replace(/\s+/g, " ");
    const rowsOf = async (kind) => (await diff.locator(`[data-change-kind="${kind}"]`).allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    const rows = { added: await rowsOf("added"), removed: await rowsOf("removed"), changed: await rowsOf("changed") };
    run.checks.push({ id: "diff", counts, removed: removed.id, raised: raised.id, added: added[0].id, addedName: added[0].name, rows, text: diffText.slice(0, 900) });
    assert.ok(Number(counts.added) >= 1 && rows.added.length === Number(counts.added) && rows.added.every((r) => r.includes(added[0].id) && r.includes(`${added[0].name} ${EM}`)),
      `every added part is the new wall's, under its own name: ${rows.added.join(" | ")}`);
    assert.ok(rows.removed.length === Number(counts.removed) && rows.removed.some((r) => r.includes(removed.id) && r.includes(`${removed.name} ${EM}`)), "the deleted wall is listed as removed");
    assert.ok(rows.changed.length === Number(counts.changed) && rows.changed.some((r) => r.includes(raised.id) && r.includes(`${raised.name} ${EM}`)), "the raised wall is listed as changed");
    // The new wall is inside the building; the viewer's own Roof button takes the roof off first so the highlight can be seen.
    await page.locator(MODEL).first().scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Roof on", exact: true }).click();
    await page.getByRole("button", { name: "Roof off", exact: true }).waitFor();
    await page.waitForTimeout(1200);
    await page.locator(MODEL).first().scrollIntoViewIfNeeded();
    const beforeHighlight = await modelPixels(page, MODEL);
    await shot("04-roof-off-nothing-highlighted.png", "Roof off, nothing highlighted yet");
    const addedRow = diff.locator('[data-change-kind="added"]', { hasText: added[0].id }).first();
    await addedRow.getByRole("button", { name: "Highlight in model" }).click();
    await page.waitForFunction(({ sel, id }) => (document.querySelector(sel)?.getAttribute("data-selected-part") ?? "").includes(id), { sel: MODEL, id: added[0].id }, { timeout: 15000 });
    await page.waitForTimeout(1000);
    run.selectedPart = await page.locator(MODEL).first().getAttribute("data-selected-part");
    await page.locator(MODEL).first().scrollIntoViewIfNeeded();
    const afterHighlight = await modelPixels(page, MODEL);
    await shot("05-added-wall-highlighted-roof-off.png", "The added wall highlighted in the model, roof off");
    run.checks.push({ id: "highlight-changes-the-drawing", selectedPart: run.selectedPart, beforeHash: beforeHighlight?.hash, afterHash: afterHighlight?.hash });
    assert.ok(beforeHighlight && afterHighlight && beforeHighlight.hash !== afterHighlight.hash, "highlighting the added wall changes the drawn model");
    if (errors.length) throw Error(`browser errors: ${errors.join(" | ")}`);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    try { await runOne(browser, vp); }
    catch (error) { evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") }); }
  }
} finally { await browser.close(); }
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? "r11-red.json" : "r11-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, checks: evidence.runs.map((r) => ({ name: r.name, checks: r.checks })) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
