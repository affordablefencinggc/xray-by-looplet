import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outputArg, widthArg, heightArg, ...flags] = process.argv.slice(2);
if (!baseUrl || !outputArg || !widthArg || !heightArg) {
  throw Error("Usage: node editing-escape-select.mjs <url> <out-dir> <width> <height> [--expect-red]");
}
const output = resolve(outputArg);
const width = Number(widthArg);
const height = Number(heightArg);
const tag = width >= 1000 ? "desktop" : "tablet";
const expectRed = flags.includes("--expect-red");
mkdirSync(output, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
await context.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message.slice(0, 240)));
page.on("console", message => {
  if (message.type() === "error") browserErrors.push(`console: ${message.text().slice(0, 240)}`);
});
const captures = [];
const escapeCoverage = [];
let redTargetReached = false;

async function capture(name) {
  const path = join(output, `${tag}-${name}.png`);
  await page.screenshot({ path, fullPage: false });
  captures.push(path);
  return path;
}

async function openArchitect() {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click();
  const workspaceButton = page.getByRole("button", { name: "Architectural workspace", exact: true });
  if (await workspaceButton.count()) await workspaceButton.click();
  await page.locator(".architect-workspace").waitFor({ state: "visible" });
  await page.locator("svg.architect-plan").waitFor({ state: "visible" });
}

async function designCounts() {
  return page.locator(".architect-header").innerText().then(text => {
    const match = text.match(/(\d+) walls?\s*\u00b7\s*(\d+) openings?/);
    assert.ok(match, `Could not read design counts from: ${text}`);
    return { walls: Number(match[1]), openings: Number(match[2]) };
  });
}

async function savedProject() {
  return page.evaluate(() => {
    const id = document.querySelector(".architect-workspace")?.getAttribute("data-design-id");
    if (!id) throw Error("Architectural workspace has no design identity.");
    const raw = localStorage.getItem("xray:architect:v1:" + encodeURIComponent(id));
    if (!raw) throw Error("Synthetic architectural design was not saved.");
    return JSON.parse(raw);
  });
}

async function clickPlanPoint(point) {
  const screenPoint = await page.locator("svg.architect-plan").evaluate((svg, modelPoint) => {
    const local = svg.createSVGPoint();
    local.x = modelPoint[0];
    local.y = modelPoint[1];
    const screen = local.matrixTransform(svg.getScreenCTM());
    return { x: screen.x, y: screen.y };
  }, point);
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert.ok(
    screenPoint.x >= 0 && screenPoint.x < viewport.width && screenPoint.y >= 0 && screenPoint.y < viewport.height,
    `Plan point ${point.join(",")} maps outside the visible viewport at ${Math.round(screenPoint.x)},${Math.round(screenPoint.y)}.`,
  );
  await page.mouse.move(screenPoint.x, screenPoint.y, { steps: 3 });
  await page.mouse.click(screenPoint.x, screenPoint.y);
}

async function clickWall(wall, fraction = 0.75) {
  const point = [
    wall.a[0] + (wall.b[0] - wall.a[0]) * fraction,
    wall.a[1] + (wall.b[1] - wall.a[1]) * fraction,
  ];
  await clickPlanPoint(point);
  const path = page.locator(`svg.architect-plan [data-entity-id="${wall.id}"]`).first();
  await path.waitFor({ state: "visible" });
  await page.waitForFunction(element => getComputedStyle(element).stroke === "rgb(173, 85, 61)", await path.elementHandle());
}

async function activateTool(name) {
  const button = page.getByRole("button", { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  await button.click();
}

async function runJourney() {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await openArchitect();
  await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("5 walls"));
  await capture("synthetic-design");

  await activateTool("Wall");
  const exactLength = page.getByLabel("Exact drawing length mm");
  await exactLength.scrollIntoViewIfNeeded();
  await exactLength.click();
  await page.keyboard.press("Escape");
  redTargetReached = true;
  const activeTool = page.locator(".arch-active-tool");
  await activeTool.waitFor({ state: "visible", timeout: 3500 });
  assert.equal((await activeTool.innerText()).trim(), "Active tool: Select");
  await capture("escape-to-select");
  if (expectRed) throw Error("The expected-red check unexpectedly found the active Select status.");
  escapeCoverage.push("Wall from exact-entry field");

  await activateTool("Wall");
  const beforePendingWall = await designCounts();
  await clickPlanPoint([2500, 1000]);
  assert.deepEqual(await designCounts(), beforePendingWall, "the first wall point remains a draft");
  await page.keyboard.press("Escape");
  assert.equal((await activeTool.innerText()).trim(), "Active tool: Select");
  assert.deepEqual(await designCounts(), beforePendingWall, "Escape cancels the incomplete wall");
  escapeCoverage.push("Wall after a pending first point");
  await capture("escape-cancels-pending-wall");

  for (const tool of ["Door", "Window", "Slab", "Roof", "Line", "Circle", "Dimension", "Free dimension", "Room tag", "Section", "Grid"]) {
    await activateTool(tool);
    await page.keyboard.press("Escape");
    assert.equal((await activeTool.innerText()).trim(), "Active tool: Select", `Escape exits ${tool}`);
    escapeCoverage.push(tool);
  }

  const projectBeforeSelection = await savedProject();
  const wallWithWindow = projectBeforeSelection.walls.find(wall =>
    projectBeforeSelection.openings.some(opening => opening.wallId === wall.id && opening.kind === "window"),
  );
  assert.ok(wallWithWindow, "The synthetic demonstration has a wall with a hosted window.");
  const countsBeforeSelection = await designCounts();
  await clickWall(wallWithWindow);
  assert.deepEqual(await designCounts(), countsBeforeSelection, "selecting a wall does not draw or change quantities");
  await capture("select-existing-wall");

  await activateTool("Wall");
  await clickPlanPoint([2500, 1000]);
  const svg = page.locator("svg.architect-plan");
  const end = await svg.evaluate((element, modelPoint) => {
    const local = element.createSVGPoint();
    local.x = modelPoint[0];
    local.y = modelPoint[1];
    const screen = local.matrixTransform(element.getScreenCTM());
    return { x: screen.x, y: screen.y };
  }, [3800, 1000]);
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await exactLength.fill("1300");
  await exactLength.press("Enter");
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("6 walls"));
  const undoAddWall = page.getByRole("button", { name: "Undo: add wall", exact: true });
  assert.equal(await undoAddWall.count(), 1, "Undo names the wall creation");
  await capture("undo-add-wall");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await openArchitect();
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("6 walls"));
  await page.locator("svg.architect-plan").click({ position: { x: 20, y: 20 } });
  await page.keyboard.press("Control+z");
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("5 walls"));
  assert.equal(await page.getByRole("button", { name: "Redo: add wall", exact: true }).count(), 1);
  await capture("undo-after-reload");
  await page.keyboard.press("Control+y");
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("6 walls"));

  const projectBeforeDelete = await savedProject();
  const targetWall = projectBeforeDelete.walls.find(wall =>
    projectBeforeDelete.openings.some(opening => opening.wallId === wall.id && opening.kind === "window"),
  );
  assert.ok(targetWall);
  await activateTool("Select");
  await clickWall(targetWall);
  const deleteButton = page.getByRole("button", { name: "Delete selected wall", exact: true });
  await deleteButton.scrollIntoViewIfNeeded();
  await deleteButton.click();
  const dialog = page.getByRole("dialog", { name: "Review design change" });
  await dialog.waitFor({ state: "visible" });
  const warning = await dialog.innerText();
  assert.match(warning, /hosted window/);
  await capture("wall-delete-confirmation");
  const countsBeforeCancel = await designCounts();
  await dialog.getByRole("button", { name: "Cancel change", exact: true }).click();
  assert.deepEqual(await designCounts(), countsBeforeCancel, "cancelling deletion preserves the wall and its opening");

  await deleteButton.click();
  await dialog.getByRole("button", { name: "Confirm design change", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("5 walls"));
  assert.match((await page.locator(".architect-header").innerText()), /2 openings/);
  await capture("wall-deleted-with-warning");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await openArchitect();
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("5 walls"));
  await page.locator("svg.architect-plan").click({ position: { x: 20, y: 20 } });
  assert.ok((await page.getByRole("button", { name: /Undo: remove wall/ }).count()) === 1);
  await page.keyboard.press("Control+z");
  await page.waitForFunction(() => document.querySelector(".architect-header")?.textContent.includes("6 walls"));
  assert.match((await page.locator(".architect-header").innerText()), /3 openings/);
  await capture("undo-delete-after-reload");

  assert.deepEqual(browserErrors, [], "the journey has no browser errors");
}

let failure = null;
try {
  await runJourney();
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
  const failureCapture = join(output, `${tag}-${expectRed ? "expected-red" : "failure"}.png`);
  await page.screenshot({ path: failureCapture }).catch(() => {});
  captures.push(failureCapture);
} finally {
  const report = {
    baseUrl,
    viewport: { width, height },
    pointerLockGuard: "installed before page.goto",
    expectedRed: expectRed,
    status: failure ? (expectRed && redTargetReached ? "expected-red" : "failed") : "passed",
    failure,
    escapeCoverage,
    captures,
    browserErrors,
  };
  writeFileSync(join(output, `${tag}-result.json`), JSON.stringify(report, null, 2) + "\n", "ascii");
  await browser.close();
}

if (failure) {
  if (expectRed && redTargetReached) {
    console.log(`EXPECTED RED at the missing Esc/Select behavior: ${failure}`);
  } else {
    console.error(failure);
    process.exitCode = 1;
  }
} else if (expectRed) {
  console.error("The --expect-red journey unexpectedly passed.");
  process.exitCode = 1;
} else {
  console.log(`PASS ${tag}: ${captures.length} captures; pointer-lock guard installed before navigation.`);
}
