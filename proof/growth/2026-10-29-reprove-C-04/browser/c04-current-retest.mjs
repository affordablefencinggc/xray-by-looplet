// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-chrome-audit-C-04/browser/c04-current-retest.mjs. Outputs go to this package. Nothing else changed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageDir = resolve(scriptDir, "..");
const repoRoot = resolve(packageDir, "..", "..", "..");
const dependencyRoot = process.env.XRAY_DEPENDENCY_ROOT ?? "C:\\repos\\xray-engine";
const { chromium } = createRequire(join(dependencyRoot, "package.json"))("playwright");
const baseUrl = process.env.XRAY_BASE_URL ?? "http://127.0.0.1:8080/";
const cdpEndpoint = process.env.XRAY_CDP_ENDPOINT ?? "http://127.0.0.1:9355";
const runs = [
  { name: "desktop-1280x800-r3", viewport: { width: 1280, height: 800 } },
  { name: "tablet-834x1112-r3", viewport: { width: 834, height: 1112 } },
];
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const rad = (degrees) => degrees * Math.PI / 180;
const evidence = {
  schema: "xray.c04.chrome-retest/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  browser: "Chrome over existing CDP endpoint; isolated incognito contexts per viewport",
  browserVersion: null,
  baseUrl,
  networkPolicy: {
    loopback: "allowed",
    staticFontHosts: ["fonts.googleapis.com", "fonts.gstatic.com"],
    externalScripts: "fulfilled with an empty JavaScript body; not fetched or executed",
    allOtherExternalRequests: "blocked",
  },
  sourceCommit: git(["rev-parse", "HEAD"]),
  sourceTreeClean: git(["status", "--porcelain", "--", "src/studio/architect/precision.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/typedEntry.test.ts"]) === "",
  sourceFiles: [
    "src/studio/architect/precision.ts",
    "src/studio/architect/ArchitectWorkspace.tsx",
    "src/studio/architect/typedEntry.test.ts",
  ],
  dependencyRoot,
  runs: [],
};

const pngInfo = (bytes) => {
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

async function runOne(browser, spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], consoleErrors: [], pageErrors: [], allowedStaticRequests: [], stubbedExternalScripts: [], blockedExternalRequests: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, isMobile: false, hasTouch: false, acceptDownloads: false });
  await context.route("**/*", async (route) => {
    const requestUrl = route.request().url();
    let parsed;
    try { parsed = new URL(requestUrl); }
    catch { run.blockedExternalRequests.push({ url: requestUrl, reason: "invalid-url" }); return route.abort(); }
    if (["127.0.0.1", "localhost"].includes(parsed.hostname)) return route.continue();
    if (["fonts.googleapis.com", "fonts.gstatic.com"].includes(parsed.hostname) && route.request().method() === "GET") {
      run.allowedStaticRequests.push({ origin: parsed.origin, path: parsed.pathname, resourceType: route.request().resourceType() });
      return route.continue();
    }
    if (route.request().method() === "GET" && route.request().resourceType() === "script") {
      run.stubbedExternalScripts.push({ origin: parsed.origin, path: parsed.pathname, reason: "external code not fetched or executed during isolated QA" });
      return route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
    }
    run.blockedExternalRequests.push({ origin: parsed.origin, path: parsed.pathname, method: route.request().method(), resourceType: route.request().resourceType() });
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (message) => { if (message.type() === "error") run.consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => run.pageErrors.push(error.message));
  page.on("requestfailed", (request) => {
    if (["127.0.0.1", "localhost"].includes(new URL(request.url()).hostname)) {
      run.consoleErrors.push(`loopback request failed: ${request.method()} ${new URL(request.url()).pathname} (${request.failure()?.errorText ?? "unknown"})`);
    }
  });

  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "attached", timeout: 30_000 });
  const entry = page.getByLabel("Exact drawing length mm", { exact: true });
  const plan = page.locator("svg.architect-plan");
  const walls = () => page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) => /^xray:architect:v1:[^:]+$/.test(item));
    if (!key) return [];
    const value = JSON.parse(localStorage.getItem(key));
    return (value.walls ?? []).map((wall) => ({ a: wall.a, b: wall.b }));
  });
  const wallLength = (wall) => Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  const wallAngle = (wall) => Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]) * 180 / Math.PI;
  const near = (actual, expected, tolerance, label) => assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);
  const check = (id, details) => run.checks.push({ id, pass: true, ...details });
  const alert = () => page.locator(".arch-error[role=alert]");
  const waitForWallCount = async (count) => page.waitForFunction((expected) => {
    const key = Object.keys(localStorage).find((item) => /^xray:architect:v1:[^:]+$/.test(item));
    if (!key) return expected === 0;
    return (JSON.parse(localStorage.getItem(key)).walls ?? []).length === expected;
  }, count, { timeout: 10_000 });
  const type = async (text, expectedCount) => {
    await entry.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
    if (expectedCount !== null) await waitForWallCount(expectedCount);
    else await alert().waitFor({ state: "visible" });
  };
  const screenshot = async (file, label) => {
    await plan.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const path = join(runDir, file);
    const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: spec.viewport, bytes: bytes.length, sha256: sha256(bytes), ...pngInfo(bytes) });
  };

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await settle();
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await plan.waitFor({ state: "visible" });
    assert.deepEqual(await walls(), [], "each isolated context starts with an empty design");
    await page.getByRole("button", { name: "Wall", exact: true }).click();

    await type("0,0", 0);
    await type("4500<30", 1);
    let currentWalls = await walls();
    assert.equal(currentWalls.length, 1);
    near(wallLength(currentWalls[0]), 4500, 0.01, "typed 4500<30 length");
    near(wallAngle(currentWalls[0]), 30, 1e-4, "typed angle");
    near(currentWalls[0].a[0], 0, 1e-6, "typed start x");
    near(currentWalls[0].a[1], 0, 1e-6, "typed start y");
    near(currentWalls[0].b[0], 4500 * Math.cos(rad(30)), 0.001, "typed end x");
    near(currentWalls[0].b[1], 4500 * Math.sin(rad(30)), 0.001, "typed end y");
    await screenshot("01-length-and-angle.png", "A wall typed from 0,0 then 4500<30 measures 4500 mm at 30 degrees");
    check("length-and-angle", { wall: currentWalls[0], length: wallLength(currentWalls[0]), angle: wallAngle(currentWalls[0]) });

    await type("@-800,600", 2);
    currentWalls = await walls();
    near(currentWalls[1].b[0] - currentWalls[1].a[0], -800, 0.001, "relative dx");
    near(currentWalls[1].b[1] - currentWalls[1].a[1], 600, 0.001, "relative dy");
    near(wallLength(currentWalls[1]), 1000, 0.001, "relative wall length");
    assert.deepEqual(currentWalls[1].a, currentWalls[0].b, "relative wall joins the prior point");
    await screenshot("02-relative-offset.png", "A wall typed as @-800,600 keeps the negative X offset and joins the previous endpoint");
    check("relative-offset", { wall: currentWalls[1], length: wallLength(currentWalls[1]) });

    await type("3000<-90", 3);
    currentWalls = await walls();
    near(wallLength(currentWalls[2]), 3000, 0.01, "negative-angle wall length");
    near(wallAngle(currentWalls[2]), -90, 1e-4, "negative angle");
    await type("1200,3400", 4);
    currentWalls = await walls();
    assert.deepEqual(currentWalls[3].b, [1200, 3400], "absolute coordinates are stored exactly");
    check("negative-angle-and-absolute", { walls: currentWalls.slice(2, 4) });

    const countBeforeRefusals = currentWalls.length;
    await type("abc", null);
    const refusal = await alert().innerText();
    assert.match(refusal, /Type a length/);
    await type("@0,0", null);
    assert.match(await alert().innerText(), /places nothing/);
    await type("0", null);
    assert.match(await alert().innerText(), /greater than 0/);
    assert.equal((await walls()).length, countBeforeRefusals, "refusals add no wall");
    await alert().evaluate((element) => element.scrollIntoView({ block: "center" }));
    {
      const path = join(runDir, "03-refused-entry.png");
      const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
      run.screenshots.push({ file: `runs/${spec.name}/03-refused-entry.png`, label: "The visible drafting alert explains the invalid entry and no wall is added", viewport: spec.viewport, bytes: bytes.length, sha256: sha256(bytes), ...pngInfo(bytes) });
    }
    check("refusals", { firstMessage: refusal, wallCount: countBeforeRefusals });
    await alert().getByRole("button", { name: "Dismiss drafting error" }).click();

    await page.locator(".arch-precision select").first().selectOption("polar");
    const angleInput = page.locator(".arch-precision input[type=number]").first();
    await angleInput.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("30");
    await page.keyboard.press("Tab");
    await plan.evaluate((element) => element.scrollIntoView({ block: "center" }));
    const planBox = await plan.boundingBox();
    const lastPoint = (await walls()).at(-1).b;
    const toScreen = (point) => plan.evaluate((svg, modelPoint) => {
      const screenPoint = new DOMPoint(modelPoint[0], modelPoint[1]).matrixTransform(svg.getScreenCTM());
      return { x: screenPoint.x, y: screenPoint.y };
    }, point);
    const toModel = (screenPoint) => plan.evaluate((svg, point) => {
      const modelPoint = new DOMPoint(point.x, point.y).matrixTransform(svg.getScreenCTM().inverse());
      return [modelPoint.x, modelPoint.y];
    }, screenPoint);
    const start = await toScreen(lastPoint);
    const aim = { x: start.x + 200 * Math.cos(rad(40)), y: start.y + 200 * Math.sin(rad(40)) };
    assert.ok(aim.x > planBox.x && aim.x < planBox.x + planBox.width && aim.y > planBox.y && aim.y < planBox.y + planBox.height && aim.y < spec.viewport.height && start.y > 0,
      `aim point must stay on the visible plan: ${JSON.stringify({ aim, planBox })}`);
    const aimModel = await toModel(aim);
    const aimAngle = Math.atan2(aimModel[1] - lastPoint[1], aimModel[0] - lastPoint[0]) * 180 / Math.PI;
    const expectedAngle = Math.round(aimAngle / 30) * 30;
    await page.mouse.move(start.x, start.y);
    await page.mouse.move(aim.x, aim.y, { steps: 6 });
    await type("2500", 5);
    currentWalls = await walls();
    const aimedWall = currentWalls.at(-1);
    assert.deepEqual(aimedWall.a, lastPoint, "the aimed wall starts at the previous endpoint");
    near(wallLength(aimedWall), 2500, 0.01, "polar-aimed length");
    near(wallAngle(aimedWall), expectedAngle, 1e-3, `mouse aim at ${aimAngle.toFixed(2)} degrees snaps to ${expectedAngle}`);
    await screenshot("04-aimed-length.png", "A 2500 mm entry follows the real pointer aim and snaps to the 30 degree polar step");
    check("length-along-polar-aim", { wall: aimedWall, length: wallLength(aimedWall), angle: wallAngle(aimedWall), aimAngle, snappedTo: expectedAngle });

    const beforeReload = await walls();
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle();
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await plan.waitFor({ state: "visible" });
    assert.deepEqual(await walls(), beforeReload, "typed walls persist exactly after reload");
    await screenshot("05-after-reload.png", "All five typed walls are unchanged after a page reload");
    check("reload", { wallCount: beforeReload.length, walls: beforeReload });
  } finally {
    await context.close();
  }
}

const browser = await chromium.connectOverCDP(cdpEndpoint, { timeout: 15_000 });
evidence.browserVersion = browser.version();
try {
  for (const run of runs) await runOne(browser, run);
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  const target = join(packageDir, "browser", "browser-results-r3.json");
  writeFileSync(target, `${JSON.stringify(evidence, null, 2)}\n`);
}

for (const run of evidence.runs) {
  assert.deepEqual(run.consoleErrors, [], `${run.name} console errors`);
  assert.deepEqual(run.pageErrors, [], `${run.name} page errors`);
  assert.deepEqual(run.blockedExternalRequests, [], `${run.name} attempted external requests`);
  assert.equal(run.checks.length, 6, `${run.name} check count`);
  assert.equal(run.screenshots.length, 5, `${run.name} screenshot count`);
}
console.log(`C-04 current Chrome retest passed at ${runs.map((run) => run.name).join(" and ")}.`);
