// Other import paths: the 3D site file (Visualise > Renders), the electrical worksheet's CSV boxes (paste or file, applied by a button), the assistant's NCC library
// and file attachments.
import { join } from "node:path";
import { MAIN } from "./engine.mjs";
import { squash } from "./lib.mjs";
import { makeGlb } from "../../2026-11-05-b13-indexeddb-full/browser/recipes.mjs";
import { writeFileSync } from "node:fs";

const FIX = (name) => join(import.meta.dirname, "..", "fixtures", name);
const TMP = join(import.meta.dirname, "..", "..", "..", "..", "node_modules", ".cache", "w-tmp");

// ============================================================================================ Visualise > Renders > Import 3D site
export async function groupSite(env) {
  const { want, run } = env;
  const ctx = await env.freshContext({});
  const { page } = ctx;
  const glbPath = join(TMP, `i13-${env.vp.name.slice(0, 3)}-synthetic-site.glb`);
  writeFileSync(glbPath, makeGlb("Synthetic site", 40));
  const section = () => page.locator("section").filter({ has: page.getByText("Import 3D site") }).first();
  const openSite = async (p) => {
    if (await p.getByText("Import 3D site").count()) return;
    await MAIN(p, "Visualise").click(); await p.waitForTimeout(600);
    await p.getByRole("button", { name: "Renders", exact: true }).first().click();
    await p.getByText("Import 3D site").first().waitFor({ timeout: 30000 });
  };
  const siteCase = (o) => ({
    open: openSite, tabName: "Takeoff", timeoutMs: 40000,
    read: (p) => p.evaluate(() => {
      const s = [...document.querySelectorAll("section")].filter((n) => /Import 3D site/.test(n.innerText)).at(-1); const status = [...(s?.querySelectorAll('p[role="status"]') ?? [])].map((n) => n.innerText.trim()).filter(Boolean).join(" | ");
      const save = [...(s?.querySelectorAll("button") ?? [])].some((b) => b.textContent.trim() === "Save site");
      return { text: status, review: save && /Site ready|Opening 3D site/.test(status), alert: status, saveOffered: save };
    }),
    done: (seen, before) => (seen.text && seen.text !== before.text && !/^Reading site/.test(seen.text) && !/^Loading saved sites/.test(seen.text)) || seen.review,
    choose: async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.getByText("Import 3D site").first().click()]); await ch.setFiles(o.path); },
    // there is no Cancel button: the 3D site is only a preview in memory until Save site is pressed. Leaving it unsaved is the cancel.
    cancel: async (p) => { await p.waitForTimeout(500); },
    ...o,
  });
  for (const [c, expect] of [
    [siteCase({ id: "site-not-a-glb", label: "Import 3D site: a text file named .glb", path: FIX("not-a-glb.glb"), words: ["Choose a Looplet site file"], shot: "60-site-not-a-glb-refused.png" }), "refused"],
    [siteCase({ id: "site-valid-not-saved", label: "Import 3D site: a valid synthetic site, left unsaved", path: glbPath, reviewWords: ["Site ready"], shotReview: "61-site-preview-unsaved.png", shotAfter: "62-site-after-leaving.png" }), "review"],
  ]) { if (want(c.id)) await run(ctx, c, expect); }
  await ctx.context.close();
}

// ============================================================================================ Electrical worksheet CSV boxes
export async function groupElectrical(env) {
  const { want, run, check } = env;
  const ctx = await env.freshContext({});
  const { page } = ctx;
  const openWorksheet = async (p) => {
    const form = p.locator("form[data-electrical-worksheet]");
    if (await form.count()) return;
    await MAIN(p, "Estimate").click();
    const workbench = p.locator(".industry-workbench"); await workbench.waitFor({ timeout: 30000 });
    if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await workbench.locator("> summary").click();
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    await form.waitFor({ timeout: 30000 });
  };
  await openWorksheet(page);
  const form = page.locator("form[data-electrical-worksheet]");
  const legends = await form.locator("fieldset.industry-import > legend").allInnerTexts();
  env.observe("electrical-import-boxes", legends.map(squash));
  env.check("electrical-import-boxes-found", legends.length >= 10, { count: legends.length, legends: legends.map(squash) });
  const boxCase = (index, legend, o) => {
    const box = () => form.locator("fieldset.industry-import").nth(index);
    return {
      open: openWorksheet, tabName: "Takeoff", timeoutMs: 20000,
      read: (p) => p.evaluate((i) => {
        const b = document.querySelectorAll("form[data-electrical-worksheet] fieldset.industry-import")[i]; const status = b?.querySelector('[role="status"]')?.innerText ?? ""; const area = b?.querySelector("textarea")?.value ?? "";
        return { text: status || area, review: !status && area.length > 0, alert: status, textarea: area.length };
      }, index),
      done: (seen) => !!seen.alert,
      reveal: async () => { await box().scrollIntoViewIfNeeded().catch(() => {}); },
      ...o,
    };
  };
  const pickInto = async (index, path) => {
    const box = form.locator("fieldset.industry-import").nth(index);
    await box.scrollIntoViewIfNeeded();
    const [ch] = await Promise.all([page.waitForEvent("filechooser"), box.locator('input[type="file"]').evaluate((i) => i.click())]);
    await ch.setFiles(path);
    await page.waitForFunction((i) => (document.querySelectorAll("form[data-electrical-worksheet] fieldset.industry-import")[i]?.querySelector("textarea")?.value ?? "").length > 0, index, { timeout: 15000 });
  };
  // every box: a CSV with other columns is read into the box (nothing is applied by choosing a file) and is refused when the button is pressed
  for (let i = 0; i < legends.length; i++) {
    const legend = squash(legends[i]), slug = legend.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
    const c = boxCase(i, legend, {
      id: `electrical-${String(i + 1).padStart(2, "0")}-${slug}`, label: legend + ": a CSV with other columns, then the import button", words: [],
      choose: async () => {
        await pickInto(i, FIX("not-a-price-sheet.csv"));
        await form.locator("fieldset.industry-import").nth(i).locator(".industry-actions button").first().click();
      },
      shot: i < 2 ? `63-electrical-${i + 1}-refused.png` : undefined,
    });
    if (want(c.id)) await run(ctx, c, "refused");
  }
  // the file chosen but not applied: a valid loads CSV is read into the Circuit loads box and shown there; closing the page's attention without pressing Import changes nothing
  {
    const index = legends.findIndex((l) => /circuit loads/i.test(l));
    const c = boxCase(index, "loads", {
      id: "electrical-loads-valid-not-applied", label: "Import circuit loads: a valid CSV is read into the box, the Import button is not pressed", reviewWords: ["circuit,board,way,load kw,diversity", "C1,DB-1,1,3.5,0.8"],
      choose: async () => { await pickInto(index, FIX("synthetic-loads.csv")); },
      done: (seen) => seen.review,
      // abandoning the paste: select the text and delete it, like a person who changed their mind
      cancel: async (p) => { const area = form.locator("fieldset.industry-import").nth(index).locator("textarea"); await area.click(); await p.keyboard.press("Control+A"); await p.keyboard.press("Delete"); },
      shotReview: "64-electrical-loads-read-not-applied.png",
    });
    if (want(c.id) && index >= 0) await run(ctx, c, "review");
    // the positive control: the same file, with the Import button pressed, DOES change what is stored
    const control = boxCase(index, "loads", {
      id: "control-electrical-loads-import-pressed", label: "Import circuit loads: the same CSV with Import circuit loads pressed (positive control)", reviewWords: [], appliedElsewhere: true,
      choose: async () => { await pickInto(index, FIX("synthetic-loads.csv")); },
      done: (seen) => seen.review,
      confirm: async (p) => { await form.locator("fieldset.industry-import").nth(index).locator(".industry-actions button").first().click(); await p.waitForTimeout(1200); },
    });
    if (want(control.id) && index >= 0) await run(ctx, control, "applied");
  }
  await ctx.context.close();
}

// ============================================================================================ Assistant: NCC library and file attachments
export async function groupAssistant(env) {
  const { want, run, observe, evidence, vp, shot } = env;
  const { openAssistant } = await import("../../2026-10-27-assistant-boundaries/browser/lib.mjs");
  const ctx = await env.freshContext({});
  const { page } = ctx;
  const openMenuItem = async (name) => { await page.getByRole("button", { name: "Add to assistant" }).click(); await page.waitForTimeout(400); await page.getByRole("menuitem", { name }).click(); await page.waitForTimeout(800); };
  const nccCase = (o) => ({
    open: async (p) => { await openAssistant(p); if (!(await p.getByLabel("Document edition and volume").count())) await openMenuItem("NCC"); await p.getByLabel("Document edition and volume").fill("NCC 2022 Vol 1"); },
    tabName: "Takeoff", timeoutMs: 20000,
    read: (p) => p.evaluate(() => ({ text: [...document.querySelectorAll(".assistant-ncc-library [role='alert']")].map((n) => n.innerText).join(" | "), review: false })),
    done: (seen, before) => !!seen.text && seen.text !== before.text,
    choose: async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.getByRole("button", { name: "Add NCC PDF" }).click()]); await ch.setFiles(o.path); },
    ...o,
  });
  for (const [c, expect] of [
    [nccCase({ id: "ncc-text-named-pdf", label: "NCC library, Add NCC PDF: a text file named .pdf", path: FIX("text-named.pdf"), words: ["does not contain a PDF header"], shot: "65-ncc-text-named-pdf-refused.png" }), "refused"],
    [nccCase({ id: "ncc-pdf-header-broken", label: "NCC library, Add NCC PDF: a PDF header with a broken body (the orphan-original defect, fixed)", path: FIX("pdf-header-only-broken.pdf"), words: ["Invalid PDF structure"], shot: "66-ncc-broken-pdf-refused.png" }), "refused"],
  ]) { if (want(c.id)) await run(ctx, c, expect); }
  // ---- a selection of two files, the second not an allowed type: the DEFECT record (not a pass/fail check). The first file is stored before the second is looked at.
  if (want("assistant-mixed-batch")) {
    const { snapshotStorage: snap, diffSnapshots: diff } = await import("./lib.mjs");
    await openAssistant(page);
    const before = await snap(page);
    await page.getByRole("button", { name: "Add to assistant" }).click(); await page.waitForTimeout(400);
    const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: /Upload files/ }).click()]);
    await ch.setFiles([FIX("synthetic-note.txt"), FIX("synthetic-setup.exe")]);
    await page.waitForTimeout(3500);
    const said = await page.evaluate(() => (document.querySelector(".live-assistant-panel")?.innerText ?? "").split(String.fromCharCode(10)).find((line) => /^(Choose PDF, PNG|Files saved|Saving)/.test(line)) ?? "");
    const after = await snap(page), d = diff(before, after, ctx.ignoreLs, true);
    const stored = d.added.filter((k) => k.startsWith("idb:xray-assistant-files-v1/"));
    const record = { id: "assistant-mixed-batch", input: "synthetic-note.txt (allowed) then synthetic-setup.exe (not an allowed type)", said, filesStoredBeforeTheBadOne: stored.length / 2, addedRecords: stored.map((k) => k.replace(/"[0-9a-f-]{36}"/, '"<id>"')), status: stored.length ? "DEFECT PRESENT: the allowed file is stored although the selection is refused" : "no file stored: the whole selection is checked first (the hook is in)" };
    if (stored.length) env.evidence.defects.push({ run: env.vp.name, ...record });
    env.observe("assistant-mixed-batch", record);
    await shot(page, "77-assistant-mixed-batch.png", "a selection with a bad second file: what the assistant says and what was stored");
    // 2026-11-07 (this copy only): the recorded defect is now a set of checks. The block above is the original; the lines below are what was added.
    const { timedTabClick, MAIN } = await import("./engine.mjs");
    const { projectState, sameJson } = await import("./lib.mjs");
    const id = "assistant-mixed-batch";
    env.check(id + "-refused-in-words", /Choose PDF, PNG, JPEG, WebP, TXT, Markdown, CSV, JSON, DXF, IFC or SVG files\. No file from this selection was saved\./.test(said), { said });
    env.check(id + "-no-file-stored", stored.length === 0, { stored: record.addedRecords });
    env.check(id + "-storage-unchanged", d.same, { diff: d });
    let tabMs = null; try { tabMs = await timedTabClick(page, "Takeoff"); } catch { /* recorded as null */ }
    await page.waitForTimeout(1500);
    const late = diff(before, await snap(page), ctx.ignoreLs, true);
    env.check(id + "-storage-unchanged-late", late.same, { diff: late });
    env.check(id + "-page-still-answers", tabMs !== null && tabMs < 3000, { tabMs });
    void MAIN; void projectState; void sameJson;
  }
  await ctx.context.close();
}

// ============================================================================================ Industry worksheets: cost-plan package ZIP (QS) and the field copy (construction)
export async function groupIndustries(env) {
  const { want, run } = env;
  const openIndustry = (value) => async (p) => {
    const workbench = p.locator(".industry-workbench");
    if (!(await workbench.count())) { await p.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await workbench.waitFor({ timeout: 30000 }); }
    if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await workbench.locator("> summary").click();
    const select = workbench.getByLabel("Industry worksheet", { exact: true });
    if ((await select.inputValue()) !== value) { await select.selectOption(value); await p.waitForTimeout(1500); }
  };
  // ---- quantity classification: Reopen and inspect a cost-plan package ZIP
  {
    const ctx = await env.freshContext({ drawing: true });
    const { page } = ctx;
    const qsCase = (o) => ({
      open: openIndustry("quantity-surveying"), tabName: "Takeoff", timeoutMs: 20000,
      read: (p) => p.evaluate(() => { const s = document.querySelector('section[aria-label="Reopen cost package"]'); const alert = s?.querySelector('.qs-package-error[role="alert"]')?.innerText ?? ""; const note = s?.querySelector(".qs-package-note")?.innerText ?? ""; return { text: alert || note, review: false, alert }; }),
      done: (seen) => !!seen.alert,
      choose: async (p) => { const input = p.locator('section[aria-label="Reopen cost package"] input[type="file"]'); await input.scrollIntoViewIfNeeded(); const [ch] = await Promise.all([p.waitForEvent("filechooser"), input.evaluate((i) => i.click())]); await ch.setFiles(o.path); },
      reveal: async (p) => { await p.locator('section[aria-label="Reopen cost package"]').scrollIntoViewIfNeeded().catch(() => {}); },
      ...o,
    });
    for (const [c, expect] of [
      [qsCase({ id: "qs-package-not-a-zip", label: "Cost-plan package ZIP: a text file named .zip", path: FIX("not-a-zip.zip"), words: [], shot: "67-qs-package-not-a-zip-refused.png" }), "refused"],
      [qsCase({ id: "qs-package-zip-not-a-package", label: "Cost-plan package ZIP: a real ZIP that is not a cost package (a BCF package)", path: FIX("bcf-version-3.bcf"), words: [], shot: "68-qs-package-other-zip-refused.png" }), "refused"],
    ]) { if (want(c.id)) await run(ctx, c, expect); }
    await ctx.context.close();
  }
  // ---- construction: Open a copy from another device
  {
    const ctx = await env.freshContext({});
    const { page } = ctx;
    const fieldCase = (o) => ({
      open: openIndustry("construction"), tabName: "Takeoff", timeoutMs: 20000,
      read: (p) => p.evaluate(() => { const alert = [...document.querySelectorAll('.field-copies .industry-error[role="alert"]')].map((n) => n.innerText).join(" | "); return { text: alert, review: false, alert }; }),
      done: (seen) => !!seen.alert,
      choose: async (p) => { const label = p.locator("label.industry-file-pick"); await label.scrollIntoViewIfNeeded(); const [ch] = await Promise.all([p.waitForEvent("filechooser"), label.click()]); await ch.setFiles(o.path); },
      reveal: async (p) => { await p.locator(".field-copies").scrollIntoViewIfNeeded().catch(() => {}); },
      ...o,
    });
    for (const [c, expect] of [
      [fieldCase({ id: "fieldcopy-text-file", label: "Open a copy from another device: a text file named .json", path: FIX("text-named.json"), words: [], shot: "69-fieldcopy-text-file-refused.png" }), "refused"],
      [fieldCase({ id: "fieldcopy-json-not-a-copy", label: "Open a copy from another device: JSON that is not a field copy", path: FIX("shopping-list.json"), words: [] }), "refused"],
    ]) { if (want(c.id)) await run(ctx, c, expect); }
    await ctx.context.close();
  }
}

// ============================================================================================ Design > BCF issues: Import BCF 2.1 (merges at once: there is no review step)
export async function groupBcf(env) {
  const { want, run } = env;
  const { openDesignWithDemonstration } = await import("../../2026-10-27-assistant-boundaries/browser/lib.mjs");
  const ctx = await env.freshContext({ design: true });
  const { page } = ctx;
  const panel = page.getByRole("region", { name: "BCF issue exchange" });
  const openBcf = async (p) => {
    if (await panel.count()) return;
    if (!(await p.getByRole("button", { name: "BCF issues", exact: true }).count())) {
      await MAIN(p, "Design").click(); await p.waitForTimeout(1200);
      await p.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await p.waitForTimeout(800);
    }
    await p.getByRole("button", { name: "BCF issues", exact: true }).click(); await panel.waitFor({ state: "visible", timeout: 60000 });
  };
  await openBcf(page);
  // one topic already stored, made like a person: tick a wall, type a title, Create issue
  await panel.getByRole("checkbox", { name: /wall/i }).first().click();
  await panel.getByRole("textbox", { name: "BCF topic title" }).click(); await page.keyboard.type("BCF review I13", { delay: 1 });
  await panel.getByRole("button", { name: "Create issue" }).click();
  await panel.getByRole("status").filter({ hasText: "Created BCF topic" }).waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(2500);
  void openDesignWithDemonstration;
  const bcfCase = (o) => ({
    open: openBcf, tabName: "Takeoff", timeoutMs: 20000,
    read: (p) => p.evaluate(() => { const a = document.querySelector(".bcf-panel [role='alert']")?.innerText ?? ""; const n = document.querySelector(".bcf-panel [role='status']")?.innerText ?? ""; return { text: a, review: false, alert: a, notice: n }; }),
    done: (seen, before) => !!seen.alert && seen.alert !== before.alert,
    choose: async (p) => { const [ch] = await Promise.all([p.waitForEvent("filechooser"), panel.getByRole("button", { name: "Import BCF 2.1" }).click()]); await ch.setFiles(o.path); },
    ...o,
  });
  for (const [c, expect] of [
    [bcfCase({ id: "bcf-not-a-package", label: "Import BCF 2.1: a text file named .bcf", path: FIX("not-a-bcf.bcf"), words: ["No imported topic replaced the project store"], shot: "75-bcf-not-a-package-refused.png" }), "refused"],
    [bcfCase({ id: "bcf-version-3", label: "Import BCF 2.1: a BCF package of version 3.0", path: FIX("bcf-version-3.bcf"), words: ["Only BCF 2.1 packages are supported", "No imported topic replaced the project store"], shot: "76-bcf-version-3-refused.png" }), "refused"],
  ]) { if (want(c.id)) await run(ctx, c, expect); }
  await ctx.context.close();
}
