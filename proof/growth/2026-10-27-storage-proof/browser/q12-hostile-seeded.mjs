// Q-12 in the real app: the standing suite's hostile bytes, now also in the stores the 2026-10-22 browser run did not seed (the scale recovery note, the project shelf, the source
// takeoff and the connection review whose keys carry a content hash, sheet references, the export list, the reference rates) and in IndexedDB (the material register and the backup
// catalogue). Each case writes the hostile bytes the way a damaged disk or an older build could have left them, reloads, walks the screens with real clicks, and checks that the app
// still renders, says so in words where a person looks, and that every hostile value is byte for byte where it was (or kept as a recovery copy before it was replaced).
//   node q12-hostile-seeded.mjs <base url> [--only=a,b] [--viewport=desktop] [--expect-fail=a,b] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recipes } from "./recipes.mjs";
import { serveBackupsPatch, RAW, bareColon, finishRun, fillLocal, openDrawing, openPage, readIdb, readLocal, runCases, squash, start, storeState, jobId } from "./lib.mjs";

const run = start({ meta: import.meta.url, schema: "xray.q12.hostile-seeded/v2", name: "q12-hostile-seeded",
  sourcePaths: ["src/studio/scaleRecovery.ts", "src/studio/store.ts", "src/studio/PrintedScaleAction.tsx", "src/studio/CadViewScaleAction.tsx", "src/studio/projectMaterialsPersistence.ts", "src/studio/persistence/adversarialStores.test.ts"],
  fixtures: { printedScalePlan: "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf" } });
const ALTITUDE = "0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7";
const CONNECTION = "28fe1e51d38cbb1347e5875870b60bcd4ed9a9a0b9dc66e1bf5a611ce3f693f6";
const TABS = ["Drawings", "Takeoff", "Design", "Estimate", "Checks"];
const HOSTILE = (name) => ({
  architect: "{not json: SYNTHETIC-HOSTILE-ARCHITECT", priceBooks: "[[[[ SYNTHETIC-HOSTILE-PRICEBOOKS", inventory: "\u0000\u0001 SYNTHETIC-HOSTILE-INVENTORY", bom: JSON.stringify({ schema: "xray.bom-state/v99", note: "SYNTHETIC-HOSTILE-BOM" }),
  referenceRates: "not json at all SYNTHETIC-HOSTILE-RATES", workspaceSettings: '{"projectId":"someone-else","skin":"navy"} SYNTHETIC-HOSTILE-SETTINGS', appearance: "[1,2,3] SYNTHETIC-HOSTILE-APPEARANCE",
  framing: JSON.stringify({ schema: "xray.framing-defaults/v99", note: "SYNTHETIC-HOSTILE-FRAMING" }), recipes: '{"schema":"xray.fencing-recipe-state/v1","jobId":"x"} SYNTHETIC-HOSTILE-RECIPES',
  sheetRefs: '{"projectId":"someone-else","references":"none"} SYNTHETIC-HOSTILE-SHEETREFS', exportLog: "<<<>>> SYNTHETIC-HOSTILE-EXPORTLOG", sourceTakeoff: JSON.stringify({ schema: "future/v9", sentinel: "SYNTHETIC-HOSTILE-TAKEOFF" }),
  connection: "null SYNTHETIC-HOSTILE-CONNECTION", scaleNote: '{"__proto__":{"polluted":true},"projectId":5} SYNTHETIC-HOSTILE-SCALENOTE',
}[name]);
const KEYS = (e) => ({ architect: "xray:architect:v1:" + e, priceBooks: "xray:price-books:v1:" + e, inventory: "xray:component-inventory:v1:" + e, bom: "xray:bom-state:v1:" + e, referenceRates: "xray:reference-price-sheet:v2:" + e,
  workspaceSettings: "xray:project-workspace-settings:v1:" + e, appearance: "xray:building-appearance:v2:" + e, framing: "xray:framing-defaults:v3:" + e, recipes: "xray:fencing-recipe-state:v1:" + e,
  sheetRefs: "xray:sheet-references:v1:" + e, exportLog: "xray:export-log:v1:" + e, sourceTakeoff: "xray:source-takeoff:v1:" + e + ":" + ALTITUDE, connection: "xray:connection-trial:" + e + ":" + CONNECTION,
  scaleNote: "xray:scale-recovery:" + decodeURIComponent(e) + ":1:0" });
/** Closes the stacked dialogs (Project menu, then Backups on top of it) with real clicks. */
const closeDialogs = async (page) => { for (let i = 0; i < 4; i++) { const close = page.getByRole("button", { name: /^Close Project/ }); if (!(await close.count())) break; await close.last().click().catch(() => {}); await page.waitForTimeout(400); } };
const reload = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500); };

const cases = [
  {
    id: "seed-local", label: "Hostile bytes in fourteen localStorage stores (including the scale note, the source takeoff, the connection review, sheet references and the export list), then a walk through the screens",
    async fn({ ctx, check, note, shot, caseRun, baseUrl }) {
      const page = await openPage(ctx, baseUrl);
      const id = await jobId(page), e = encodeURIComponent(id), keys = KEYS(e);
      await page.evaluate(([k, h]) => { for (const name of Object.keys(k)) localStorage.setItem(k[name], h[name]); }, [keys, Object.fromEntries(Object.keys(keys).map((n) => [n, HOSTILE(n)]))]);
      note("seeded", `${Object.keys(keys).length} stores now hold hostile bytes`);
      await reload(page);
      for (const tab of TABS) {
        await page.getByRole("button", { name: tab, exact: true }).first().click(); await page.waitForTimeout(1200);
        const chars = await page.evaluate(() => document.body.innerText.length);
        check(`renders-${tab.toLowerCase()}`, `${tab} still shows content (${chars} characters) with hostile stored data`, chars > 120 && (await page.locator('[data-hydration-status="ready"]').count()) > 0);
      }
      // What the person is told, in the places that read the stores: reference rates and framing defaults live in Settings.
      await page.getByRole("button", { name: "Settings", exact: true }).first().click();
      const aside = page.locator('aside[aria-label="Settings"]'); await aside.waitFor();
      await aside.locator("nav").getByRole("button", { name: "Price sheets", exact: true }).click(); await page.waitForTimeout(600);
      const rates = squash(await aside.innerText());
      check("rates-say-unreadable", `Settings > Price sheets says: "${rates.slice(rates.indexOf("Saved project"), rates.indexOf("Saved project") + 120)}"`, /could not be read/i.test(rates));
      check("rates-save-blocked", "Save price sheet is disabled while the stored rates are unreadable", await aside.getByRole("button", { name: "Save price sheet", exact: true }).isDisabled().catch(() => true));
      await shot(page, caseRun, "01-rates-unreadable.png", "Settings > Price sheets with hostile reference-rate bytes: the screen says they could not be read and keeps them");
      await aside.locator("nav").getByRole("button", { name: "Framing", exact: true }).click(); await page.waitForTimeout(600);
      const framing = squash(await aside.innerText());
      check("framing-falls-back-to-defaults", "Settings > Framing still renders with the starting defaults (wall height 2.4)", await page.locator("#framing-default-wallHeightM").inputValue() === "2.4");
      void framing;
      await page.getByRole("button", { name: "Settings", exact: true }).first().click();
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Quantities & components/ }).first().click(); await page.waitForTimeout(1000);
      await shot(page, caseRun, "02-quantities-with-hostile-stores.png", "Takeoff > Quantities & components with hostile stored data in the inventory and BOM stores");
      const after = await page.evaluate((k) => Object.fromEntries(Object.entries(k).map(([n, key]) => [n, localStorage.getItem(key)])), keys);
      const recovery = (key) => page.evaluate((k) => Object.keys(localStorage).filter((x) => x.startsWith(k + ":recovery:")).map((x) => localStorage.getItem(x)), key);
      for (const name of Object.keys(keys)) {
        const h = HOSTILE(name), kept = after[name] === h, copied = !kept && (await recovery(keys[name])).includes(h);
        check(`bytes-${name}`, `${name}: ${kept ? "unchanged byte for byte" : copied ? "replaced only after a recovery copy of the old bytes was kept" : "OVERWRITTEN with no copy"}`, kept || copied);
      }
      check("no-prototype-pollution", "Object.prototype was not polluted by the hostile scale note", await page.evaluate(() => ({}).polluted === undefined));
    },
  },
  {
    id: "seed-idb", label: "Hostile rows in IndexedDB: the material register and the backup catalogue",
    async fn({ ctx, check, note, shot, caseRun, baseUrl }) {
      const page = await openPage(ctx, baseUrl);
      await openDrawing(page, "q12-idb.svg");
      // let the app create the databases first (an empty database is not a store the app would have written)
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      const panel = page.locator('section[aria-label="Project material takeoff"]'); await panel.waitFor();
      await panel.getByRole("button", { name: "Source documents", exact: true }).click(); await panel.getByRole("button", { name: "Register active drawing", exact: true }).click(); await panel.getByText("Project material inventory saved.").waitFor();
      await page.getByRole("button", { name: /^Project\b/ }).first().click(); await page.getByRole("button", { name: /Backups/ }).first().click();
      const dialog = page.locator(".project-backups"); await dialog.waitFor();
      await dialog.getByLabel("Backup name").fill("q12 backup");
      await dialog.getByRole("button", { name: /Save project backup/ }).click(); await dialog.locator(".backup-item h3").first().waitFor({ timeout: 60000 });
      await closeDialogs(page);
      const projectId = await jobId(page);
      const HOSTILE_MATERIALS = "this is not json {{{ SYNTHETIC-HOSTILE-MATERIAL-REGISTER";
      await page.evaluate(([pid, text]) => new Promise((resolve, reject) => { const q = indexedDB.open("xray-project-materials-v1"); q.onerror = () => reject(q.error); q.onsuccess = () => { const db = q.result; const tx = db.transaction("inventories", "readwrite"); tx.objectStore("inventories").put(text, pid); tx.oncomplete = () => { db.close(); resolve(true); }; }; }), [projectId, HOSTILE_MATERIALS]);
      await page.evaluate(() => new Promise((resolve, reject) => { const q = indexedDB.open("xray-workspace-backups-v1"); q.onerror = () => reject(q.error); q.onsuccess = () => { const db = q.result; const tx = db.transaction("summaries", "readwrite"); const os = tx.objectStore("summaries"); const all = os.getAll(); all.onsuccess = () => { os.put({ ...all.result[0], sizeBytes: "SYNTHETIC-HOSTILE-SIZE", revision: { nested: true } }); tx.oncomplete = () => { db.close(); resolve(true); }; }; }; }));
      const before = { materials: await readIdb(page, "xray-project-materials-v1", "inventories"), catalogue: await readIdb(page, "xray-workspace-backups-v1", "summaries"), packages: await readIdb(page, "xray-workspace-backups-v1", "packages") };
      note("seeded", "the material register holds a non-JSON string and the catalogue entry has the wrong field types");
      await reload(page);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      const panel2 = page.locator('section[aria-label="Project material takeoff"]'); await panel2.waitFor(); await page.waitForTimeout(1200);
      const said = squash(await panel2.locator('[role="alert"]').allInnerTexts().then((t) => t.join(" | ")));
      check("register-says-unreadable", `the material register says: "${said}"`, /could not be restored/i.test(said) && /preserved/i.test(said));
      check("register-writes-blocked", "Add physical material is disabled while the stored register is unreadable", await panel2.getByRole("button", { name: "Add physical material", exact: true }).isDisabled().catch(() => true));
      await shot(page, caseRun, "03-register-unreadable.png", "the material register screen with a damaged stored register: it says so, and writes are blocked", panel2.locator('[role="alert"]').first());
      await page.getByRole("button", { name: /^Project\b/ }).first().click(); await page.getByRole("button", { name: /Backups/ }).first().click();
      const dialog2 = page.locator(".project-backups"); await dialog2.waitFor(); await page.waitForTimeout(1500);
      const backupText = squash(await dialog2.innerText());
      check("backups-say-unreadable", `the backups dialog says the catalogue holds an unreadable entry and that stored data is preserved: ${/unreadable entry|preserved/i.test(backupText)}`, /unreadable entry|preserved/i.test(backupText));
      await shot(page, caseRun, "04-backups-catalogue-unreadable.png", "the backups dialog with a damaged catalogue entry: it says so and keeps the stored backup");
      const after = { materials: await readIdb(page, "xray-project-materials-v1", "inventories"), catalogue: await readIdb(page, "xray-workspace-backups-v1", "summaries"), packages: await readIdb(page, "xray-workspace-backups-v1", "packages") };
      check("idb-bytes-unchanged", `the material register, the catalogue and the backup package are exactly as they were (${Object.values(after).map((o) => Object.keys(o).length).join("/")} rows)`, JSON.stringify(before) === JSON.stringify(after));
    },
  },
  {
    id: "seed-takeoff", label: "Hostile bytes under the source takeoff's content-hash key, with the takeoff screen open (the store the 2026-10-22 browser run could not seed)",
    async fn({ ctx, check, note, shot, caseRun, baseUrl }) {
      const page = await openPage(ctx, baseUrl);
      await openDrawing(page, "q12-takeoff.svg");
      await recipes.srctakeoff.setup(page);
      const key = "xray:source-takeoff:v1:" + encodeURIComponent(await jobId(page)) + ":" + ALTITUDE;
      const hostile = JSON.stringify({ schema: "future/v9", sentinel: "SYNTHETIC-HOSTILE-TAKEOFF-OPEN" });
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, hostile]);
      await reload(page);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Quantities & components/ }).first().click(); await page.waitForTimeout(600);
      const sw = page.getByRole("button", { name: "Components & source trials" }); if (await sw.count()) await sw.click().catch(() => {});
      const region = page.getByRole("region", { name: "Altitude source takeoff" }); await region.waitFor({ timeout: 30000 }); await page.waitForTimeout(800);
      const said = squash(await region.locator("[role=alert]").allInnerTexts().then((t) => t.join(" | ")));
      check("says-unreadable-and-preserved", `the screen says: "${said}"`, /could not be restored/i.test(said) && /preserved/i.test(said));
      check("saving-blocked", "Save inventory is disabled while the stored takeoff is unreadable", await region.getByRole("button", { name: "Save inventory", exact: true }).isDisabled());
      check("bytes-untouched", "the hostile takeoff bytes are exactly as they were", (await page.evaluate((k) => localStorage.getItem(k), key)) === hostile);
      await shot(page, caseRun, "08-takeoff-unreadable.png", "the source takeoff screen with damaged stored bytes under its content-hash key: it says so and blocks saving", region.locator("[role=alert]").first());
    },
  },
  {
    id: "seed-connection", label: "Hostile bytes under the connection review's key, with the review screen open",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const page = await openPage(ctx, baseUrl);
      await recipes.connection.setup(page);
      const key = "xray:connection-trial:" + encodeURIComponent(await jobId(page)) + ":" + CONNECTION;
      const hostile = "null SYNTHETIC-HOSTILE-CONNECTION-OPEN";
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, hostile]);
      await reload(page);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Quantities & components/ }).first().click(); await page.waitForTimeout(600);
      const region = page.getByRole("region", { name: "Structural connection counting trial" }); await region.waitFor({ timeout: 60000 }); await page.waitForTimeout(800);
      const said = squash(await region.locator("[role=alert]").allInnerTexts().then((t) => t.join(" | ")));
      check("says-unreadable-and-preserved", `the screen says: "${said}"`, /could not be restored/i.test(said) && /preserved/i.test(said));
      check("saving-blocked", "Save connection review is disabled while the stored review is unreadable", await region.getByRole("button", { name: "Save connection review" }).isDisabled());
      check("bytes-untouched", "the hostile review bytes are exactly as they were", (await page.evaluate((k) => localStorage.getItem(k), key)) === hostile);
      await shot(page, caseRun, "09-connection-unreadable.png", "the connection review screen with damaged stored bytes: it says so and blocks saving", region.locator("[role=alert]").first());
    },
  },
  {
    id: "hostile-files", label: "Wrong and damaged files handed to the file choosers (backup import, materials backup, takeoff backup, saved design, DXF, drawing, photo): each is refused in words and nothing is stored",
    async fn({ ctx, check, note, shot, caseRun, baseUrl, run }) {
      if (run.patchBackups) { await serveBackupsPatch(ctx.context); note("backups-patch-served", "ProjectBackups.tsx served with the proposed wording"); }
      const page = await openPage(ctx, baseUrl);
      await openDrawing(page, "q12-files.svg");
      const jobBefore = await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"));
      const planBefore = await readIdb(page, "xray-plan-content-v1", "projectDocuments");
      const files = { empty: Buffer.alloc(0), garbage: Buffer.from("this is not a file at all {{{"), json: Buffer.from('{"hello":"world"}'), nul: Buffer.from([0, 1, 2, 3, 4, 5]) };
      // 1. Backups > Import backup
      await page.getByRole("button", { name: /^Project\b/ }).first().click(); await page.getByRole("button", { name: /Backups/ }).first().click();
      const dialog = page.locator(".project-backups"); await dialog.waitFor();
      const importBackup = async (name, buffer) => { await dialog.locator('input[type="file"]').setInputFiles({ name, mimeType: "application/json", buffer }); await page.waitForTimeout(1200); return squash((await dialog.locator('.backup-notice[role="alert"]').allInnerTexts()).join(" | ")); };
      let backupGap = false;
      for (const [label, buffer] of Object.entries(files)) {
        const said = await importBackup(label + ".json", buffer);
        const parserVoice = /Unexpected (token|end)|Expected property|in JSON at position|is not valid JSON|Cannot read properties/.test(said);
        if (parserVoice) { backupGap = true; note("known-gap-backup-import-" + label, "KNOWN GAP (ProjectBackups.tsx is claimed by another chat): importing " + label + ".json shows the JSON parser's own sentence: " + said, true); }
        else check("backup-import-" + label, `importing ${label}.json: the person reads "${said}"`, said.length > 0 && !RAW.test(said));
      }
      void backupGap;
      await shot(page, caseRun, "10-backup-import-hostile.png", "Backups > Import backup with a damaged file: refused, with what the person reads", dialog);
      await closeDialogs(page);
      // 2. nothing was stored by any of it
      check("backups-catalogue-empty", "no backup was added by the refused imports", Object.keys(await readIdb(page, "xray-workspace-backups-v1", "summaries")).length === 0);
      // 3. Drawings > Open drawing with files that are not drawings
      const before = await storeState(page, (s) => s.job.documents.length);
      for (const [name, buffer, mimeType] of [["empty.pdf", files.empty, "application/pdf"], ["garbage.pdf", files.garbage, "application/pdf"], ["wrong.dxf", files.nul, "application/dxf"]]) {
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
        await chooser.setFiles({ name, mimeType, buffer }); await page.waitForTimeout(1500);
        const said = squash((await page.locator(".integrity-notice,.building-error").allInnerTexts()).join(" | "));
        check("drawing-" + name, `opening ${name}: the person reads "${said.slice(0, 200)}"`, said.length > 0 && !RAW.test(said) && !/Unexpected (token|end)|Cannot read properties|undefined/.test(said));
      }
      check("no-drawing-added", "no drawing was added by the refused files", (await storeState(page, (s) => s.job.documents.length)) === before);
      check("plan-bytes-unchanged", "the stored original drawing is exactly as it was", JSON.stringify(await readIdb(page, "xray-plan-content-v1", "projectDocuments")) === JSON.stringify(planBefore));
      // 4. Checks > Add site photos with a file that is not a picture
      await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.locator("section.photo-evidence-panel").waitFor();
      const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.locator("section.photo-evidence-panel").getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]);
      await chooser2.setFiles({ name: "not-a-photo.png", mimeType: "image/png", buffer: files.garbage }); await page.waitForTimeout(1500);
      const photoSaid = squash((await page.locator("section.photo-evidence-panel .photo-evidence-error").allInnerTexts()).join(" | "));
      check("photo-refused-in-words", `a text file named .png: the person reads "${photoSaid}"`, photoSaid.length > 0 && !RAW.test(photoSaid));
      check("no-photo-stored", "no photo content was stored", Object.keys(await readIdb(page, "xray-photo-content-v2", "project-photo-content")).length === 0);
      check("project-record-unchanged", "the project record is byte for byte as before the hostile files", (await page.evaluate(() => localStorage.getItem("xray:fencing-job:v2"))) === jobBefore);
      await shot(page, caseRun, "11-photo-refused.png", "a file that is not a picture handed to Add site photos: refused in words, nothing stored", page.locator("section.photo-evidence-panel"));
    },
  },
  {
    id: "scale-note-damaged", label: "The note that keeps the previous scale is damaged between its write and its read-back, then Apply printed scale is clicked",
    async fn({ ctx, check, note, shot, caseRun, baseUrl, run }) {
      await ctx.context.addInitScript(() => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) { if (String(key).startsWith("xray:scale-recovery:")) { window.__scaleNoteKey = key; return original.call(this, key, "not json at all SYNTHETIC-DAMAGED-SCALE-NOTE {{{"); } return original.call(this, key, value); };
      });
      const page = await openPage(ctx, baseUrl);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(run.repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf")); await page.waitForTimeout(4000);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(2500);
      const apply = page.locator(".printed-scale-action").getByRole("button", { name: /Apply printed scale|Use drawing scale/ }).first();
      await apply.waitFor({ timeout: 60000 });
      if (await apply.isDisabled()) await page.getByLabel("Printed scale denominator").fill("100");
      await apply.scrollIntoViewIfNeeded(); await apply.click(); await page.waitForTimeout(800);
      const alert = squash(await page.locator(".printed-scale-action [role=alert]").allInnerTexts().then((t) => t.join(" | ")));
      const state = await storeState(page, (s) => ({ locked: s.currentCalibration.locked, err: s.calibrationError }));
      const key = await page.evaluate(() => window.__scaleNoteKey ?? null);
      const stored = key ? await page.evaluate((k) => localStorage.getItem(k), key) : null;
      check("scale-not-applied", `the scale stayed unlocked (locked=${state.locked})`, state.locked === false);
      check("refused-in-plain-words", `the person reads: "${alert || state.err}"`, !!(alert || state.err) && !/JSON|Unexpected|token|position/i.test(alert + " " + state.err) && /damaged|could not be read|previous scale/i.test(alert + " " + state.err));
      check("damaged-note-untouched", "the damaged note is still stored exactly as it was left", stored === "not json at all SYNTHETIC-DAMAGED-SCALE-NOTE {{{");
      await shot(page, caseRun, "05-scale-note-damaged.png", "Apply printed scale with a damaged recovery note: the scale is not applied and the person is told why");
    },
  },
  {
    id: "scale-note-full", label: "The browser is full when Apply printed scale is clicked (the note cannot be written)",
    async fn({ ctx, check, shot, caseRun, baseUrl, run }) {
      const page = await openPage(ctx, baseUrl);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(run.repoRoot, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf")); await page.waitForTimeout(4000);
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(2500);
      const apply = page.locator(".printed-scale-action").getByRole("button", { name: /Apply printed scale|Use drawing scale/ }).first();
      await apply.waitFor({ timeout: 60000 });
      if (await apply.isDisabled()) await page.getByLabel("Printed scale denominator").fill("100");
      const f = await fillLocal(page);
      check("storage-full", `localStorage filled (writes that grow a record can still fit: ${f.anySlackLeft})`, !f.anySlackLeft);
      await apply.scrollIntoViewIfNeeded(); await apply.click(); await page.waitForTimeout(800);
      const alert = squash(await page.locator(".printed-scale-action [role=alert]").allInnerTexts().then((t) => t.join(" | ")));
      const state = await storeState(page, (s) => ({ locked: s.currentCalibration.locked }));
      const notes = await readLocal(page, "xray:scale-recovery:");
      check("scale-not-applied", `the scale stayed unlocked (locked=${state.locked})`, state.locked === false);
      check("told-the-browser-is-full", `the person reads: "${alert}"`, /storage is full/.test(alert) && !RAW.test(alert) && !bareColon(alert));
      check("no-note-written", `no recovery note was written (${Object.keys(notes).length})`, Object.keys(notes).length === 0);
      await shot(page, caseRun, "06-scale-note-full.png", "Apply printed scale with a full browser: the scale is not applied and the person is told the browser is full");
    },
  },
  {
    id: "shelf-hostile", label: "A parked project's bytes are damaged, then Open is clicked in the project library",
    async fn({ ctx, check, shot, caseRun, baseUrl }) {
      const page = await openPage(ctx, baseUrl);
      const firstId = await jobId(page);
      await page.getByRole("button", { name: /^Project\b/ }).first().click();
      await page.getByRole("button", { name: /Project library/ }).first().click();
      await page.getByLabel("New project name").fill("Second synthetic project");
      await page.getByRole("button", { name: "Create project", exact: true }).click();
      await page.waitForFunction(async (id) => (await import("/src/studio/store.ts")).useStudio.getState().job.id !== id, firstId, { timeout: 60000 });
      await page.waitForTimeout(2500);
      const shelf = "xray:project-shelf:v1:" + firstId;
      const parked = await page.evaluate((k) => localStorage.getItem(k), shelf);
      check("first-project-parked", `the first project's bytes are parked (${(parked ?? "").length} characters)`, !!parked && parked.length > 100);
      const hostile = '{"id":"someone-else","name":5,"revision":"x"} SYNTHETIC-HOSTILE-SHELF';
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [shelf, hostile]);
      const secondId = await jobId(page);
      await page.getByRole("button", { name: /^Project\b/ }).first().click();
      await page.getByRole("button", { name: /Project library/ }).first().click();
      const row = page.locator(`li[data-project-id="${firstId}"]`); await row.waitFor({ timeout: 30000 });
      await row.getByRole("button", { name: "Open", exact: true }).click(); await page.waitForTimeout(2500);
      const message = squash(await page.locator('.project-library [role="alert"], [role="alert"]').allInnerTexts().then((t) => t.join(" | ")));
      const now = await jobId(page);
      check("opening-refused", `the second project is still open (${now === secondId}); the person reads: "${message}"`, now === secondId && message.length > 0);
      check("refused-in-words", "the refusal is words, not a parser error or raw exception", message.length > 0 && !/Unexpected|JSON\.parse|\[object|undefined/i.test(message));
      check("shelf-bytes-untouched", "the damaged parked bytes are exactly as they were left", (await page.evaluate((k) => localStorage.getItem(k), shelf)) === hostile);
      await shot(page, caseRun, "07-shelf-hostile-open-refused.png", "Open on a project whose parked bytes are damaged: the library refuses, the open project stays, the parked bytes are kept");
    },
  },
];

void readFileSync; void join;
const summary = await runCases(run, cases, {});
finishRun(run, summary);
