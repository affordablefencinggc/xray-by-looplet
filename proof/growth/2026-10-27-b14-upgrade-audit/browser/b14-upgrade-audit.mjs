// B-14: the upgrade audit covers module records, and a kept original has a retention period. Real headless Chromium, fresh profile,
// real clicks and typing in the Project library.
//
//   node b14-upgrade-audit.mjs <base url> [--expect-red] [--tag=name]
//
// The project record's own upgrade (older schema 1 record, first save through the Project name dialog) is done through the screen.
// The source takeoff has a screen only when the Altitude sample drawing is open, which is not a public fixture, so its v1 record is
// written with the module's own factory and its first save is the module's own persistTakeoff, called from the page. Everything
// after that (the entries, retention lines, Reverse, the confirmed reverse with later edits, Discard) is the real library panel.
// Retention expiry is shown by moving an entry's upgrade time 100 days back: the clock cannot be waited out.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, viewports, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b14-upgrade-audit${red ? "-red" + (tag ? "-" + tag : "") : ""}${vpSuffix}.json`);
const evidence = makeEvidence({ schema: "xray.b14.upgrade-audit/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/persistence/migrationAudit.ts", "src/studio/persistence/MigrationAuditPanel.tsx", "src/studio/persistence/retention.ts", "src/studio/construction/altitudeTakeoff.ts", "src/studio/persistence.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const slot = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const auditEntries = (page, id) => page.evaluate((jobId) => JSON.parse(localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(jobId)) || '{"entries":[]}').entries, id);
async function openLibrary(page) {
  if (await page.locator(".project-library").count()) return;
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function closeDialog(page) {
  if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  assert.equal(await page.locator("dialog[open]").count(), 0, "the project dialog must be closed");
}
const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
const panel = (page) => page.locator('[aria-label="Project record upgrades"]');
const entry = (page, kind) => panel(page).locator(`li[data-migration-kind="${kind}"]`);

/** The module's own first save of a v1 takeoff for this project. Returns the v1 text and the result of persistTakeoff. */
const upgradeTakeoff = (page, id, note) => page.evaluate(async ({ id, note }) => {
  const { createAltitudeTakeoff, takeoffKey, restoreTakeoff, persistTakeoff, updateTakeoffRow } = await import("/src/studio/construction/altitudeTakeoff.ts");
  const key = takeoffKey(id);
  let v1 = localStorage.getItem(key);
  if (v1 === null || JSON.parse(v1).schema !== "xray.source-takeoff/v1") {
    const { materials: _m, ...old } = createAltitudeTakeoff(id);
    v1 = JSON.stringify({ ...old, schema: "xray.source-takeoff/v1" });
    localStorage.setItem(key, v1);
  }
  const session = restoreTakeoff(localStorage, id);
  const saved = persistTakeoff(localStorage, session, updateTakeoffRow(session.value, { ...session.value.rows[0], note }));
  return { v1, error: saved.error, v2: localStorage.getItem(key) };
}, { id, note });
const editTakeoff = (page, id, note) => page.evaluate(async ({ id, note }) => {
  const { restoreTakeoff, persistTakeoff, updateTakeoffRow } = await import("/src/studio/construction/altitudeTakeoff.ts");
  const session = restoreTakeoff(localStorage, id);
  return persistTakeoff(localStorage, session, updateTakeoffRow(session.value, { ...session.value.rows[0], note })).error;
}, { id, note });

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {};
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const id = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);

    // ---- 1. the project record's own upgrade, through the screen, now with a retention line
    const legacyName = "Legacy garden wall";
    await page.evaluate(({ legacyName }) => {
      const good = JSON.parse(localStorage.getItem("xray:fencing-job:v2"));
      localStorage.setItem("xray:fencing-job:v1", JSON.stringify({ ...good, schemaVersion: 1, name: legacyName }));
      localStorage.removeItem("xray:fencing-job:v2");
      localStorage.removeItem("xray:migration-audit:v1:" + encodeURIComponent(good.id));
    }, { legacyName });
    const legacyRaw = await slot(page, "xray:fencing-job:v1");
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page);
    await page.locator(".project-name").click();
    await page.getByLabel("Project name", { exact: true }).fill("Legacy garden wall, upgraded");
    await page.getByRole("button", { name: "Save project name" }).click();
    await page.waitForFunction(async (jobId) => !!localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(jobId)) && (JSON.parse(localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(jobId))).entries[0]?.status === "applied"), id, { timeout: 30000 });
    await closeDialog(page);

    // ---- 2. the takeoff's module upgrade
    const up = await upgradeTakeoff(page, id, "Source checked");
    assert.equal(up.error, null);
    assert.equal(JSON.parse(up.v2).schema, "xray.source-takeoff/v2");
    await openLibrary(page);
    await panel(page).waitFor();
    assert.equal(await entry(page, "project-record").count(), 1); assert.equal(await entry(page, "module-record").count(), 1);
    const moduleText = clean(await entry(page, "module-record").innerText()).replace(/\s+/g, " ");
    assert.match(moduleText, /Upgraded \| Source takeoff \| version 1 to 2/);
    assert.ok(moduleText.includes(sha(up.v1)), "the entry holds the SHA-256 of the exact v1 bytes");
    assert.match(moduleText, /Original: Kept until .*: 90 days left/);
    const projectEntryText = clean(await entry(page, "project-record").innerText()).replace(/\s+/g, " ");
    assert.match(projectEntryText, /Original: Kept until .*: 90 days left/, "the project record's kept original has the same period");
    assert.ok(projectEntryText.includes(sha(legacyRaw)), "the project record entry holds the SHA-256 of the exact original bytes");
    const e1 = (await auditEntries(page, id)).find((e) => e.kind === "module-record");
    assert.equal(await slot(page, e1.originalKey), up.v1, "the v1 bytes are kept, byte for byte, in the archive");
    await shot(page, vp.name, "01-two-upgrades-with-retention.png", "the upgrade history lists the project record and the takeoff, each with its kept original's retention", '[aria-label="Project record upgrades"]');
    found.upgrade = "takeoff v1 -> v2 audited (original sha " + sha(up.v1).slice(0, 12) + ", archived); project record upgrade listed beside it; both show 90 days left";

    // ---- 3. reverse the takeoff upgrade: the exact v1 bytes come back
    await entry(page, "module-record").getByRole("button", { name: "Reverse source takeoff upgrade" }).click();
    await page.waitForLoadState("domcontentloaded"); await ready(page);
    assert.equal(await slot(page, "xray:source-takeoff:v1:" + encodeURIComponent(id) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7"), up.v1, "the v1 bytes are back under the takeoff's own key");
    await openLibrary(page);
    assert.match(clean(await entry(page, "module-record").innerText()), /Reversed \| Source takeoff/);
    await shot(page, vp.name, "02-takeoff-upgrade-reversed.png", "after Reverse the entry reads Reversed and the v1 record is back", '[aria-label="Project record upgrades"]');
    found.reverse = "Reverse source takeoff upgrade put the exact v1 bytes back (byte-compared after a reload)";

    // ---- 4. upgrade again, edit afterwards: the reverse is refused until the later edits are archived on purpose
    await closeDialog(page);
    const again = await upgradeTakeoff(page, id, "Second upgrade");
    assert.equal(again.error, null); assert.equal(again.v1, up.v1);
    assert.equal(await editTakeoff(page, id, "Edited after the upgrade"), null);
    const later = await slot(page, "xray:source-takeoff:v1:" + encodeURIComponent(id) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7");
    await openLibrary(page);
    const live = entry(page, "module-record").filter({ hasText: "Upgraded" });
    await live.getByRole("button", { name: "Reverse source takeoff upgrade" }).click();
    await page.waitForTimeout(500);
    assert.match(clean(await panel(page).innerText()), /edited since it was upgraded/i);
    assert.equal(await slot(page, "xray:source-takeoff:v1:" + encodeURIComponent(id) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7"), later, "refused: nothing changed");
    await shot(page, vp.name, "03-reverse-needs-confirmation.png", "a reverse after later edits is refused until the edits are archived on purpose", '[aria-label="Project record upgrades"]');
    await live.getByRole("button", { name: "Reverse and archive my later edits" }).click();
    await page.waitForLoadState("domcontentloaded"); await ready(page);
    assert.equal(await slot(page, "xray:source-takeoff:v1:" + encodeURIComponent(id) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7"), up.v1, "the v1 bytes are back");
    const e2 = (await auditEntries(page, id)).filter((e) => e.kind === "module-record").at(-1);
    assert.equal(e2.status, "reversed");
    assert.equal(await slot(page, e2.laterEditsKey), later, "the later edits are archived byte for byte");
    found.laterEdits = "reverse after a later edit was refused in words, then archived the later edits (byte-identical) and restored v1";

    // ---- 5. upgrade a third time and discard its original with the typed phrase
    const third = await upgradeTakeoff(page, id, "Third upgrade");
    assert.equal(third.error, null);
    await openLibrary(page);
    const current = entry(page, "module-record").filter({ hasText: "Upgraded" });
    const discard = current.getByRole("button", { name: "Discard original permanently" });
    assert.equal(await discard.isDisabled(), true, "disabled until the phrase is typed");
    await panel(page).getByLabel("Discard original confirmation").fill("discard original");
    const e3 = (await auditEntries(page, id)).filter((e) => e.kind === "module-record").at(-1);
    assert.ok(await slot(page, e3.originalKey) !== null, "the archive exists before the discard");
    await discard.click(); await page.waitForTimeout(500);
    assert.equal(await slot(page, e3.originalKey), null, "the archived original is removed");
    assert.equal((await auditEntries(page, id)).filter((e) => e.kind === "module-record").at(-1).status, "original-discarded", "the entry stays, now saying so");
    assert.match(clean(await panel(page).innerText()), /Original discarded \| Source takeoff/);
    await shot(page, vp.name, "04-original-discarded.png", "after the typed-phrase discard the entry stays and says the original was discarded", '[aria-label="Project record upgrades"]');
    found.discard = "typed-phrase discard removed the archived original; the entry stays as 'Original discarded'";

    // ---- 6. the retention period passes (the upgrade time is moved 100 days back): discarding is due, nothing happens by itself
    await page.evaluate((jobId) => {
      const key = "xray:migration-audit:v1:" + encodeURIComponent(jobId), doc = JSON.parse(localStorage.getItem(key));
      doc.entries = doc.entries.map((e) => e.kind === "project-record" ? { ...e, migratedAt: new Date(Date.now() - 100 * 86400000).toISOString() } : e);
      localStorage.setItem(key, JSON.stringify(doc));
    }, id);
    await closeDialog(page); await openLibrary(page);
    const projectRow = clean(await entry(page, "project-record").innerText()).replace(/\s+/g, " ");
    assert.match(projectRow, /retention period has passed/i);
    assert.match(projectRow, /Nothing is deleted until you choose to delete it/);
    assert.equal(await slot(page, "xray:fencing-job:v1"), legacyRaw, "the original record is still there after its period passed: nothing is discarded by itself");
    await shot(page, vp.name, "05-retention-passed.png", "the project record's kept original is past its 90 days: the panel says discarding is due and nothing is deleted by itself", '[aria-label="Project record upgrades"]');
    found.retention = "a kept original 100 days old says its retention period has passed and is still stored";

    // ---- 7. if the upgrade cannot be recorded (storage full) the v1 takeoff is not rewritten
    await closeDialog(page);
    await page.evaluate((jobId) => { localStorage.removeItem("xray:source-takeoff:v1:" + encodeURIComponent(jobId) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7"); }, id);
    const v1Only = await page.evaluate(async (jobId) => {
      const { createAltitudeTakeoff, takeoffKey } = await import("/src/studio/construction/altitudeTakeoff.ts");
      const { materials: _m, ...old } = createAltitudeTakeoff(jobId);
      const text = JSON.stringify({ ...old, schema: "xray.source-takeoff/v1", revision: 7 });
      localStorage.setItem(takeoffKey(jobId), text);
      let n = 0, step = 1 << 20;
      while (step >= 1) { try { localStorage.setItem("xray-b14-filler-" + n, "x".repeat(step)); n += 1; } catch { step >>= 1; } }
      return text;
    }, id);
    const full = await upgradeTakeoff(page, id, "Cannot be recorded");
    assert.match(full.error ?? "", /upgrade could not be recorded|storage is full/i, "the failure is said in words: " + full.error);
    assert.equal(await slot(page, "xray:source-takeoff:v1:" + encodeURIComponent(id) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7"), v1Only, "the v1 takeoff is untouched");
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-b14-filler-")) localStorage.removeItem(k); });
    found.storageFull = "with storage full the takeoff upgrade was refused ('" + String(full.error).slice(0, 110) + "...') and the v1 bytes are untouched";

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.filter((e) => !/quota|Failed to execute 'setItem'/i.test(e)).map(clean) });
    evidence.browserErrors.push(...errors.filter((e) => !/quota|Failed to execute 'setItem'/i.test(e)).map((e) => vp.name + ": " + clean(e)));
    evidence.checks.push({ viewport: vp.name, found });
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
if (red) { console.log(evidence.result === "FAIL" ? `B-14 red run failed as expected: ${evidence.failure}` : "B-14 red run PASSED: the build under test is not the broken one"); process.exitCode = evidence.result === "FAIL" ? 0 : 1; }
else if (evidence.result === "FAIL") { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`B-14 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
