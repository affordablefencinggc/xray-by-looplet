// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-chrome-audit-D-15/browser/d15-chrome-audit.mjs. Outputs go to this package. Nothing else changed.
// D-15 acceptance: a synthetic design with two issued revisions and a later working draft is compared in the real
// Sheets panel. Counts, named elements and the independent wall-run total are checked against what the seed changed;
// the overlay controls are driven with real mouse and keyboard input; stored issue records must stay byte-identical.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), the same browser and profile model the B-04, C-09, D-14 and E-03 register proofs recorded.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { seed } from "./d15-seed.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = value => createHash("sha256").update(value).digest("hex");
const evidence = {
  schema: "xray.d15.revision-delta/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect"]), srcScope: "src/studio/architect (other lanes work in parallel under src/studio/industries)" },
  input: "Playwright locator and keyboard input (CDP Input events, pointerType mouse); no touch tap",
  runs: [], browserErrors: [],
};

function pngInfo(bytes) {
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", "screenshot is a PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d15-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => { run.checks.push({ id, pass: true, ...detail }); };
  const shot = async (file, label, locator) => {
    const path = join(runDir, file);
    if (locator) { await locator.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(200); }
    const bytes = await page.screenshot({ path, fullPage: false });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "visible", timeout: 30_000 });
  const panel = page.locator("section.arch-revision-delta-control");
  const openSheets = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.getByRole("button", { name: "sheets", exact: false }).first().click();
    await panel.waitFor();
    if (!(await panel.locator("details.arch-revision-delta-details").evaluate(d => d.open))) await panel.locator("details.arch-revision-delta-details > summary").click();
    await panel.locator(".arch-delta-kpis").waitFor();
    await panel.scrollIntoViewIfNeeded();
  };
  const label = selector => panel.locator(selector).evaluate(s => s.selectedOptions[0].textContent);
  const pickByKey = async (selector, wanted) => {
    const select = panel.locator(selector);
    await select.focus();
    for (const key of ["ArrowDown", "ArrowUp"]) for (let i = 0; i < 6 && !(await label(selector)).startsWith(wanted); i++) await page.keyboard.press(key);
    assert.ok((await label(selector)).startsWith(wanted), `${selector} reached ${wanted}`);
    await page.waitForTimeout(150);
  };
  const kpis = () => panel.locator(".arch-delta-kpi-card").evaluateAll(cards => Object.fromEntries(cards.map(c => [c.querySelector(".arch-delta-kpi-label").textContent, c.querySelector(".arch-delta-kpi-value").textContent.replace(/\s+/g, " ").trim()])));
  const cardNames = () => panel.locator(".arch-delta-geometry-groups .arch-delta-card").evaluateAll(cards => cards.map(c => ({ badge: c.querySelector(".arch-delta-badge")?.textContent, text: c.textContent.replace(/\s+/g, " ").trim() })));
  const wallRun = async () => { const text = (await panel.innerText()).replace(/\s+/g, " "), at = text.indexOf("Total Wall Linear Run"); return text.slice(at, at + 90); };
  const storedIssues = () => page.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith("xray:architect:v1:") && !k.includes(":recovery:")); return JSON.stringify(JSON.parse(localStorage.getItem(k)).issues); });

  await page.goto(baseUrl); await settle();
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  const seeded = await page.evaluate(`(${seed.toString()})(${JSON.stringify(jobId)})`);
  run.seed = seeded;
  await page.reload(); await settle();
  await openSheets();
  const issuesBefore = await storedIssues();
  assert.equal(seeded.issues.length, 2);

  // 1. Default view: earliest issue against the working design (draft C).
  const defaults = await kpis();
  assert.equal(await panel.locator(".arch-delta-baseline-select").inputValue(), seeded.issues[0].id, "baseline defaults to the earliest issue");
  assert.equal(await panel.locator(".arch-delta-target-select").inputValue(), "active", "target defaults to the working design");
  await shot("01-default-rev-a-vs-working.png", "Compare panel, Rev A against the working design", panel);
  check("default-baseline-target", { kpis: defaults });

  // 2. Rev A against Rev B, chosen with real keyboard input.
  await pickByKey(".arch-delta-target-select", "Rev B");
  assert.equal(await panel.locator(".arch-delta-target-select").inputValue(), seeded.issues[1].id);
  const kp = await kpis();
  assert.match(kp["Sheet changes"], /^\+1 \/ -0 \/ 0$/, "one sheet added between Rev A and Rev B");
  const cards = await cardNames();
  const added = cards.filter(c => c.badge === "ADDED"), removed = cards.filter(c => c.badge === "REMOVED"), modified = cards.filter(c => c.badge === "MODIFIED");
  assert.ok(added.some(c => c.text.includes("Internal Partition")), "partition wall listed as ADDED");
  assert.ok(removed.some(c => c.text.includes("Temporary Screen")), "screen wall listed as REMOVED");
  assert.ok(modified.some(c => /3200|3\.2/.test(c.text)), "raised wall listed as MODIFIED with its new height");
  assert.equal(added.length, 1, "exactly one added element"); assert.equal(removed.length, 1, "exactly one removed element");
  assert.equal(modified.length, 1, "exactly one modified element");
  assert.match(kp["Geometry elements"], /^\+1 \/ -1 \/ 1$/);
  const runText = await wallRun();
  // Independent expectation: Rev A is 36 m of authored walls plus the 2 m screen = 38 m; Rev B drops the screen (-2), lengthens one wall (+2) and adds a 4 m partition (+4) = 42 m.
  assert.match(runText, /38\.00.*42\.00.*\+4\.00/, "wall run 38 -> 42 m, +4 m");
  await shot("02-rev-a-vs-rev-b.png", "Rev A against Rev B: added, removed and modified walls and the +4 m wall run", panel);
  await shot("02b-rev-a-vs-rev-b-wall-run.png", "Rev A against Rev B: Total Wall Linear Run 38.00 to 42.00 m, +4.00", panel.getByText("Total Wall Linear Run").first());
  check("rev-a-vs-b", { kpis: kp, added: added.map(c => c.text), removed: removed.map(c => c.text), modified: modified.map(c => c.text), wallRun: runText });

  // 3. Plan overlay: open, clouds on, changed-only on, alignment typed, opacity by keyboard.
  const overlay = panel.locator("details.revision-overlay");
  await overlay.locator("summary").click();
  const svg = overlay.locator("svg.revision-overlay-plan");
  await svg.waitFor();
  const inkCount = layer => svg.locator(`g[data-overlay-layer="${layer}"] *`).count();
  const earlierInk = await inkCount("earlier"), laterInk = await inkCount("later");
  assert.ok(earlierInk > 0 && laterInk > 0, "both layers draw");
  await overlay.getByLabel("Revision clouds").click();
  await svg.locator('g[data-overlay-layer="clouds"]').waitFor();
  const clouds = await svg.locator("polyline[data-cloud-id]").count();
  assert.ok(clouds >= 3, "a cloud per added, removed and modified wall");
  const cloudNote = await overlay.locator(".revision-cloud-note").innerText();
  await overlay.getByLabel("Changed elements only").click();
  const changedOnlyInk = await inkCount("later");
  assert.ok(changedOnlyInk < laterInk, "changed-only hides unchanged elements");
  await overlay.getByLabel("Changed elements only").click();
  const transform = () => page.evaluate(() => document.querySelector('g[data-overlay-layer="earlier"]').getAttribute("transform"));
  const before = await transform();
  const x = overlay.getByLabel("Earlier x"); await x.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("1500"); await page.keyboard.press("Tab");
  const after = await transform();
  assert.notEqual(before, after, "typed alignment moves only the earlier layer");
  const opacity = overlay.getByLabel("Earlier opacity"); await opacity.focus(); for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  assert.ok(Number(await opacity.inputValue()) < 0.65, "opacity lowered by keyboard");
  assert.equal(await storedIssues(), issuesBefore, "alignment is preview only: stored issue records unchanged");
  assert.match(await wallRun(), /38\.00.*42\.00.*\+4\.00/, "alignment does not change quantities");
  await shot("03-overlay-clouds-aligned.png", "Plan overlay with clouds, 1500 mm alignment and lowered earlier opacity", overlay);
  check("overlay", { earlierInk, laterInk, changedOnlyInk, clouds, cloudNote, transformBefore: before, transformAfter: after });
  await overlay.getByRole("button", { name: "Reset alignment" }).click();
  assert.equal(await transform(), before, "reset alignment restores the original transform");

  // 4. Rev A against the working design: the later wall-height edit (draft C) appears on top of the Rev B changes.
  await pickByKey(".arch-delta-target-select", "Current active design");
  const kpWip = await kpis();
  const wipCards = await cardNames();
  assert.ok(wipCards.filter(c => c.badge === "MODIFIED").length >= 2, "working design also shows the draft height edit");
  await shot("04-rev-a-vs-working-draft.png", "Rev A against the working design after a further edit", panel);
  check("rev-a-vs-working", { kpis: kpWip, modified: wipCards.filter(c => c.badge === "MODIFIED").map(c => c.text) });

  // 5. Rev B against the working design isolates the single later edit.
  await pickByKey(".arch-delta-baseline-select", "Rev B");
  const kpDraft = await kpis();
  const draftCards = await cardNames();
  assert.deepEqual(draftCards.map(c => c.badge), ["MODIFIED"], "only the draft edit differs from Rev B");
  assert.match(kpDraft["Geometry elements"], /^\+0 \/ -0 \/ 1$/);
  await shot("05-rev-b-vs-working-draft.png", "Rev B against the working design: only the draft edit", panel);
  check("rev-b-vs-working", { kpis: kpDraft, card: draftCards[0].text });

  // 6. Reload: the stored records still compare to the same answer and were never rewritten.
  assert.equal(await storedIssues(), issuesBefore, "comparing never rewrote the issue records");
  await page.reload(); await settle(); await openSheets();
  await pickByKey(".arch-delta-target-select", "Rev B");
  assert.deepEqual(await kpis(), kp, "Rev A vs Rev B is identical after a reload");
  assert.equal(await storedIssues(), issuesBefore);
  await shot("06-after-reload-rev-a-vs-b.png", "After reload, Rev A against Rev B gives the same answer", panel);
  check("reload-and-records", { issuesSha256: sha(issuesBefore), kpis: await kpis() });
  await context.close();
}

try { for (const spec of RUNS) await runOne(spec); }
finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, "d15-revision-delta.json"), JSON.stringify(evidence, null, 2) + "\n");
}
assert.deepEqual(evidence.browserErrors, [], "no browser errors");
console.log(`D-15 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
