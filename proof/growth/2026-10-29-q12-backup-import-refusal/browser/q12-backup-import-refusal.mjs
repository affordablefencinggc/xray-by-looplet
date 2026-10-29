// Q-12: a file that is not a backup, opened through Backups > Import backup, is refused in plain words and nothing is imported.
// Real headless Chromium, fresh profile, desktop 1280x800 and tablet 834x1112, real clicks and the real file chooser.
//
//   node q12-backup-import-refusal.mjs <base url> [--expect-red] [--viewport=desktop|tablet]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `q12-backup-import-refusal${red ? "-red" : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.q12.backup-import-refusal/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/projectBackup.ts", "src/studio/ProjectBackups.tsx"] });
const shot = shotWriter({ packageDir, evidence, red });
const TAIL = "Nothing was imported and your backups are unchanged.";
// Invented files, made here: a shopping list saved with a .json name, a JSON file that is not a backup, and an empty file.
const FILES = [
  { name: "shopping-list.json", text: "milk, bread, 10 gate hinges", says: "This file is not an X-Ray backup package (it is not a backup file). " + TAIL, shot: "01-text-file-refused.png" },
  { name: "settings-export.json", text: JSON.stringify({ hello: 1, theme: "dark" }), says: "This file is not an X-Ray backup package X-Ray can read (it does not match the backup format). " + TAIL, shot: "02-json-not-a-backup-refused.png" },
  { name: "empty.json", text: "", says: "This file is not an X-Ray backup package (it is not a backup file). " + TAIL, shot: null },
];

async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
const backupCount = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open("xray-workspace-backups-v1");
  open.onupgradeneeded = () => { open.transaction.abort(); resolve(0); };
  open.onerror = () => resolve(0);
  open.onsuccess = () => { const db = open.result; if (!db.objectStoreNames.contains("summaries")) { db.close(); resolve(0); return; } const r = db.transaction("summaries").objectStore("summaries").count(); r.onsuccess = () => { db.close(); resolve(r.result); }; r.onerror = () => { db.close(); resolve(-1); }; };
}));

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = { files: [] };
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    await openBackups(page);
    // One real backup first, so "your backups are unchanged" is checked against a library that has something in it.
    await page.getByLabel("Backup name", { exact: true }).fill("Kept backup Q-12");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 60000 });
    const before = await backupCount(page);
    assert.equal(before, 1, "one backup in the library before the imports");
    for (const file of FILES) {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Import backup" }).click()]);
      await chooser.setFiles({ name: file.name, mimeType: "application/json", buffer: Buffer.from(file.text, "utf8") });
      const alert = page.locator('.project-backups [role="alert"]');
      await alert.waitFor({ timeout: 30000 });
      const says = clean(await alert.innerText()).trim();
      found.files.push({ name: file.name, says });
      if (file.shot) await shot(page, vp.name, file.shot, "Import backup refuses " + file.name + " in words", '.project-backups [role="alert"]');
      assert.equal(says, file.says, file.name + " is refused in plain words");
      assert.equal(await page.locator('[aria-label="Backup contents review"]').count(), 0, "no import review opened for " + file.name);
    }
    found.backupsBefore = before; found.backupsAfter = await backupCount(page);
    assert.equal(found.backupsAfter, before, "nothing was added to the backup library");
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] " + JSON.stringify(found));
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { if (browser) await browser.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `Q-12 red run failed as expected: ${evidence.failure}` : "Q-12 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error("Q-12 FAIL: " + evidence.failure); process.exitCode = 1; }
else console.log(`Q-12 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
process.exit(process.exitCode ?? 0);
