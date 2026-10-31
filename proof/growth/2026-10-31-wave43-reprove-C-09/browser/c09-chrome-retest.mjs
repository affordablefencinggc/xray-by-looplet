// Re-run copy (2026-10-29, w-lifecycle, B-02 branch) of proof/growth/2026-10-29-wave8-reprove-C-09/browser/c09-chrome-retest.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-chrome-audit-C-09/browser/c09-chrome-retest.mjs. Outputs go to this package. Nothing else changed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "c09-connected-geometry.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8135/";
const codeCommit = process.argv[3] ?? git(["rev-parse", "HEAD"]);
const sourcePaths = [
  "src/studio/architect/precisionSession.fixture.ts",
  "src/studio/architect/architect.test.ts",
];
const fixturePath = "src/studio/architect/precisionSession.fixture.ts";
const testPath = "src/studio/architect/architect.test.ts";
const fixtureBytes = readFileSync(join(repoRoot, fixturePath));
const testBytes = readFileSync(join(repoRoot, testPath));
const sourceChanges = git(["status", "--porcelain", "--", ...sourcePaths]) ?? "";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const requiredEntities = [
  "base-left",
  "corner-h",
  "corner-v",
  "top",
  "return",
  "stem",
  "offset-base",
  "mirror-return",
  "corner-arc",
];
const evidence = {
  schema: "xray.c09.connected-geometry/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    codeCommit,
    subject: git(["log", "-1", "--format=%s"]),
    changes: sourceChanges,
  },
  fixture: {
    path: fixturePath,
    bytes: fixtureBytes.length,
    sha256: sha256(fixtureBytes),
  },
  test: {
    path: testPath,
    bytes: testBytes.length,
    sha256: sha256(testBytes),
  },
  requiredEntities,
  viewports,
  runs: [],
  screenshots: [],
  browserErrors: [],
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

function cleanText(text) {
  return String(text ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, "|")
    .replace(/\u2192/g, "->")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
}

async function fitPlan(page) {
  const fit = page.getByRole("button", { name: "Fit", exact: true });
  assert.ok((await fit.count()) > 0, "the architectural Fit control is present");
  await fit.click();
  await page.waitForTimeout(300);
}

async function planSplitValue(page) {
  const divider = page.getByRole("separator", { name: "Resize plan and 3D view" });
  const value = (await divider.count()) > 0 ? await divider.getAttribute("aria-valuenow") : null;
  return {
    layout: (page.viewportSize()?.width ?? 0) > 940 ? "split" : "stacked",
    value,
  };
}

async function widenPlan(page, percent = 75) {
  const divider = page.getByRole("separator", { name: "Resize plan and 3D view" });
  assert.equal(await divider.count(), 1, "the plan/3D divider is present");
  await divider.focus();
  for (let step = 0; step < 30; step++) {
    const value = Number(await divider.getAttribute("aria-valuenow"));
    if (value >= percent) break;
    await divider.press("ArrowRight");
    await page.waitForTimeout(25);
  }
  const value = Number(await divider.getAttribute("aria-valuenow"));
  assert.ok(
    Math.abs(value - percent) < 1,
    `plan split should be ${percent}, got ${value}`,
  );
  return value;
}

async function showPlan(page) {
  const result = await page.evaluate(() => {
    const rectOf = (element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const svg = document.querySelector('[data-entity-id="corner-arc"]')?.closest("svg");
    if (!svg) return null;
    const findScrollable = (element) => {
      let node = element.parentElement;
      while (node && node !== document.body && node !== document.documentElement) {
        const style = getComputedStyle(node);
        if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
          return node;
        }
        node = node.parentElement;
      }
      return document.scrollingElement;
    };
    const scrollable = findScrollable(svg);
    const rect = svg.getBoundingClientRect();
    const before = {
      windowY: window.scrollY,
      scrollTop: scrollable?.scrollTop ?? null,
      scrollTag: scrollable?.tagName?.toLowerCase() ?? null,
    };
    const visibleBefore = rect.top >= 0 && rect.bottom <= window.innerHeight;
    if (!visibleBefore) svg.scrollIntoView({ block: "center", inline: "nearest" });
    return {
      visibleBefore,
      before,
      after: {
        windowY: window.scrollY,
        scrollTop: scrollable?.scrollTop ?? null,
      },
      svgBefore: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      svgAfter: rectOf(svg),
      viewBox: svg.getAttribute("viewBox"),
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  });
  await page.waitForTimeout(200);
  return result;
}

async function screenshot(page, runName, file, kind) {
  const relative = "runs/" + runName + "/" + file;
  const path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const buffer = await page.screenshot({ path, fullPage: false });
  const bytes = buffer ?? readFileSync(path);
  const dimensions = pngDimensions(bytes);
  const viewport = page.viewportSize();
  assert.equal(dimensions.width, viewport.width, `${relative}: screenshot width must match the viewport`);
  assert.equal(dimensions.height, viewport.height, `${relative}: screenshot height must match the viewport`);
  const record = {
    kind,
    file: relative,
    viewport,
    bytes: bytes.length,
    sha256: sha256(bytes),
    width: dimensions.width,
    height: dimensions.height,
  };
  evidence.screenshots.push(record);
  return record;
}

function connectionDistance(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function arcPoint(arc, angle) {
  return [
    arc.center[0] + arc.radius * Math.cos(angle),
    arc.center[1] + arc.radius * Math.sin(angle),
  ];
}

function fixtureConnections(lines, arc) {
  const byId = (id) => {
    const line = lines.find((candidate) => candidate.id === id);
    if (!line) throw new Error("Missing loaded line " + id);
    return line;
  };
  const start = arcPoint(arc, arc.startAngle);
  const end = arcPoint(arc, arc.endAngle);
  const pairs = [
    ["stem.b", byId("stem").b, "base-left.a", byId("base-left").a],
    ["base-left.b", byId("base-left").b, "corner-h.a", byId("corner-h").a],
    ["corner-h.b", byId("corner-h").b, "arc.start", start],
    ["arc.end", end, "corner-v.a", byId("corner-v").a],
    ["corner-v.b", byId("corner-v").b, "top.a", byId("top").a],
    ["top.b", byId("top").b, "return.a", byId("return").a],
    ["return.b", byId("return").b, "mirror-return.b", byId("mirror-return").b],
    ["offset-base.a", byId("offset-base").a, "fixture.offset-start", [-8000, 500]],
    ["offset-base.b", byId("offset-base").b, "fixture.offset-end", [-4000, 500]],
    ["mirror-return.a", byId("mirror-return").a, "fixture.mirror-far", [7000, 3000]],
  ];
  return pairs.map(([from, a, to, b]) => ({
    from,
    to,
    distance: connectionDistance(a, b),
  }));
}

try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  evidence.browser = { channel: "chrome", headless: true, version: browser.version() };

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const runErrors = [];
    page.on("pageerror", (error) => runErrors.push("pageerror: " + error.message));
    page.on("console", (message) => {
      if (message.type() === "error") runErrors.push("console: " + message.text());
    });

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      return useStudio.getState().job.id;
    });
    const seeded = await page.evaluate(async ({ projectId }) => {
      const { connectedPrecisionFixture } = await import(
        "/src/studio/architect/precisionSession.fixture.ts"
      );
      const { loadArchitect, saveArchitect } = await import(
        "/src/studio/architect/persistence.ts"
      );
      const project = connectedPrecisionFixture(projectId);
      const saved = saveArchitect(loadArchitect(projectId, localStorage), project, localStorage);
      if (saved.error) throw new Error(saved.error);
      if (saved.blocked) throw new Error("The seeded design is blocked.");
      if (saved.value.id !== projectId) throw new Error("The seeded design identity changed.");
      return {
        revision: saved.value.revision,
        lines: saved.value.lines.length,
        arcs: saved.value.arcs.length,
        rawBytes: saved.raw?.length ?? 0,
      };
    }, { projectId: jobId });

    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await page.waitForSelector('[data-entity-id="corner-arc"]', { timeout: 60_000 });
    await page.waitForTimeout(300);
    await fitPlan(page);
    const firstLoad = await page.evaluate(() => ({
      entities: [...document.querySelectorAll("[data-entity-id]")].map((element) =>
        element.getAttribute("data-entity-id"),
      ),
      recoveryText: /could not be restored|Design was not saved|recovery must finish/i.test(
        document.body.innerText,
      ),
    }));
    for (const id of requiredEntities) {
      assert.ok(firstLoad.entities.includes(id), `first load is missing ${id}`);
    }
    assert.equal(firstLoad.recoveryText, false, "first load shows a recovery error");

    if ((page.viewportSize()?.width ?? 0) > 940) {
      await widenPlan(page, 75);
    }

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
    await page.waitForSelector('[data-entity-id="corner-arc"]', { timeout: 60_000 });
    await page.waitForTimeout(300);
    await fitPlan(page);
    const afterReload = await page.evaluate(async ({ projectId }) => {
      const { loadArchitect } = await import("/src/studio/architect/persistence.ts");
      const { useStudio } = await import("/src/studio/store.ts");
      const project = loadArchitect(projectId, localStorage);
      return {
        jobId: useStudio.getState().job.id,
        projectId: project.value.id,
        blocked: project.blocked,
        error: project.error,
        entities: [...document.querySelectorAll("[data-entity-id]")].map((element) =>
          element.getAttribute("data-entity-id"),
        ),
        recoveryText: /could not be restored|Design was not saved|recovery must finish/i.test(
          document.body.innerText,
        ),
        lines: project.value.lines.map((line) => ({
          id: line.id,
          a: line.a,
          b: line.b,
        })),
        arcs: project.value.arcs.map((arc) => ({
          id: arc.id,
          center: arc.center,
          radius: arc.radius,
          startAngle: arc.startAngle,
          endAngle: arc.endAngle,
          clockwise: arc.clockwise,
        })),
      };
    }, { projectId: jobId });
    const planSplit = await planSplitValue(page);
    const planView = await page.evaluate(() => {
      const box = (element) => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
      };
      const entities = [...document.querySelectorAll("[data-entity-id]")];
      const svg = entities[0]?.closest("svg") ?? null;
      return {
        svg: svg
          ? {
              viewBox: svg.getAttribute("viewBox"),
              preserveAspectRatio: svg.getAttribute("preserveAspectRatio"),
              box: box(svg),
            }
          : null,
        planContainer: svg?.parentElement ? box(svg.parentElement) : null,
        entities: entities.map((entity) => ({
          id: entity.getAttribute("data-entity-id"),
          tag: entity.tagName.toLowerCase(),
          box: box(entity),
          d: entity.getAttribute("d")?.slice(0, 120) ?? null,
          x1: entity.getAttribute("x1"),
          y1: entity.getAttribute("y1"),
          x2: entity.getAttribute("x2"),
          y2: entity.getAttribute("y2"),
        })),
      };
    });

    assert.equal(afterReload.jobId, jobId, "the reload changed the project identity");
    assert.equal(afterReload.projectId, jobId, "the architect project identity changed");
    assert.equal(afterReload.blocked, false, "the architect session is blocked after reload");
    assert.equal(afterReload.error, null, "the architect session reports an error after reload");
    assert.equal(afterReload.recoveryText, false, "the reloaded workspace shows a recovery error");
    for (const id of requiredEntities) {
      assert.ok(afterReload.entities.includes(id), `reload is missing ${id}`);
    }
    const arc = afterReload.arcs.find((entry) => entry.id === "corner-arc");
    assert.ok(arc, "the fillet arc was not restored");
    const connections = fixtureConnections(afterReload.lines, arc);
    for (const connection of connections) {
      assert.ok(
        connection.distance < 1e-6,
        `${connection.from} does not meet ${connection.to}: ${connection.distance}`,
      );
    }

    const splitView = (page.viewportSize()?.width ?? 0) > 940;
    const contextShot = await screenshot(
      page,
      viewport.name,
      "01-workspace.png",
      splitView ? "workspace before scrolling the plan" : "workspace with restored connected geometry",
    );
    const visiblePlan = await showPlan(page);
    assert.ok(visiblePlan, "the plan SVG is present");
    assert.ok(
      visiblePlan.svgAfter.y >= 0 &&
        visiblePlan.svgAfter.y + visiblePlan.svgAfter.height <= visiblePlan.viewport.height + 1,
      "the plan is not fully visible after scrolling",
    );
    let visibleZoom = null;
    if (!splitView) {
      const arcBox = await page.locator('[data-entity-id="corner-arc"]').boundingBox();
      assert.ok(arcBox, "the fillet arc has no screen box");
      await page.mouse.move(arcBox.x + arcBox.width / 2, arcBox.y + arcBox.height / 2);
      for (let step = 0; step < 6; step++) await page.mouse.wheel(0, -400);
      await page.waitForTimeout(400);
      visibleZoom = await showPlan(page);
      assert.ok(visibleZoom, "the plan SVG is present after zooming");
      assert.ok(
        visibleZoom.svgAfter.y >= 0 &&
          visibleZoom.svgAfter.y + visibleZoom.svgAfter.height <= visibleZoom.viewport.height + 1,
        "the plan is not fully visible after zooming",
      );
    }
    const planShot = await screenshot(
      page,
      viewport.name,
      splitView ? "02-connected-plan.png" : "02-fillet-zoom.png",
      splitView ? "connected geometry plan after scrolling" : "fillet arc after wheel zoom",
    );

    const run = {
      name: viewport.name,
      viewport: { width: viewport.width, height: viewport.height },
      jobId,
      seeded,
      firstLoad,
      afterReload,
      planSplit,
      planView,
      visiblePlan,
      visibleZoom,
      connections,
      screenshots: [contextShot.file, planShot.file],
      browserErrors: runErrors.map(cleanText),
    };
    evidence.runs.push(run);
    evidence.browserErrors.push(...runErrors.map((error) => `${viewport.name}: ${cleanText(error)}`));
    console.log(
      `[${viewport.name}] architect project ${jobId}; ${seeded.lines} lines + ${seeded.arcs} arc; ` +
        `${afterReload.entities.length} rendered entities; ${connections.length} connections; ` +
        `split=${planSplit.layout}/${planSplit.value ?? "n/a"}; ` +
        `viewBox=${planView.svg?.viewBox ?? "none"}; ` +
        `scroll=${visiblePlan ? (visiblePlan.visibleBefore ? "none" : "into-view") : "n/a"}; ` +
        `zoomScroll=${visibleZoom ? (visibleZoom.visibleBefore ? "none" : "into-view") : "n/a"}; ` +
        `zoomViewBox=${visibleZoom?.viewBox ?? "none"}; ` +
        `blocked=${afterReload.blocked}; errors=${runErrors.length}; 2 screenshots`,
    );
    await context.close();
  }

  assert.equal(evidence.runs.length, 2, "both viewports must run");
  assert.equal(evidence.screenshots.length, 4, "both viewports must capture two screenshots");
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(
    `C-09 PASS: connected geometry restored after reload at both viewports; 4 captures written for inspection`,
  );
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = cleanText(error instanceof Error ? error.message : String(error));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
