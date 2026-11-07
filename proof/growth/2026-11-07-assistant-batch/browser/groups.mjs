// The case groups of the I-13 journey. Each group is `async (env) => void`; env comes from i13-imports.mjs.
import { join } from "node:path";
import { MAIN } from "./engine.mjs";
import { squash } from "./lib.mjs";
import { storedDesign } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const FIX = (name) => join(import.meta.dirname, "..", "fixtures", name);

// ============================================================================================ Design workspace
const dialogOpen = (page) => page.locator("dialog[open]").filter({ has: page.locator(".arch-confirmation") });
const designRead = (page) => page.evaluate(() => {
  const dlg = [...document.querySelectorAll("dialog[open]")].find((d) => d.querySelector(".arch-confirmation"));
  const err = [...document.querySelectorAll(".arch-error")].map((a) => a.innerText.replace(/\s*[×x]\s*$/, "")).join(" | ");
  const link = document.querySelector(".arch-external-references")?.innerText ?? "";
  return { text: dlg ? dlg.innerText : err || "", review: !!dlg, error: err, link };
});
async function returnToDesign(page) {
  await MAIN(page, "Design").click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
}
const dismissDesignAlert = async (page) => { const d = page.getByRole("button", { name: "Dismiss drafting error" }); if (await d.count()) await d.first().click().catch(() => {}); await page.waitForTimeout(200); };
const cancelChange = async (page) => { await page.getByRole("button", { name: "Cancel change" }).click(); };
const escapeChange = async (page) => { await page.keyboard.press("Escape"); };
const confirmChange = async (page) => { await page.getByRole("button", { name: "Confirm design change" }).click(); };

function designCase(o) {
  return {
    open: async (page) => { await returnToDesign(page); await dismissDesignAlert(page); await o.openExtra?.(page); },
    read: designRead,
    done: (seen, before) => (!!seen.error && seen.error !== before.error) || seen.review || seen.link !== before.link,
    cancel: cancelChange,
    // the refusal appears at the top of the Design page, above the footer where the import controls are: bring it into the capture
    reveal: async (page) => { await page.locator(".arch-error").first().scrollIntoViewIfNeeded().catch(() => {}); },
    appliedElsewhere: true,
    tabName: "Takeoff",
    ...o,
  };
}
const viaLabel = (labelPattern, file, selector = "label.arch-file-button") => async (page) => {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator(selector, { hasText: labelPattern }).first().click()]);
  await chooser.setFiles(FIX(file));
};
const viaButton = (name, file) => async (page) => {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name, exact: true }).click()]);
  await chooser.setFiles(FIX(file));
};
const openDetails = (summary) => async (page) => {
  const d = page.locator("details", { has: page.locator("summary", { hasText: summary }) }).first();
  await d.scrollIntoViewIfNeeded();
  if (!(await d.evaluate((e) => e.open))) await d.locator("summary").first().click();
  await page.waitForTimeout(200);
};

async function groupDesign(env) {
  const { want, run } = env;
  const ctx = await env.freshContext({ design: true });
  const designBefore = await storedDesign(ctx.page, ctx.jobId);
  env.check("design-demonstration-loaded", !!designBefore, { bytes: designBefore?.length ?? 0 });
  const cases = [
    // ---- DXF / DWG import
    [designCase({ id: "dxf-not-a-drawing", label: "Import DXF: a text file named .dxf", choose: viaLabel(/Import DXF/, "not-a-drawing.dxf"), words: ["This file could not be read as a DXF drawing."], shot: "01-dxf-not-a-drawing-refused.png" }), "refused"],
    [designCase({ id: "dxf-no-units", label: "Import DXF: a DXF with no units", choose: viaLabel(/Import DXF/, "synthetic-no-units.dxf"), words: ["millimetres"], shot: "02-dxf-no-units-refused.png" }), "refused"],
    [designCase({ id: "dxf-valid-cancel", label: "Import DXF: a valid outline, Cancel change", choose: viaLabel(/Import DXF/, "synthetic-shed-outline.dxf"), reviewWords: ["Replace the current design?"], shotReview: "03-dxf-review-before-cancel.png", shotAfter: "04-dxf-after-cancel.png" }), "review"],
    [designCase({ id: "dxf-valid-escape", label: "Import DXF: a valid outline, Escape", choose: viaLabel(/Import DXF/, "synthetic-shed-outline.dxf"), reviewWords: ["Replace the current design?"], cancel: escapeChange }), "review"],
    // ---- GeoJSON import
    [designCase({ id: "geojson-not-json", label: "Import X-Ray GeoJSON: not JSON", openExtra: openDetails("GeoJSON reference lines"), choose: viaLabel(/Import X-Ray GeoJSON/, "not-json.geojson"), words: ["This file is not valid GeoJSON JSON."], shot: "05-geojson-not-json-refused.png" }), "refused"],
    [designCase({ id: "geojson-unanchored", label: "Import X-Ray GeoJSON: no anchor", openExtra: openDetails("GeoJSON reference lines"), choose: viaLabel(/Import X-Ray GeoJSON/, "i07-unanchored.geojson"), words: ["GeoJSON needs an explicit X-Ray WGS84 anchor."], shot: "06-geojson-unanchored-refused.png" }), "refused"],
    [designCase({ id: "geojson-valid-cancel", label: "Import X-Ray GeoJSON: a valid line, Cancel change", openExtra: openDetails("GeoJSON reference lines"), choose: viaLabel(/Import X-Ray GeoJSON/, "i07-one-line.geojson"), reviewWords: ["Add 1 GeoJSON reference line"], shotReview: "07-geojson-review-before-cancel.png", shotAfter: "08-geojson-after-cancel.png" }), "review"],
    // ---- LandXML import
    [designCase({ id: "landxml-dtd", label: "Import LandXML: a file with a DTD", openExtra: openDetails("LandXML 1.2 civil exchange"), choose: viaLabel(/Import LandXML/, "expected-red-dtd.landxml", "label.arch-landxml-import"), words: ["LandXML DTD and entity declarations are not supported."], shot: "09-landxml-dtd-refused.png" }), "refused"],
    [designCase({ id: "landxml-not-landxml", label: "Import LandXML: a web page", openExtra: openDetails("LandXML 1.2 civil exchange"), choose: viaLabel(/Import LandXML/, "not-landxml.xml", "label.arch-landxml-import"), words: ["File must use the LandXML 1.2 namespace."], shot: "10-landxml-web-page-refused.png" }), "refused"],
    [designCase({ id: "landxml-valid-cancel", label: "Import LandXML: a valid alignment and surface, Cancel change", openExtra: openDetails("LandXML 1.2 civil exchange"), choose: viaLabel(/Import LandXML/, "straight-alignment-and-tin.landxml", "label.arch-landxml-import"), reviewWords: ["straight alignment"], shotReview: "11-landxml-review-before-cancel.png", shotAfter: "12-landxml-after-cancel.png" }), "review"],
    // ---- Restore design backup (JSON)
    [designCase({ id: "restore-text-file", label: "Restore design backup: a text file named .json", choose: viaButton("Restore", "text-named.json"), words: [], shot: "13-restore-text-file-refused.png" }), "refused"],
    [designCase({ id: "restore-json-not-a-design", label: "Restore design backup: JSON that is not a design", choose: viaButton("Restore", "shopping-list.json"), words: [], shot: "14-restore-json-not-a-design-refused.png" }), "refused"],
    [designCase({ id: "restore-valid-cancel", label: "Restore design backup: a valid backup, Cancel change", choose: viaButton("Restore", "synthetic-design-backup.json"), reviewWords: ["Review the design backup before replacing the current design."], shotReview: "15-restore-review-before-cancel.png", shotAfter: "16-restore-after-cancel.png" }), "review"],
    [designCase({ id: "restore-valid-escape", label: "Restore design backup: a valid backup, Escape", choose: viaButton("Restore", "synthetic-design-backup.json"), reviewWords: ["Review the design backup before replacing the current design."], cancel: escapeChange }), "review"],
    // ---- Link external source (adds at once: no review)
    [designCase({ id: "link-text-named-dxf", label: "Link external source: a text file named .dxf", choose: viaLabel(/Link external source/, "text-named.dxf", "label.arch-external-add"), words: [], shot: "17-link-text-named-dxf-refused.png", timeoutMs: 20000 }), "refused"],
    [designCase({ id: "link-text-named-pdf", label: "Link external source: a text file named .pdf", choose: viaLabel(/Link external source/, "text-named.pdf", "label.arch-external-add"), words: [], shot: "18-link-text-named-pdf-refused.png", timeoutMs: 20000 }), "refused"],
  ];
  for (const [c, expect] of cases) {
    if (!want(c.id)) continue;
    await run(ctx, c, expect);
    env.check(c.id + "-design-record-bytes-unchanged", (await storedDesign(ctx.page, ctx.jobId)) === designBefore, {});
  }
  // The positive control: the same GeoJSON path, confirmed, does write (so the comparison above can see a write).
  const control = designCase({ id: "control-geojson-valid-confirm", label: "Import X-Ray GeoJSON: a valid line, Confirm design change (positive control)", openExtra: openDetails("GeoJSON reference lines"), choose: viaLabel(/Import X-Ray GeoJSON/, "i07-one-line.geojson"), reviewWords: ["Add 1 GeoJSON reference line"], confirm: confirmChange });
  if (want(control.id)) await run(ctx, control, "applied");
  await ctx.context.close();
}

// ============================================================================================ Drawings and price sheets (the estimate side)
async function groupEstimate(env) {
  const { want, run, check } = env;
  const ctx = await env.freshContext({ drawing: true, photo: true });
  const { page } = ctx;
  // ---- Open drawing: files that are not drawings
  const planCase = (id, label, file, shot) => ({
    id, label, shot, words: [], timeoutMs: 30000,
    open: async (p) => { await MAIN(p, "Drawings").click(); await p.waitForTimeout(500); },
    choose: async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]); await ch.setFiles(FIX(file)); },
    read: async (p) => ({ text: await p.evaluate(() => [...document.querySelectorAll('[role="alert"]')].map((a) => a.innerText).join(" | ")), docs: (await projectStateDocs(p)), review: false }),
    done: (seen, before) => (seen.text && seen.text !== before.text) || seen.docs !== before.docs,
    reveal: async (p) => { await p.locator('[role="alert"]').first().scrollIntoViewIfNeeded().catch(() => {}); },
    tabName: "Takeoff",
  });
  for (const [c, expect] of [
    [planCase("plan-text-named-pdf", "Open drawing: a text file named .pdf", "text-named.pdf", "20-plan-text-named-pdf-refused.png"), "refused"],
    [planCase("plan-text-named-dxf", "Open drawing: a text file named .dxf", "text-named.dxf", "21-plan-text-named-dxf-refused.png"), "refused"],
    [planCase("plan-pdf-header-broken", "Open drawing: a PDF header with a broken body", "pdf-header-only-broken.pdf", "22-plan-pdf-header-broken-refused.png"), "refused"],
  ]) { if (want(c.id)) await run(ctx, c, expect); }

  // ---- Estimate > Import price sheet
  const section = page.locator('section[aria-label="Project price books"]');
  const openImport = async (p) => {
    await MAIN(p, "Estimate").click();
    await section.waitFor({ timeout: 60000 });
    if (!(await section.getByRole("button", { name: "Choose CSV or Excel workbook" }).count())) await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.getByRole("button", { name: "Choose CSV or Excel workbook" }).waitFor();
    await section.getByRole("button", { name: "Reload library" }).click();
    await p.waitForFunction(() => /Library reloaded\./.test(document.querySelector('section[aria-label="Project price books"]')?.innerText ?? ""), null, { timeout: 5000 }).catch(() => {});
  };
  const readPrice = (p) => p.evaluate(() => {
    const s = document.querySelector('section[aria-label="Project price books"]'); if (!s) return { text: "", review: false, state: null };
    const notices = [...s.querySelectorAll('.price-notice[role="status"]:not(.pricing-research-status)')].map((n) => n.innerText.trim()).filter((t) => t && t !== "Library reloaded." && !/^Reading workbook/.test(t));
    const alert = [...s.querySelectorAll('p[role="alert"]')].map((n) => n.innerText.trim()).join(" | "), rowErrors = [...s.querySelectorAll('.price-notice[role="alert"]')].map((n) => n.innerText.trim()).join(" | ");
    const state = s.getAttribute("data-price-import-state");
    return { text: state === "review" ? s.innerText : (alert || rowErrors || notices.join(" | ")), review: state === "review", state };
  });
  const priceCase = (o) => ({
    open: openImport, read: readPrice, tabName: "Takeoff", timeoutMs: 40000,
    done: (seen) => ["review", "invalid"].includes(seen.state) || (seen.state === "idle" && !!seen.text) || (seen.state === "ready" && o.stopAtReady),
    choose: async (p) => {
      const [ch] = await Promise.all([p.waitForEvent("filechooser"), section.getByRole("button", { name: "Choose CSV or Excel workbook" }).click()]);
      await ch.setFiles(FIX(o.file));
      if (o.toReview) {
        await p.locator('section[aria-label="Project price books"][data-price-import-state="ready"]').waitFor({ timeout: 30000 });
        await section.getByLabel("Supplier", { exact: true }).fill("Synthetic Supplier");
        await section.getByLabel("Effective date").fill("2026-11-06");
        await section.getByLabel("Source reference").fill("Synthetic quote 1");
        await section.getByRole("button", { name: "Review import" }).click();
      }
    },
    cancel: async (p) => { await section.getByRole("button", { name: "Back to mapping" }).click(); },
    ...o,
  });
  for (const [c, expect] of [
    [priceCase({ id: "price-garbage-csv", label: "Import price sheet: a CSV that is not a price sheet", file: "garbage.csv", words: [], shot: "23-price-garbage-csv-refused.png" }), "refused"],
    [priceCase({ id: "price-text-named-xlsx", label: "Import price sheet: a text file named .xlsx", file: "not-a-workbook.xlsx", words: [], shot: "24-price-text-named-xlsx-refused.png" }), "refused"],
    [priceCase({ id: "price-valid-back-to-mapping", label: "Import price sheet: a valid CSV, review, Back to mapping", file: "synthetic-price-sheet.csv", toReview: true, reviewWords: ["Review before saving", "2 rates"], shotReview: "25-price-review-before-back.png", shotAfter: "26-price-after-back.png" }), "review"],
  ]) { if (want(c.id)) await run(ctx, c, expect); }
  await ctx.context.close();
}
const projectStateDocs = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.documents.filter((d) => d.source !== "sample").length; });

// ============================================================================================ Project backups and the portable archive (Project menu)
const TMP = join(import.meta.dirname, "..", "..", "..", "..", "node_modules", ".cache", "w-tmp");
async function openProjectDialog(page, item, closeName) {
  if (await page.getByRole("button", { name: closeName }).count()) return;
  const trigger = page.locator("button.project-menu-trigger").first();
  if ((await trigger.getAttribute("aria-expanded")) !== "true") { await trigger.click(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: item, exact: true }).first().click(); await page.waitForTimeout(900);
}
const closeProjectDialog = (closeName) => async (page) => {
  await page.getByRole("button", { name: closeName }).first().click(); await page.waitForTimeout(500);
  // the Project menu stays open behind the dialog: collapse it like a person would, so the main tabs can be clicked
  // the Project menu is a dialog of its own and stays open behind the nested one: its own Close button closes it
  const menuClose = page.getByRole("button", { name: "Close Project", exact: true });
  if (await menuClose.count()) { await menuClose.first().click(); await page.waitForTimeout(300); }
};

async function groupProjectLibrary(env) {
  const { want, run, check } = env;
  const ctx = await env.freshContext({ drawing: true, photo: true });
  const { page } = ctx;
  const stamp = env.vp.name.slice(0, 3);
  const photoArchivePath = join(TMP, `i13-${stamp}-exported-with-photo.xray`), archivePath = join(TMP, `i13-${stamp}-exported.xray`), backupPath = join(TMP, `i13-${stamp}-exported.xray-backup.json`);
  // ---- make the valid files with the app itself (these writes happen BEFORE any case is measured).
  // The archive is exported from a SECOND project that holds a drawing and no photo: an archive exported from a project with a photo is refused on import (defect, see below).
  const archiveOnly = await env.freshContext({ drawing: true });
  await openProjectDialog(archiveOnly.page, "Project library", "Close Project library");
  const [archiveDownload] = await Promise.all([archiveOnly.page.waitForEvent("download"), archiveOnly.page.getByRole("button", { name: /Export Portable Archive/ }).click()]);
  await archiveDownload.saveAs(archivePath);
  await archiveOnly.page.getByRole("status").filter({ hasText: /Archive prepared/ }).first().waitFor({ timeout: 60000 });
  await archiveOnly.context.close();
  // and one from the project with the photo, to record what happens to it
  await openProjectDialog(page, "Project library", "Close Project library");
  const [photoArchiveDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Export Portable Archive/ }).click()]);
  await photoArchiveDownload.saveAs(photoArchivePath);
  await page.getByRole("status").filter({ hasText: /Archive prepared/ }).first().waitFor({ timeout: 60000 });
  await closeProjectDialog("Close Project library")(page);
  await openProjectDialog(page, "Backups", "Close Project backups");
  await page.getByRole("button", { name: "Save project backup" }).click();
  await page.locator(".project-backups .backup-notice").first().waitFor({ timeout: 60000 });
  const [backupDownload] = await Promise.all([page.waitForEvent("download"), page.locator(".backup-item").first().getByRole("button", { name: /Download/ }).click()]);
  await backupDownload.saveAs(backupPath);
  await closeProjectDialog("Close Project backups")(page);
  check("valid-files-made-by-the-app", true, { archive: archivePath.split(/[\\/]/).pop(), backup: backupPath.split(/[\\/]/).pop() });
  // the app's idle writes after those exports settle before the first case is measured
  await page.waitForTimeout(2500);
  const asFile = (p) => ({ path: p });
  const viaInput = (label, path) => async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.getByLabel(label).evaluate((i) => i.click())]); await ch.setFiles(path); };
  const archiveCase = (o) => ({
    open: (p) => openProjectDialog(p, "Project library", "Close Project library"), close: closeProjectDialog("Close Project library"), tabName: "Takeoff", timeoutMs: 40000,
    read: (p) => p.evaluate(() => { const s = document.querySelector("section.project-archive-review"); const alert = [...(s?.querySelectorAll('[role="alert"]') ?? [])].map((a) => a.innerText).join(" | "); const review = !!s?.querySelector('section[aria-label="Portable archive contents"]'); return { text: review ? s.querySelector('section[aria-label="Portable archive contents"]').innerText : alert, review, alert }; }),
    done: (seen) => !!seen.alert || seen.review,
    cancel: async (p) => { await p.getByRole("button", { name: "Close archive review" }).click(); },
    ...o,
  });
  const backupCase = (o) => ({
    open: (p) => openProjectDialog(p, "Backups", "Close Project backups"), close: closeProjectDialog("Close Project backups"), tabName: "Takeoff", timeoutMs: 40000,
    read: (p) => p.evaluate(() => { const d = document.querySelector(".project-backups"); const alert = [...(d?.querySelectorAll('[role="alert"]') ?? [])].map((a) => a.innerText).join(" | "); const rev = d?.querySelector('section[aria-label="Backup contents review"]'); return { text: rev ? rev.innerText : alert, review: !!rev, alert }; }),
    done: (seen) => !!seen.alert || seen.review,
    cancel: async (p) => { await p.getByRole("button", { name: "Cancel import" }).click(); },
    ...o,
  });
  const cases = [
    [archiveCase({ id: "archive-not-an-archive", label: "Import Archive: a text file named .xray", choose: viaInput("Import portable archive file", FIX("not-an-archive.xray")), words: [], shot: "30-archive-not-an-archive-refused.png" }), "refused"],
    [archiveCase({ id: "archive-json-not-a-backup", label: "Import Archive: JSON that is not a backup", choose: viaInput("Import portable archive file", FIX("not-a-backup.json")), words: [], shot: "31-archive-json-not-a-backup-refused.png" }), "refused"],
    [archiveCase({ id: "archive-zip-not-an-archive", label: "Import Archive: a text file named .zip", choose: viaInput("Import portable archive file", FIX("not-a-zip.zip")), words: [] }), "refused"],
    [archiveCase({ id: "archive-valid-close-review", label: "Import Archive: the archive this app exported, review, Close archive review", choose: viaInput("Import portable archive file", archivePath), reviewWords: ["file hashes verified"], shotReview: "32-archive-review-before-close.png", shotAfter: "33-archive-after-close.png" }), "review"],
    // Before the reader fix (e9fc15ecd) this archive was refused ("Archive validation failed. No saved project was changed."); with it the archive reaches the review.
    [archiveCase({ id: "archive-own-export-with-photo-review-close", label: "Import Archive: the archive this app exported from a project that holds a photo, review, Close archive review", choose: viaInput("Import portable archive file", photoArchivePath), reviewWords: ["1 original drawings", "1 photos", "file hashes verified"], shotReview: "38-archive-with-photo-review-before-close.png" }), "review"],
    [backupCase({ id: "backup-text-file", label: "Import backup: a text file named .json", choose: viaInput("Import project backup file", FIX("text-named.json")), words: ["This file is not an X-Ray backup package"], shot: "34-backup-text-file-refused.png" }), "refused"],
    [backupCase({ id: "backup-json-not-a-backup", label: "Import backup: JSON that is not a backup", choose: viaInput("Import project backup file", FIX("not-a-backup.json")), words: ["This file is not an X-Ray backup package"], shot: "35-backup-json-not-a-backup-refused.png" }), "refused"],
    [backupCase({ id: "backup-valid-cancel-import", label: "Import backup: the backup this app exported, review, Cancel import", choose: viaInput("Import project backup file", backupPath), reviewWords: ["Review imported backup"], shotReview: "36-backup-review-before-cancel.png", shotAfter: "37-backup-after-cancel.png" }), "review"],
  ];
  for (const [c, expect] of cases) { if (want(c.id)) await run(ctx, c, expect); }
  // the positive control: the same backup import, confirmed with Add to backup library, DOES store a record (the open workspace stays as it was)
  const control = backupCase({ id: "control-backup-valid-add-to-library", label: "Import backup: Add to backup library (positive control)", choose: viaInput("Import project backup file", backupPath), reviewWords: ["Review imported backup"], appliedElsewhere: true,
    confirm: async (p) => { await p.getByRole("button", { name: "Add to backup library" }).click(); await p.locator(".project-backups .backup-notice").filter({ hasText: /Verified package added/ }).waitFor({ timeout: 30000 }); } });
  if (want(control.id)) await run(ctx, control, "applied");
  await ctx.context.close();
}

import { groupMaterials } from "./groups-materials.mjs";
import { groupSite, groupElectrical, groupAssistant, groupIndustries, groupBcf } from "./groups-more.mjs";
import { groupRoundTrip } from "./groups-roundtrip.mjs";
export const GROUPS = { design: groupDesign, estimate: groupEstimate, projectlib: groupProjectLibrary, materials: groupMaterials, site: groupSite, electrical: groupElectrical, assistant: groupAssistant, roundtrip: groupRoundTrip, industries: groupIndustries, bcf: groupBcf };
