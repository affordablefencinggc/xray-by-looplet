// B-09, Codex A finding 9: the restore preview says what an absent record of the open project is, and whose each row is.
// Real headless Chromium, desktop 1280x800 and tablet 834x1112, real clicks and typing, the real download and file chooser.
//
//   node b09-restore-preview.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
//
// The finding's own input, through the screen: profile A makes a design (Load demonstration) and downloads a project backup. Profile B is
// a fresh browser profile whose open project has no saved design; it imports that file and reviews the restore impact. Nothing is
// restored. Both projects carry the default name, so only the role words can tell the two "Architectural design" rows apart.
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b09-restore-preview${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b09.restore-preview-words/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/backupRestorePreflight.ts", "src/studio/BackupRestoreReview.tsx", "src/studio/restoreImpactWords.ts", "src/studio/backupRestoreReview.css"] });
const shot = shotWriter({ packageDir, evidence, red });
const SNAPSHOT = "Snapshot project: New project (what this backup restores)";
const OPEN = "Open project: New project (open now; it stays in the library)";
const ABSENT = "Nothing is saved here, and a restore writes nothing here.";
const NEITHER = "Nothing is saved here and the package has none; a restore writes nothing here.";

const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, revision: j.revision }; });
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
/** The impact list as shown: each group's heading, and each row's label, action words and sentence. */
const readList = (page) => page.locator(".restore-impact-list").evaluate((list) => {
  const row = (article) => ({ label: article.querySelector("strong")?.innerText.trim(), action: article.querySelector("div > span")?.innerText.trim(), message: article.querySelector("p")?.innerText.trim() });
  const groups = [...list.querySelectorAll(":scope > section.restore-impact-group")].map((section) => ({ heading: section.querySelector("h4")?.innerText.trim(), label: section.getAttribute("aria-label"), rows: [...section.querySelectorAll("article")].map(row) }));
  return { groups, ungroupedRows: [...list.querySelectorAll(":scope > article")].map(row) };
});

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    // ---- profile A: a design, then a downloaded backup
    const A = await bootPage(browser, vp, baseUrl, errors);
    let page = A.page;
    found.sender = await jobNow(page);
    await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
    found.senderDesignSaved = await page.evaluate(async (id) => { const { architectKey } = await import("/src/studio/architect/persistence.ts"); return localStorage.getItem(architectKey(id)) !== null; }, found.sender.id);
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Finding 9 package");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    // The Download of the backup just saved, inside the Backups dialog (the Design workspace behind it has a Download button of its own).
    const backups = page.locator("dialog[open]").filter({ hasText: "Keep a named copy of this project" }).last();
    const [download] = await Promise.all([page.waitForEvent("download"), backups.getByRole("button", { name: "Download", exact: true }).first().click()]);
    const packagePath = join(packageDir, ".tmp-" + vp.name + "-package.json");
    await download.saveAs(packagePath);
    found.package = { bytes: readFileSync(packagePath).length, sha256: sha(readFileSync(packagePath)) };
    await A.context.close();

    // ---- profile B: fresh; its open project has no saved design. Import and review only.
    const B = await bootPage(browser, vp, baseUrl, errors);
    page = B.page;
    found.recipient = await jobNow(page);
    found.recipientDesignSaved = await page.evaluate(async (id) => { const { architectKey } = await import("/src/studio/architect/persistence.ts"); return localStorage.getItem(architectKey(id)) !== null; }, found.recipient.id);
    await openBackups(page);
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Review restore impact" }).click();
    await page.getByRole("button", { name: "Restore this snapshot and reload" }).waitFor({ timeout: 60000 });
    found.result = clean(await page.locator(".restore-review-result").innerText());
    const list = await readList(page);
    found.groups = list.groups.map((g) => ({ heading: clean(g.heading), rows: g.rows.map((r) => ({ label: clean(r.label), action: clean(r.action), message: clean(r.message) })) }));
    found.ungroupedRows = list.ungroupedRows.length;
    // Each group heading is brought to the middle of the dialog (its sticky header would cover a heading scrolled to the top).
    const centre = (selector) => page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    if (await page.locator(".restore-impact-group h4").count()) await centre(".restore-impact-group h4"); else await centre(".restore-impact-list");
    await shot(page, vp.name, "01-snapshot-project-group.png", "recipient: the impact list, the snapshot project's group first");
    if (await page.locator(`section.restore-impact-group[aria-label="${OPEN}"]`).count()) {
      await centre(`section.restore-impact-group[aria-label="${OPEN}"] h4`);
      await shot(page, vp.name, "02-open-project-group.png", "recipient: the open project's group, its design row says nothing is saved");
    }
    rmSync(packagePath, { force: true });

    // ---- checks
    assert.equal(found.senderDesignSaved, true, "the sender's design is saved");
    assert.equal(found.recipientDesignSaved, false, "the recipient's open project has no saved design (the finding's input)");
    assert.notEqual(found.recipient.id, found.sender.id, "two different projects");
    assert.equal(found.ungroupedRows, 0, "every row is under a group heading");
    assert.deepEqual(found.groups.map((g) => g.heading).slice(0, 2), [SNAPSHOT, OPEN], "the rows are grouped under the snapshot's project, then the open project");
    const design = (heading) => found.groups.find((g) => g.heading === heading).rows.filter((r) => r.label === "Architectural design");
    assert.deepEqual(design(SNAPSHOT).map((r) => r.action), ["add"], "the snapshot's design is added");
    // A record neither this browser nor the package holds for the snapshot's project is not "Saved value matches the package exactly".
    found.snapshotNeither = found.groups.find((g) => g.heading === SNAPSHOT).rows.filter((r) => r.message === NEITHER).map((r) => r.label);
    assert.ok(found.snapshotNeither.length > 0, "the snapshot's project has records neither side holds");
    for (const r of found.groups.find((g) => g.heading === SNAPSHOT).rows.filter((x) => x.message === NEITHER)) assert.equal(r.action, "nothing saved", r.label);
    assert.deepEqual(design(OPEN), [{ label: "Architectural design", action: "nothing saved", message: ABSENT }], "the open project's absent design is said to have nothing saved");
    for (const group of found.groups) {
      const labels = group.rows.map((r) => r.label);
      assert.equal(new Set(labels).size, labels.length, group.heading + ": no label twice within one group");
      for (const r of group.rows) if (r.action === "nothing saved") assert.ok([ABSENT, NEITHER].includes(r.message), group.heading + " / " + r.label + ": " + r.message);
    }
    found.openProjectNothingSaved = found.groups.find((g) => g.heading === OPEN).rows.filter((r) => r.action === "nothing saved").map((r) => r.label);
    await B.context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify({ result: found.result, groups: found.groups.map((g) => [g.heading, g.rows.length]) }));
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-09 red run failed as expected: ${evidence.failure}` : "B-09 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("B-09 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`B-09 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
