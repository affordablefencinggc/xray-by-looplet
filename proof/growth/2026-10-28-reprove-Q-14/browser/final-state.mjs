// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-21-q14-honest-capability-states/browser/final-state.mjs. Changes: outputs go to this package; fixtures are read from the original package. One harness fix: the partial representative is Q-02 (Q-01 has since become verified). Assertions otherwise unchanged.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const sourcePackage = resolve(packageDir, "..", "2026-10-21-q14-honest-capability-states");
const repoRoot = resolve(packageDir, "..", "..", "..");
const reportPath = join(repoRoot, "public", "industry-coverage", "index.html");
const cataloguePath = join(repoRoot, "public", "industry-coverage", "catalogue.json");
const checklistPath = join(repoRoot, "PROFESSIONAL-A-Z-CHECKLIST.md");
const resultPath = join(browserDir, "final-state.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const reportUrl = new URL("industry-coverage/index.html", baseUrl.endsWith("/") ? baseUrl : baseUrl + "/").href;
const codeCommit = "267b45af7473d862683cac11a5f73a60892ace79";
const sourcePaths = [
  "planning/professional-coverage/assessment.mjs",
  "planning/professional-coverage/generate.mjs",
  "planning/professional-coverage/assessment.test.mjs",
  "planning/professional-coverage/audit-crosswalk.test.mjs",
  "planning/professional-coverage/public-assets.test.mjs",
  "PROFESSIONAL-A-Z-CHECKLIST.md",
  "public/industry-coverage/index.html",
  "public/industry-coverage/catalogue.json",
  "public/industry-coverage/requirements.csv",
];
const requiredStates = ["planned", "partial", "failed", "verified"];
const stateLabels = { verified: "Verified", partial: "Partial", planned: "Planned", failed: "Failed" };
const representatives = { planned: "Q-05", partial: "Q-02", failed: "Q-13", verified: "Q-14" }; // harness fix: Q-01 is verified since 10-21, so the partial example is now Q-02
const stateNames = ["verified", "partial", "planned", "gap", "dependency-blocked", "failed", "in-progress", "not-assessed"];
const reportText = readFileSync(reportPath, "utf8");
const catalogueText = readFileSync(cataloguePath, "utf8");
const checklistText = readFileSync(checklistPath, "utf8").replace(/\r\n/g, "\n");
const catalogue = JSON.parse(catalogueText);
const items = catalogue.categories.flatMap((category) => category.items);
const stateCounts = Object.fromEntries(
  stateNames.map((state) => [state, items.filter((item) => item.state === state).length]),
);
const checkedCount = items.filter((item) => item.checked).length;
const q05 = items.find((item) => item.id === "Q-05");
const q14 = items.find((item) => item.id === "Q-14");
const sourceChanges = git(["status", "--porcelain", "--", ...sourcePaths]) ?? "";

const evidence = {
  schema: "xray.q14.four-state-visibility/v1",
  phase: "final",
  baseUrl,
  reportUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    codeCommit,
    subject: git(["log", "-1", "--format=%s"]),
    changes: sourceChanges,
  },
  report: {
    path: "public/industry-coverage/index.html",
    bytes: Buffer.byteLength(reportText),
    sha256: sha256(Buffer.from(reportText)),
    cataloguePath: "public/industry-coverage/catalogue.json",
    catalogueBytes: Buffer.byteLength(catalogueText),
    catalogueSha256: sha256(Buffer.from(catalogueText)),
    catalogueRevision: catalogue.revision,
    checklistPath: "PROFESSIONAL-A-Z-CHECKLIST.md",
    checklistBytes: Buffer.byteLength(checklistText),
    checklistSha256: sha256(Buffer.from(checklistText)),
  },
  expected: {
    requirements: items.length,
    checked: checkedCount,
    stateCounts,
    requiredStates,
    q05: { state: q05?.state, checked: q05?.checked },
    q14: { state: q14?.state, checked: q14?.checked },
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

function ascii(text) {
  return String(text ?? "").replace(/[^\x20-\x7E\n]/g, "?");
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

function resultsSummary(text) {
  const match = String(text ?? "").match(/Showing \d+ of 375/);
  return match ? match[0] : cleanText(text);
}

async function screenshot(page, runName, file) {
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

async function readGuide(page) {
  return page.evaluate(() => {
    const style = (element) => {
      const computed = getComputedStyle(element);
      return {
        background: computed.backgroundColor,
        border: computed.borderTopColor,
        color: computed.color,
      };
    };
    return {
      title: document.getElementById("status-guide-title")?.textContent?.trim() ?? null,
      intro: document.querySelector(".status-guide > p")?.textContent?.trim() ?? "",
      cardCount: document.querySelectorAll(".state-count").length,
      cards: [...document.querySelectorAll(".state-count")].map((card) => ({
        state: card.getAttribute("data-state"),
        count: Number(card.querySelector("strong")?.textContent ?? NaN),
        label: card.querySelector("span")?.textContent?.trim() ?? "",
        description: card.querySelector("small")?.textContent?.trim() ?? "",
        style: style(card),
      })),
      options: [...document.querySelectorAll("#status option")].map((option) => ({
        value: option.value,
        text: option.textContent?.trim() ?? "",
      })),
      header: document.querySelector(".counts")?.textContent?.replace(/\s+/g, " ").trim() ?? "",
    };
  }).then((guide) => ({
    ...guide,
    title: cleanText(guide.title),
    intro: cleanText(guide.intro),
    cards: guide.cards.map((card) => ({
      ...card,
      label: cleanText(card.label),
      description: cleanText(card.description),
    })),
    options: guide.options.map((option) => ({ ...option, text: cleanText(option.text) })),
    header: cleanText(guide.header),
  }));
}

async function readRow(page, id) {
  return page.locator("#requirement-" + id).evaluate((element) => {
    const badge = element.querySelector(".state");
    const computed = badge ? getComputedStyle(badge) : null;
    const text = element.textContent ?? "";
    return {
      id: element.id.replace(/^requirement-/, ""),
      state: element.dataset.state,
      checked: element.dataset.checked,
      badge: badge?.textContent?.trim() ?? "",
      ariaLabel: badge?.getAttribute("aria-label") ?? "",
      heading: element.querySelector("h3")?.textContent?.trim() ?? "",
      textIncludesPlannedSlice: text.includes("Planned slice:"),
      textIncludesNoRuleSet: text.includes("No rule-set contract"),
      textIncludesFinalProof: text.includes("proof/growth/2026-10-21-q14-honest-capability-states/steps/Q-14.md"),
      textIncludesFourPairs: text.includes("four unique computed card and badge color pairs"),
      textLength: text.length,
      badgeStyle: computed
        ? {
            background: computed.backgroundColor,
            border: computed.borderTopColor,
            color: computed.color,
          }
        : null,
    };
  }).then((row) => ({
    ...row,
    badge: cleanText(row.badge),
    ariaLabel: cleanText(row.ariaLabel),
    heading: cleanText(row.heading),
  }));
}

async function visibleRows(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".requirement:not(.hidden)")].map((row) => ({
      id: row.id.replace(/^requirement-/, ""),
      state: row.dataset.state,
      checked: row.dataset.checked,
      visible: Boolean(row.offsetParent),
    })),
  );
}

async function runViewport({ name, viewport }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (message) => {
    if (message.type() === "error") evidence.browserErrors.push(`console[${name}]: ${ascii(message.text())}`);
  });
  page.on("pageerror", (error) => evidence.browserErrors.push(`page[${name}]: ${ascii(error.message)}`));

  await page.goto(reportUrl, { waitUntil: "load", timeout: 120_000 });
  await page.waitForSelector("#status-guide-title", { state: "visible", timeout: 60_000 });
  await page.waitForSelector("#status", { state: "attached", timeout: 30_000 });
  const guide = await readGuide(page);
  assert.equal(guide.title, "How to read this register");
  assert.equal(guide.cardCount, 8);
  assert.equal(guide.cards.reduce((sum, card) => sum + card.count, 0), items.length);
  for (const state of stateNames) {
    const card = guide.cards.find((candidate) => candidate.state === state);
    assert.ok(card, `state card ${state} must be present`);
    assert.equal(card.count, stateCounts[state], `state card ${state} count`);
    assert.ok(card.description.length > 20, `state card ${state} description`);
    assert.match(card.style.background, /^rgb\(/);
    assert.match(card.style.border, /^rgb\(/);
  }
  for (const state of requiredStates) {
    const card = guide.cards.find((candidate) => candidate.state === state);
    assert.equal(card.label, stateLabels[state]);
    const option = guide.options.find((candidate) => candidate.value === state);
    assert.ok(option, `state filter option ${state} must exist`);
    assert.equal(option.text, `${stateLabels[state]} (${stateCounts[state]})`);
  }
  assert.ok(guide.header.includes("Acceptance rows checked"));
  assert.ok(guide.header.includes("Rows assessed as verified"));
  const requiredCards = requiredStates.map((state) => guide.cards.find((card) => card.state === state));
  assert.equal(new Set(requiredCards.map((card) => `${card.style.background}|${card.style.border}`)).size, 4);
  assert.equal(new Set(requiredCards.map((card) => card.description)).size, 4);

  await page.evaluate(() => document.querySelector(".status-guide")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(250);
  const guideShot = await screenshot(page, name, "01-state-guide.png");

  const filters = {};
  const rowDetails = {};
  for (const state of requiredStates) {
    const count = stateCounts[state];
    await page.selectOption("#status", state);
    await page.waitForFunction(
      (expected) => (document.getElementById("results")?.textContent ?? "").includes("Showing " + expected + " of 375"),
      count,
      { timeout: 15_000 },
    );
    const visible = await visibleRows(page);
    assert.equal(visible.length, count, `${state}: visible requirement count`);
    assert.ok(visible.every((row) => row.state === state), `${state}: every visible row must carry the filtered state`);
    assert.ok(visible.every((row) => row.visible), `${state}: every matched row must be visible`);
    const representativeId = representatives[state];
    assert.ok(visible.some((row) => row.id === representativeId), `${state}: representative ${representativeId} must be visible`);
    const row = await readRow(page, representativeId);
    assert.equal(row.state, state);
    assert.equal(row.badge, state);
    if (state === "planned") {
      assert.equal(row.checked, "false");
      assert.ok(row.textIncludesPlannedSlice, "the planned row must carry a named plan");
      assert.ok(row.textIncludesNoRuleSet, "the planned row must state that the capability is not implemented");
    }
    if (state === "failed") assert.equal(row.checked, "false");
    if (state === "partial") assert.equal(row.checked, "false");
    if (state === "verified") {
      assert.equal(row.id, "Q-14");
      assert.equal(row.checked, "true");
      assert.ok(row.textIncludesFinalProof, "Q-14 must carry its proof record");
      assert.ok(row.textIncludesFourPairs, "Q-14 must state the four distinct pairs");
    }
    filters[state] = {
      count,
      results: resultsSummary(await page.locator("#results").textContent()),
      visible: visible.length,
      allMatch: visible.every((candidate) => candidate.state === state),
      visibleIds: visible.map((candidate) => candidate.id),
    };
    rowDetails[state] = row;
  }

  await page.locator("#requirement-Q-14").scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const q14Shot = await screenshot(page, name, "02-q14-verified.png");
  rowDetails.verified.screenshot = q14Shot.file;

  await page.click("#reset");
  await page.waitForFunction(
    () => (document.getElementById("results")?.textContent ?? "").includes("Showing 375 of 375"),
    null,
    { timeout: 15_000 },
  );
  const allRows = await visibleRows(page);
  assert.equal(allRows.length, items.length, "reset must show every requirement");
  const resetResults = resultsSummary(await page.locator("#results").textContent());
  const badgePairs = requiredStates.map(
    (state) => `${rowDetails[state].badgeStyle.background}|${rowDetails[state].badgeStyle.border}`,
  );
  assert.equal(new Set(badgePairs).size, 4, "the four row badges must use distinct color pairs");
  assert.equal(new Set(requiredStates.map((state) => rowDetails[state].badge)).size, 4);

  evidence.runs.push({
    name,
    viewport,
    reportUrl,
    guide: {
      title: guide.title,
      intro: guide.intro,
      cardCount: guide.cardCount,
      cards: guide.cards,
      options: guide.options,
      header: guide.header,
      requiredCards: requiredCards.map((card) => card.state),
      requiredCardStylePairs: requiredCards.map((card) => `${card.style.background}|${card.style.border}`),
      requiredCardDescriptions: requiredCards.map((card) => card.description),
    },
    filters,
    representatives: rowDetails,
    reset: { results: resetResults, visible: allRows.length },
    screenshots: [guideShot.file, q14Shot.file],
    browserErrors: evidence.browserErrors.filter((entry) => entry.includes(`[${name}]`)),
  });
  console.log(
    `[${name}] final guide 8 cards; verified ${stateCounts.verified}, partial ${stateCounts.partial}, planned ${stateCounts.planned}, failed ${stateCounts.failed}; Q-14 checked; 2 screenshots`,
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
  await runViewport({ name: "final-desktop-1280x800", viewport: { width: 1280, height: 800 } });
  await runViewport({ name: "final-tablet-834x1112", viewport: { width: 834, height: 1112 } });
  assert.deepEqual(evidence.browserErrors, [], "the browser must have no console or page errors");
  assert.equal(evidence.screenshots.length, 4);
  assert.equal(evidence.expected.q14.state, "verified");
  assert.equal(evidence.expected.q14.checked, true);
  assert.equal(evidence.expected.q05.state, "planned");
  assert.equal(evidence.expected.q05.checked, false);
  evidence.result = "PASS";
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(`Q-14 final PASS: ${stateCounts.verified} verified / ${stateCounts.partial} partial; Q-14 checked and verified at both viewports`); // was a fixed "15 verified / 93 partial" string
  process.exitCode = 0;
} catch (error) {
  evidence.result = "FAIL";
  evidence.error = ascii(error instanceof Error ? (error.stack ?? error.message) : String(error));
  evidence.completedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
