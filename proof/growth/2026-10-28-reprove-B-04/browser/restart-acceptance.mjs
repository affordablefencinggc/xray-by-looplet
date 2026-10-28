// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-21-b04-browser-restart/browser/restart-acceptance.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const sourcePackage = resolve(packageDir, "..", "2026-10-21-b04-browser-restart");
const repoRoot = resolve(packageDir, "..", "..", "..");
const fixturePath = join(sourcePackage, "fixture", "Synthetic-B04-Source.svg");
const resultPath = join(browserDir, "browser-restart.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
mkdirSync(browserDir, { recursive: true });

const svg = readFileSync(fixturePath, "utf8");
const sourceSha256 = createHash("sha256").update(Buffer.from(svg)).digest("hex");
const fixtureBytes = Buffer.byteLength(svg);
const profile = mkdtempSync(join(tmpdir(), "xray-b04-restart-profile-"));
const git = (args) => {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim();
  } catch {
    return null;
  }
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pngDimensions = (bytes) => {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("screenshot is not a PNG");
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};
const evidence = {
  schema: "xray.b04.restart-acceptance/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src"]),
  },
  fixture: {
    name: "Synthetic-B04-Source.svg",
    path: "proof/growth/2026-10-21-b04-browser-restart/fixture/Synthetic-B04-Source.svg",
    bytes: fixtureBytes,
    sha256: sourceSha256,
  },
  profile,
  profileRemoved: false,
  browser: { channel: "chrome", headless: true, persistentProfile: true },
  phases: [],
  checks: [],
  browserErrors: [],
  screenshots: [],
};
let context = null;
let page = null;

const readState = () => page.evaluate(async () => {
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
    documents: state.job.documents.map((book) => ({ ...book })),
    activeProjectId: state.activePlanProjectId,
    activePlan: state.activePlanBinary
      ? {
          documentId: state.activePlanBinary.documentId,
          name: state.activePlanBinary.name,
          sha256: state.activePlanBinary.sha256,
          bytesText: new TextDecoder().decode(state.activePlanBinary.bytes),
        }
      : null,
  };
});

const settleReady = async () => {
  const ready = page.locator('.workbench[data-hydration-status="ready"]');
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await ready.waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForTimeout(800);
    const state = await readState();
    if (state.hydrationStatus === "ready" && state.persistenceHydrated) return;
  }
  throw new Error("workspace did not reach a stable hydrated state");
};
const waitForSource = async (sha256) => {
  await page.waitForFunction(async (expected) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.job.documents.some((revision) => revision.sha256 === expected);
  }, sha256, { timeout: 30_000 });
  await page.locator('.document-preview[data-source-ready="true"]').first().waitFor({
    state: "visible",
    timeout: 30_000,
  });
};

const processIdForProfile = (profilePath) => {
  if (process.platform !== "win32") return null;
  try {
    const pattern = profilePath.replace(/'/g, "''");
    const script = `(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${pattern}*' -and $_.CommandLine -like '*--remote-debugging-*' } | Select-Object -First 1).ProcessId`;
    const value = execFileSync("powershell.exe", ["-NoProfile", "-Command", script], {
      encoding: "utf8",
      timeout: 20_000,
    }).trim();
    return value ? Number(value) : null;
  } catch {
    return null;
  }
};

async function launch(phase, viewport) {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    channel: "chrome",
    viewport,
    acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--no-sandbox", "--disable-dev-shm-usage"],
  });
  page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`console[${phase}]: ${message.text()}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`page[${phase}]: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await settleReady();
  const browser = context.browser();
  let browserVersion = null;
  let pid = processIdForProfile(profile);
  try {
    browserVersion = browser ? await browser.version() : null;
  } catch {
    // optional provenance
  }
  if (pid === null) {
    try {
      pid = browser?.process?.()?.pid ?? null;
    } catch {
      // optional provenance
    }
  }
  evidence.phases.push({ phase, viewport, pid, browserVersion, pidSource: pid ? "os" : "unavailable" });
  return { context, page };
}

async function screenshot(name) {
  const path = join(browserDir, name);
  const buffer = await page.screenshot({ path, fullPage: false });
  const bytes = buffer ?? readFileSync(path);
  const dimensions = pngDimensions(bytes);
  const record = {
    file: name,
    viewport: page.viewportSize(),
    bytes: bytes.length,
    sha256: sha256(bytes),
    ...dimensions,
  };
  evidence.screenshots.push(record);
  return record;
}

const rowText = async (locator) => (await locator.innerText()).replace(/\s+/g, " ").trim();

try {
  await launch("seed", { width: 1280, height: 800 });
  const initial = await readState();
  assert.equal(initial.hydrationStatus, "ready");
  assert.equal(initial.persistenceError, null);

  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open drawing", exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: "Synthetic-B04-Source.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(svg),
  });
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    return useStudio.getState().activePlanBinary !== null;
  });
  await waitForSource(sourceSha256);
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  });
  const projectA = await readState();
  const sourceRevision = projectA.documents.find((revision) => revision.sha256 === sourceSha256);
  assert.ok(sourceRevision, "the synthetic source should be registered");
  assert.equal(projectA.activePlan?.sha256, sourceSha256);
  assert.equal(projectA.activePlan?.bytesText, svg);
  assert.equal(projectA.activeProjectId, projectA.projectId);
  assert.equal(projectA.lastSavedJobRevision, projectA.jobRevision);
  assert.equal(projectA.jobRevision, 2, "the import should produce the saved revision 2 fixture");
  await screenshot("desktop-seeded.png");
  evidence.checks.push({
    id: "seed-synthetic-project-with-source",
    pass: true,
    projectId: projectA.projectId,
    projectName: projectA.projectName,
    revision: projectA.jobRevision,
    savedRevision: projectA.lastSavedJobRevision,
    documentId: sourceRevision.id,
    sourceName: projectA.activePlan?.name,
    sourceSha256,
  });

  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.getByLabel("New project name").fill("B04 Restart Sibling");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await page.waitForFunction(async (expected) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.job.name === expected.name && state.job.id !== expected.excludeId;
  }, { name: "B04 Restart Sibling", excludeId: projectA.projectId });
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  });
  const projectB = await readState();
  assert.equal(projectB.projectName, "B04 Restart Sibling");
  assert.notEqual(projectB.projectId, projectA.projectId);
  evidence.checks.push({
    id: "seed-sibling-project",
    pass: true,
    projectId: projectB.projectId,
    projectName: projectB.projectName,
    revision: projectB.jobRevision,
    savedRevision: projectB.lastSavedJobRevision,
  });

  const seedPid = evidence.phases.at(-1).pid;
  await context.close();
  context = null;
  page = null;
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_500));

  await launch("desktop-restart", { width: 1280, height: 800 });
  const afterDesktopRestart = await readState();
  assert.equal(afterDesktopRestart.projectId, projectB.projectId, "the last active project should restore");
  assert.equal(afterDesktopRestart.projectName, "B04 Restart Sibling");
  assert.equal(afterDesktopRestart.lastSavedJobRevision, projectB.jobRevision);
  assert.equal(afterDesktopRestart.persistenceError, null);
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  const rowA = page.locator(`li[data-project-id="${projectA.projectId}"]`);
  const rowB = page.locator(`li[data-project-id="${projectB.projectId}"]`);
  await rowA.waitFor();
  await rowB.waitFor();
  const desktopRows = [
    { id: projectA.projectId, name: projectA.projectName, text: await rowText(rowA) },
    { id: projectB.projectId, name: projectB.projectName, text: await rowText(rowB) },
  ];
  assert.ok(desktopRows[0].text.includes(projectA.projectName), "desktop library row A should name the source project");
  assert.match(desktopRows[0].text, /Revision 2/, "desktop library row A should show revision 2");
  assert.ok(desktopRows[1].text.includes("B04 Restart Sibling"), "desktop library row B should name the sibling");
  assert.match(desktopRows[1].text, /Revision 1/, "desktop library row B should show revision 1");
  await screenshot("desktop-project-library.png");
  await rowA.getByRole("button", { name: "Open", exact: true }).click();
  await page.waitForFunction(async (expected) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.job.id === expected && state.activePlanBinary !== null;
  }, projectA.projectId);
  await waitForSource(sourceSha256);
  await page.waitForFunction(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const state = useStudio.getState();
    return state.lastSavedJobRevision === state.job.revision && state.persistenceError === null;
  });
  const reopenedA = await readState();
  assert.equal(reopenedA.projectId, projectA.projectId);
  assert.equal(reopenedA.jobRevision, 2);
  assert.equal(reopenedA.lastSavedJobRevision, 2);
  assert.equal(reopenedA.activePlan?.sha256, sourceSha256);
  assert.equal(reopenedA.activePlan?.bytesText, svg);
  assert.ok(reopenedA.documents.some((revision) => revision.id === sourceRevision.id && revision.sha256 === sourceSha256));
  await screenshot("desktop-reopened-project.png");
  evidence.checks.push({
    id: "desktop-restart-reopens-latest-revision-and-source",
    pass: true,
    restoredSibling: afterDesktopRestart.projectId,
    projectId: reopenedA.projectId,
    projectName: reopenedA.projectName,
    revision: reopenedA.jobRevision,
    savedRevision: reopenedA.lastSavedJobRevision,
    documentId: reopenedA.activePlan?.documentId,
    sourceName: reopenedA.activePlan?.name,
    sourceSha256,
    libraryRows: desktopRows,
  });

  const desktopPid = evidence.phases.at(-1).pid;
  await context.close();
  context = null;
  page = null;
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_500));

  await launch("tablet-restart", { width: 834, height: 1112 });
  await waitForSource(sourceSha256);
  const afterTabletRestart = await readState();
  assert.equal(afterTabletRestart.projectId, projectA.projectId, "the reopened project should be the last active project");
  assert.equal(afterTabletRestart.jobRevision, 2);
  assert.equal(afterTabletRestart.lastSavedJobRevision, 2);
  assert.equal(afterTabletRestart.activePlan?.sha256, sourceSha256);
  assert.equal(afterTabletRestart.activePlan?.bytesText, svg);
  await screenshot("tablet-reopened-project.png");
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  const tabletRowA = page.locator(`li[data-project-id="${projectA.projectId}"]`);
  const tabletRowB = page.locator(`li[data-project-id="${projectB.projectId}"]`);
  await tabletRowA.waitFor();
  await tabletRowB.waitFor();
  const tabletRows = [
    { id: projectA.projectId, name: projectA.projectName, text: await rowText(tabletRowA) },
    { id: projectB.projectId, name: projectB.projectName, text: await rowText(tabletRowB) },
  ];
  assert.match(tabletRows[0].text, /Open now/, "tablet library row A should be the open project");
  assert.match(tabletRows[0].text, /Revision 2/, "tablet library row A should show revision 2");
  assert.match(tabletRows[1].text, /Revision 1/, "tablet library row B should show revision 1");
  await screenshot("tablet-project-library.png");
  evidence.checks.push({
    id: "tablet-restart-reopens-latest-revision-and-source",
    pass: true,
    projectId: afterTabletRestart.projectId,
    projectName: afterTabletRestart.projectName,
    revision: afterTabletRestart.jobRevision,
    savedRevision: afterTabletRestart.lastSavedJobRevision,
    documentId: afterTabletRestart.activePlan?.documentId,
    sourceName: afterTabletRestart.activePlan?.name,
    sourceSha256,
    libraryRows: tabletRows,
  });

  const tabletPid = evidence.phases.at(-1).pid;
  assert.deepEqual(evidence.browserErrors, [], `browser errors: ${evidence.browserErrors.join("; ")}`);
  evidence.checks.push({ id: "browser-errors", pass: true, count: 0 });
  const pidsPresent = [seedPid, desktopPid, tabletPid].every((pid) => Number.isInteger(pid));
  if (pidsPresent) {
    assert.notEqual(seedPid, desktopPid, "desktop restart should be a new browser process");
    assert.notEqual(desktopPid, tabletPid, "tablet restart should be a new browser process");
    assert.notEqual(seedPid, tabletPid, "seed and tablet restart should be different browser processes");
  }
  evidence.restart = {
    seedPid,
    desktopPid,
    tabletPid,
    sameProfile: true,
    browserClosedBetweenPhases: true,
    pidEvidence: pidsPresent ? "distinct OS browser PIDs" : "OS PIDs unavailable; close/relaunch phases are explicit",
  };
  evidence.finalState = {
    projectA: {
      id: projectA.projectId,
      name: projectA.projectName,
      revision: projectA.jobRevision,
      documentId: sourceRevision.id,
      sourceName: projectA.activePlan?.name,
      sha256: sourceSha256,
    },
    projectB: {
      id: projectB.projectId,
      name: projectB.projectName,
      revision: projectB.jobRevision,
    },
  };
  evidence.result = "PASS";

  await context.close();
  context = null;
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_000));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      rmSync(profile, { recursive: true, force: true });
      evidence.profileRemoved = true;
      break;
    } catch {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 500));
    }
  }
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify({
    result: "PASS",
    source: evidence.source,
    fixture: evidence.fixture,
    phases: evidence.phases,
    restart: evidence.restart,
    checks: evidence.checks.map((check) => check.id),
    screenshots: evidence.screenshots,
    profileRemoved: evidence.profileRemoved,
  }, null, 2));
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (page) {
    evidence.failureUrl = page.url();
    await page.screenshot({ path: join(browserDir, "failure.png"), fullPage: false }).catch(() => {});
  }
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, `${JSON.stringify(evidence, null, 2)}\n`);
  console.error(JSON.stringify(evidence, null, 2));
  process.exitCode = 1;
} finally {
  if (context) await context.close().catch(() => {});
}
