// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-C-14/browser/undo-history.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-21-c14-undo-history/browser/undo-history.mjs. Changes: outputs go to this package; fixtures are read from the original package. Two harness fixes: (1) the Undo and Redo buttons are found by their new labels ("Undo: <change>", 5e849c1c). (2) each line pick is converted to screen coordinates just before it is made. Assertions unchanged.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const sourcePackage = resolve(packageDir, "..", "2026-10-21-c14-undo-history");
const repoRoot = resolve(packageDir, "..", "..", "..");
const fixturePath = join(sourcePackage, "fixture", "C14-Synthetic-Undo-Fixture.json");
const resultPath = join(browserDir, "undo-history.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtureText = readFileSync(fixturePath, "utf8");
const fixture = JSON.parse(fixtureText);
const seedLineId = "c14-line-seed";
const secondLine = { start: [-1500, 1200], end: [1500, 1200] };

const evidence = {
  schema: "xray.c14.undo-history/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src"]) ?? "",
  },
  fixture: {
    name: "C14-Synthetic-Undo-Fixture.json",
    path: "proof/growth/2026-10-21-c14-undo-history/fixture/C14-Synthetic-Undo-Fixture.json",
    bytes: Buffer.byteLength(fixtureText),
    sha256: sha256(Buffer.from(fixtureText)),
    placeholder: "<runtime-job-id>",
    seedLineId,
  },
  browser: { channel: "chrome", headless: true, version: null },
  runs: [],
  browserErrors: [],
  screenshots: [],
  result: "RUNNING",
};
let browser = null;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim();
  } catch {
    return null;
  }
}

function pngDimensions(bytes) {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("screenshot is not a PNG");
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function assertNearPoint(actual, expected, label) {
  assert.ok(
    Array.isArray(actual) && actual.length === 2,
    `${label}: expected a two-dimensional point, got ${JSON.stringify(actual)}`,
  );
  assert.ok(
    Math.abs(actual[0] - expected[0]) <= 2 && Math.abs(actual[1] - expected[1]) <= 2,
    `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
  );
}

async function readState(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return {
      projectId: state.job.id,
      projectName: state.job.name,
      jobRevision: state.job.revision,
      lastSavedJobRevision: state.lastSavedJobRevision,
      persistenceError: state.persistenceError,
      hydrationStatus: state.hydrationStatus,
      persistenceHydrated: state.persistenceHydrated,
    };
  });
}

async function settleReady(page) {
  const ready = page.locator('.workbench[data-hydration-status="ready"]');
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await ready.waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(800);
    const state = await readState(page);
    if (state.hydrationStatus === "ready" && state.persistenceHydrated) return state;
  }
  throw new Error("workspace did not reach a stable hydrated state");
}

async function seedProject(page, jobId, projectText) {
  await page.evaluate(
    ({ id, text }) => {
      const projectKey = "xray:architect:v1:" + encodeURIComponent(id);
      const historyKey = "xray:architect:history:v1:" + encodeURIComponent(id);
      localStorage.setItem(projectKey, text);
      localStorage.removeItem(historyKey);
    },
    { id: jobId, text: projectText },
  );
}

async function openArchitect(page) {
  const plan = page.locator('svg[aria-label="Editable architectural plan"]').first();
  const design = page.getByRole("button", { name: "Design", exact: true });
  await design.waitFor({ state: "visible", timeout: 20_000 });
  await design.click();
  await page.waitForTimeout(500);
  const open = page.getByRole("button", { name: "Architectural workspace", exact: true });
  if ((await open.count()) > 0) {
    try {
      await open.first().click({ timeout: 5_000 });
      await page.waitForTimeout(500);
    } catch {
      // The workspace may already be the active surface.
    }
  }
  await plan.waitFor({ state: "visible", timeout: 30_000 });
  return plan;
}

async function drawSecondLine(page) {
  const lineTool = page.getByRole("button", { name: "Line", exact: true });
  await lineTool.waitFor({ state: "visible", timeout: 15_000 });
  await lineTool.click();
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await page.waitForTimeout(400);
  const points = await page.evaluate(async () => {
    const svg = document.querySelector('svg[aria-label="Editable architectural plan"]');
    if (!svg) throw new Error("plan svg missing");
    svg.scrollIntoView({ block: "center" });
    await new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame)));
    const matrix = svg.getScreenCTM();
    const rect = svg.getBoundingClientRect();
    const screen = (x, y) => {
      const point = new DOMPoint(x, y).matrixTransform(matrix);
      return { x: Math.round(point.x * 10000) / 10000, y: Math.round(point.y * 10000) / 10000 };
    };
    return {
      start: screen(-1500, 1200),
      end: screen(1500, 1200),
      viewBox: svg.getAttribute("viewBox"),
      svg: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      scrollY: window.scrollY,
    };
  });
  // Harness fix (2026-10-28 re-proof): the plan can move on screen after the first pick (at 834x1112 the second pick
  // landed 24 mm off), so each pick is converted from model to screen coordinates just before it is made.
  points.shiftAfterFirstPick = null;
  for (const [index, model] of [[-1500, 1200], [1500, 1200]].entries()) {
    const point = await page.evaluate(([x, y]) => { const svg = document.querySelector("svg[aria-label=\"Editable architectural plan\"]"); const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, model);
    if (index === 1) points.shiftAfterFirstPick = { dx: point.x - points.end.x, dy: point.y - points.end.y };
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(
    () => document.querySelector(".architect-workspace")?.getAttribute("data-design-revision") === "2",
    null,
    { timeout: 15_000 },
  );
  return points;
}

async function readArchitect(page, jobId) {
  return page.evaluate((id) => {
    const projectKey = "xray:architect:v1:" + encodeURIComponent(id);
    const historyKey = "xray:architect:history:v1:" + encodeURIComponent(id);
    const rawProject = localStorage.getItem(projectKey);
    if (rawProject === null) throw new Error("architect project is missing from localStorage");
    const project = JSON.parse(rawProject);
    const rawHistory = localStorage.getItem(historyKey);
    const history = rawHistory === null ? null : JSON.parse(rawHistory);
    const workspace = document.querySelector(".architect-workspace");
    const undoButton = document.querySelector('button[aria-label^="Undo: "]') /* harness fix: label is now "Undo: <change>" since 5e849c1c */;
    const redoButton = document.querySelector('button[aria-label^="Redo: "]');
    return {
      project: {
        id: project.id,
        revision: project.revision,
        name: project.name,
        lineCount: project.lines.length,
        lineIds: project.lines.map((line) => line.id),
        lines: project.lines.map((line) => ({ id: line.id, a: line.a, b: line.b })),
      },
      history:
        history === null
          ? null
          : {
              projectId: history.projectId,
              baseRevision: history.baseRevision,
              undo: history.undo.length,
              redo: history.redo.length,
              undoRevisions: history.undo.map((snapshot) => snapshot.revision),
              redoRevisions: history.redo.map((snapshot) => snapshot.revision),
            },
      ui: {
        designRevision: workspace?.getAttribute("data-design-revision") ?? null,
        undoDisabled: undoButton?.disabled ?? null,
        redoDisabled: redoButton?.disabled ?? null,
      },
    };
  }, jobId);
}

async function screenshot(page, runName, file) {
  const relative = "runs/" + runName + "/" + file;
  const path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const buffer = await page.screenshot({ path, fullPage: false });
  const bytes = buffer ?? readFileSync(path);
  const record = {
    file: relative,
    viewport: page.viewportSize(),
    bytes: bytes.length,
    sha256: sha256(bytes),
    ...pngDimensions(bytes),
  };
  evidence.screenshots.push(record);
  return record;
}

async function runViewport({ name, viewport }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`console[${name}]: ${message.text()}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`page[${name}]: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  const ready = await settleReady(page);
  const jobId = ready.projectId;
  const project = { ...structuredClone(fixture), id: jobId };
  const projectText = JSON.stringify(project);
  await seedProject(page, jobId, projectText);
  await openArchitect(page);

  const live3d = page.getByRole("checkbox", { name: "Live 3D" });
  await live3d.waitFor({ state: "visible", timeout: 15_000 });
  if (await live3d.isChecked()) await live3d.click();

  const beforeDraw = await readArchitect(page, jobId);
  assert.equal(beforeDraw.project.id, jobId);
  assert.equal(beforeDraw.project.revision, 1);
  assert.deepEqual(beforeDraw.project.lineIds, [seedLineId]);
  assert.equal(beforeDraw.history, null, "a freshly seeded project must not inherit an old history");
  assert.equal(beforeDraw.ui.designRevision, "1");
  assert.equal(beforeDraw.ui.undoDisabled, true);
  assert.equal(beforeDraw.ui.redoDisabled, true);

  const points = await drawSecondLine(page);
  await openArchitect(page);
  const afterEdit = await readArchitect(page, jobId);
  assert.equal(afterEdit.project.revision, 2);
  assert.equal(afterEdit.project.lineCount, 2);
  assert.deepEqual(afterEdit.project.lineIds.slice(0, 1), [seedLineId]);
  const drawnLine = afterEdit.project.lines.find((line) => line.id !== seedLineId);
  assert.ok(drawnLine, "the pointer interaction should add a line");
  assertNearPoint(drawnLine.a, secondLine.start, "drawn line start");
  assertNearPoint(drawnLine.b, secondLine.end, "drawn line end");
  assert.equal(afterEdit.history?.projectId, jobId);
  assert.equal(afterEdit.history?.baseRevision, 2);
  assert.deepEqual(afterEdit.history?.undoRevisions, [1]);
  assert.deepEqual(afterEdit.history?.redoRevisions, []);
  assert.equal(afterEdit.ui.designRevision, "2");
  assert.equal(afterEdit.ui.undoDisabled, false);
  assert.equal(afterEdit.ui.redoDisabled, true);
  await page.locator(".architect-workspace").focus();
  const afterEditShot = await screenshot(page, name, "01-after-edit.png");

  await page.reload({ waitUntil: "domcontentloaded" });
  const reloadedState = await settleReady(page);
  assert.equal(reloadedState.projectId, jobId, "the page reload must keep the same project");
  await openArchitect(page);
  const afterReload = await readArchitect(page, jobId);
  assert.equal(afterReload.project.revision, 2);
  assert.deepEqual(afterReload.project.lineIds, afterEdit.project.lineIds);
  assert.equal(afterReload.history?.baseRevision, 2);
  assert.deepEqual(afterReload.history?.undoRevisions, [1]);
  assert.deepEqual(afterReload.history?.redoRevisions, []);
  assert.equal(afterReload.ui.designRevision, "2");
  assert.equal(afterReload.ui.undoDisabled, false, "the restored undo stack should enable undo");
  assert.equal(afterReload.ui.redoDisabled, true);
  await page.locator(".architect-workspace").focus();
  const afterReloadShot = await screenshot(page, name, "02-after-reload.png");

  await page.locator(".architect-workspace").focus();
  await page.keyboard.press("Control+z");
  await page.waitForFunction(
    () => document.querySelector(".architect-workspace")?.getAttribute("data-design-revision") === "3",
    null,
    { timeout: 15_000 },
  );
  const afterUndo = await readArchitect(page, jobId);
  assert.equal(afterUndo.project.revision, 3);
  assert.deepEqual(afterUndo.project.lineIds, [seedLineId]);
  assert.equal(afterUndo.history?.baseRevision, 3);
  assert.deepEqual(afterUndo.history?.undoRevisions, []);
  assert.deepEqual(afterUndo.history?.redoRevisions, [2]);
  assert.equal(afterUndo.ui.designRevision, "3");
  assert.equal(afterUndo.ui.undoDisabled, true);
  assert.equal(afterUndo.ui.redoDisabled, false, "the undo should leave a redo step");
  const afterUndoShot = await screenshot(page, name, "03-after-undo.png");

  await page.locator(".architect-workspace").focus();
  await page.keyboard.press("Control+y");
  await page.waitForFunction(
    () => document.querySelector(".architect-workspace")?.getAttribute("data-design-revision") === "4",
    null,
    { timeout: 15_000 },
  );
  const afterRedo = await readArchitect(page, jobId);
  assert.equal(afterRedo.project.revision, 4);
  assert.deepEqual(afterRedo.project.lineIds, afterEdit.project.lineIds);
  const redoneLine = afterRedo.project.lines.find((line) => line.id === drawnLine.id);
  assert.ok(redoneLine, "the redo should restore the same drawn line");
  assertNearPoint(redoneLine.a, secondLine.start, "redone line start");
  assertNearPoint(redoneLine.b, secondLine.end, "redone line end");
  assert.equal(afterRedo.history?.baseRevision, 4);
  assert.deepEqual(afterRedo.history?.undoRevisions, [3]);
  assert.deepEqual(afterRedo.history?.redoRevisions, []);
  assert.equal(afterRedo.ui.designRevision, "4");
  assert.equal(afterRedo.ui.undoDisabled, false);
  assert.equal(afterRedo.ui.redoDisabled, true);
  const afterRedoShot = await screenshot(page, name, "04-after-redo.png");

  evidence.runs.push({
    name,
    viewport,
    jobId,
    seededProject: {
      bytes: Buffer.byteLength(projectText),
      sha256: sha256(Buffer.from(projectText)),
      revision: 1,
      lineId: seedLineId,
    },
    draw: {
      tool: "Line",
      pointer: "mouseMove/mouseDown/mouseUp",
      intent: secondLine,
      points,
      viewBox: points.viewBox,
    },
    beforeDraw,
    afterEdit,
    afterReload,
    afterUndo,
    afterRedo,
    keyboardEvents: ["Control+z", "Control+y"],
    screenshots: [afterEditShot.file, afterReloadShot.file, afterUndoShot.file, afterRedoShot.file],
  });
  console.log(
    `[${name}] edit r${afterEdit.project.revision}, reload r${afterReload.project.revision}, undo r${afterUndo.project.revision}, redo r${afterRedo.project.revision}`,
  );
  await context.close();
}

try {
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-first-run", "--no-default-browser-check", "--no-sandbox", "--disable-dev-shm-usage"],
  });
  evidence.browser.version = await browser.version();
  await runViewport({ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } });
  await runViewport({ name: "tablet-834x1112", viewport: { width: 834, height: 1112 } });
  assert.deepEqual(evidence.browserErrors, [], "the browser must have no console or page errors");
  evidence.result = "PASS";
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("C-14 PASS: 2 viewports, 8 screenshots, keyboard undo/redo survived reload");
  process.exitCode = 0;
} catch (error) {
  evidence.result = "FAIL";
  evidence.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
