// One recipe per store: how a person reaches it, ONE real-click edit that makes it write, where the record lives, and where the app tells the person it did not save.
// Written from a read-only scouting pass over the live app (headless, real clicks), then rewritten for this proof. Synthetic data only.
import { SVG, jobId, openDrawing, readIdb, readLocal, squash, storeState } from "./lib.mjs";

const texts = async (loc) => { const n = await loc.count(); const out = []; for (let i = 0; i < n; i++) { const t = squash(await loc.nth(i).innerText().catch(() => "")); if (t) out.push(t); } return out.join(" | "); };
const filler = (n, seed = 7) => { let s = seed >>> 0, out = ""; const abc = "abcdefghijklmnopqrstuvwxyz0123456789"; while (out.length < n) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out += abc[(s >>> 24) % abc.length]; } return out; };
const tapAt = async (page, [x, y]) => {
  const p = await page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, 240, 120]);
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250);
};
const focusSheet = async (page) => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };

/** Real clicks: lock the scale from the rectangle's width (22.4 m) and trace one run on the synthetic drawing. Leaves the app on Takeoff > Measure. */
export async function traceRun(page) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30000 });
  await page.getByPlaceholder("e.g. 5.4").fill("22.4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await focusSheet(page);
  await tapAt(page, [8, 60]); await tapAt(page, [232, 60]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  await focusSheet(page);
  await tapAt(page, [30, 30]); await tapAt(page, [200, 30]); await tapAt(page, [200, 90]);
  await page.getByRole("button", { name: "Finish trace", exact: true }).click();
  await page.waitForTimeout(800);
}
async function openFenceEstimate(page) {
  await traceRun(page);
  const sel = page.locator("label", { hasText: "Takeoff type" }).locator("select").first();
  await sel.scrollIntoViewIfNeeded(); await sel.selectOption("fencing"); await page.waitForTimeout(600);
  await page.locator("label", { hasText: "Assembly / system" }).locator("select").first().selectOption("colorbond"); await page.waitForTimeout(400);
  await page.locator("label", { hasText: "Profile / product" }).locator("input").first().fill("Good Neighbour"); await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForTimeout(2500);
  await page.locator('section[aria-label="Fencing bay layout"]').waitFor({ timeout: 20000 });
}

const openSettings = async (page, tab) => {
  const button = page.getByRole("button", { name: "Settings", exact: true }).first();
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  const aside = page.locator('aside[aria-label="Settings"]'); await aside.waitFor();
  await aside.locator("nav").getByRole("button", { name: tab, exact: true }).click();
  return aside;
};

export const recipes = {
  // ---- display and measurement choices (localStorage, merged on write) ----
  settings: {
    id: "settings", label: "Display and measurement choices", kind: "local", needsDrawing: false,
    words: /storage is full/,
    async setup(page) {
      const aside = await openSettings(page, "Measurement");
      await page.waitForFunction(() => { const c = [...document.querySelectorAll('aside[aria-label="Settings"] input[type=checkbox]')]; return c.length && c.every((x) => !x.disabled); });
      return aside;
    },
    async edit(page) { const aside = await openSettings(page, "Measurement"); await aside.getByLabel("Show manual markups").click(); await page.waitForTimeout(500); },
    /** The next change that can be stored (a different control): it must carry the choice that could not be stored. */
    async retry(page) { const aside = await openSettings(page, "Measurement"); await aside.getByLabel("Snap to vectors").click(); await page.waitForTimeout(500); },
    async failureText(page) { return texts(page.locator('[data-testid="settings-save-warning"]')); },
    async stored(page) { return readLocal(page, "xray:project-workspace-settings:v1:"); },
    applied: (stored) => Object.values(stored).some((v) => v && JSON.parse(v).showMan === false),
    async screenshotTarget(page) { return page.locator('aside[aria-label="Settings"]'); },
  },
  framing: {
    id: "framing", label: "Framing defaults", kind: "local", needsDrawing: false,
    words: /storage is full/,
    async setup(page) { const aside = await openSettings(page, "Framing"); await page.getByTestId("framing-settings").waitFor(); return aside; },
    async edit(page) {
      await openSettings(page, "Framing");
      const input = page.locator("#framing-default-wallHeightM"); await input.scrollIntoViewIfNeeded(); await input.click(); await input.fill("2.77"); await input.press("Enter");
      await page.waitForTimeout(500);
    },
    async failureText(page) { return texts(page.locator('[data-testid="framing-save-error"]')); },
    async stored(page) { return readLocal(page, "xray:framing-defaults:v3:"); },
    applied: (stored) => Object.values(stored).some((v) => v && JSON.parse(v).values.wallHeightM === 2.77),
    async screenshotTarget(page) { return page.locator('aside[aria-label="Settings"]'); },
  },
  rolepreset: {
    id: "rolepreset", label: "Where the app opens (Settings > Layout)", kind: "local", needsDrawing: false,
    words: /could not keep it/,
    async setup(page) { await openSettings(page, "Layout"); await page.getByRole("group", { name: "Role preset" }).waitFor(); },
    async edit(page) { const aside = await openSettings(page, "Layout"); await aside.getByRole("group", { name: "Role preset" }).getByRole("button", { name: "Architect", exact: true }).click(); await page.waitForTimeout(500); },
    async failureText(page) { const t = await texts(page.locator('aside[aria-label="Settings"] p[role="status"]')); return /Kept on this device/.test(t) ? "" : t; },
    async stored(page) { return readLocal(page, "xray.role-preset.v1"); },
    applied: (stored) => Object.values(stored).some((v) => v === "architect"),
    async screenshotTarget(page) { return page.locator('aside[aria-label="Settings"] p[role="status"]').first(); },
  },
  refsheet: {
    id: "refsheet", label: "Reference price sheet", kind: "local", needsDrawing: false,
    words: /storage is full/,
    async setup(page) { await openSettings(page, "Price sheets"); await page.getByRole("heading", { name: "Reference price sheet" }).waitFor(); await page.getByRole("button", { name: "Add rate", exact: true }).waitFor(); await page.waitForTimeout(500); },
    async edit(page, tag) {
      if (!(await page.getByRole("heading", { name: "Reference price sheet" }).count())) await openSettings(page, "Price sheets");
      await page.getByRole("button", { name: "Add rate", exact: true }).click();
      await page.locator('input[aria-label^="Description "]').last().fill(tag);
      await page.locator('input[aria-label^="Unit "]').last().fill("each");
      await page.locator('input[aria-label^="Rate "]').last().fill("12.5");
      await page.getByRole("button", { name: "Save price sheet", exact: true }).click(); await page.waitForTimeout(600);
    },
    async retry(page) { await page.getByRole("button", { name: "Save price sheet", exact: true }).click(); await page.waitForTimeout(600); },
    async failureText(page) { const s = page.locator('aside[aria-label="Settings"] p[role="status"]'); const t = await texts(s); return /saved on this device/i.test(t) ? "" : t; },
    async stored(page) { return readLocal(page, "xray:reference-price-sheet:v2:"); },
    async newer(page, tag = "NEWER-WINDOW-ROW") {
      const id = await jobId(page); const key = "xray:reference-price-sheet:v2:" + encodeURIComponent(id);
      return page.evaluate(([k, t]) => { const raw = localStorage.getItem(k); const v = raw ? JSON.parse(raw) : { currency: "AUD", rows: [] }; v.currency = "NZD"; v.rows.push({ id: "newer-" + t, description: t, unit: "m", rate: "99" }); localStorage.setItem(k, JSON.stringify(v)); return localStorage.getItem(k); }, [key, tag]);
    },
    staleWords: /changed in another window/,
    async screenshotTarget(page) { return page.locator('aside[aria-label="Settings"]'); },
  },
  // ---- sheet references (Design > Architectural workspace > Drawing sheets) ----
  sheetrefs: {
    id: "sheetrefs", label: "Cross-sheet references", kind: "local", needsDrawing: false,
    words: /storage is full/,
    async setup(page) {
      await page.getByRole("button", { name: "Design", exact: true }).first().click();
      await page.getByRole("button", { name: "Architectural workspace" }).click();
      await page.locator("svg.architect-plan").waitFor();
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Drawing sheets" }).click();
      await page.locator('section[aria-label="Cross-sheet references"]').waitFor();
      await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click();
      await page.getByText("Drawing sheet added and saved.").first().waitFor(); await page.waitForTimeout(500);
    },
    async edit(page, tag) {
      const section = page.locator('section[aria-label="Cross-sheet references"]');
      await section.getByLabel("Reference label", { exact: true }).fill(tag);
      await section.getByRole("button", { name: "Add reference", exact: true }).click(); await page.waitForTimeout(700);
    },
    async failureText(page) { const t = await texts(page.locator('section[aria-label="Cross-sheet references"]').locator("[role=alert],[role=status]")); return t.replace(/^Saved\.$/, ""); },
    async stored(page) { return readLocal(page, "xray:sheet-references:v1:"); },
    async newer(page) {
      const id = await jobId(page); const k = "xray:sheet-references:v1:" + encodeURIComponent(id);
      // the other writer adds a reference from the sheet that is open here, to the sheet this window offers as a target, so it shows in the list once the saved copy is read again
      const fromSheetId = await page.getByLabel("Active drawing sheet").inputValue(), toSheetId = await page.getByLabel("Reference target sheet").inputValue();
      return page.evaluate(([key, projectId, from, to]) => { const cur = localStorage.getItem(key) ? JSON.parse(localStorage.getItem(key)) : { projectId, references: [] };
        const refs = cur.references.concat([{ id: "other-window-ref", label: "Newer window ref", fromSheetId: from, toSheetId: to, toIssueId: null, createdAt: "2026-10-27T00:00:00.000Z" }]);
        const raw = JSON.stringify({ projectId: cur.projectId, references: refs }); localStorage.setItem(key, raw); return raw; }, [k, id, fromSheetId, toSheetId]);
    },
    staleWords: /changed in another window/,
    /** The form is hidden while the references are blocked; after "Reload saved references" it is back with what was typed, next to the newer reference. */
    keepsTyped: async (page, tag) => {
      const section = page.locator('section[aria-label="Cross-sheet references"]');
      const reload = section.getByRole("button", { name: "Reload saved references" });
      if (await reload.count()) { await reload.click(); await page.waitForTimeout(500); }
      return (await section.getByLabel("Reference label", { exact: true }).inputValue()) === tag;
    },
    async screenshotTarget(page) { return page.locator('section[aria-label="Cross-sheet references"]'); },
  },
  // ---- the structural connection trial (a real button creates the separate trial project and imports the public reference PDF) ----
  connection: {
    id: "connection", label: "Connection review", kind: "local", needsDrawing: false,
    words: /storage is full/,
    async setup(page) {
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Quantities & components/ }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Open bolt-count trial in a separate project/ }).click();
      await page.getByRole("region", { name: "Structural connection counting trial" }).waitFor({ timeout: 90000 });
      await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => x.innerText.includes("Export connection count")); return b && !b.disabled; }, null, { timeout: 60000 });
      await page.waitForTimeout(800);
    },
    async edit(page, tag, beam = /^Beam I1 .* N( .)?$/) {
      const r = page.getByRole("region", { name: "Structural connection counting trial" });
      await r.getByRole("button", { name: beam }).first().click();
      const note = r.getByLabel("Review note", { exact: true }); await note.click(); await note.fill(tag);
      await r.getByLabel(/I checked this connection count against the source/).check();
      await r.getByRole("button", { name: "Save connection review" }).click(); await page.waitForTimeout(800);
    },
    async retry(page) { await page.getByRole("region", { name: "Structural connection counting trial" }).getByRole("button", { name: "Save connection review" }).click(); await page.waitForTimeout(800); },
    async failureText(page) { return texts(page.getByRole("region", { name: "Structural connection counting trial" }).locator("[role=alert]")); },
    async stored(page) { return readLocal(page, "xray:connection-trial:"); },
    async newer(page) {
      const k = Object.keys(await readLocal(page, "xray:connection-trial:"))[0];
      return page.evaluate(async (key) => { const { createTrial } = await import("/src/studio/construction/connectionTrial.ts"); const s = (await import("/src/studio/store.ts")).useStudio.getState();
        const cur = localStorage.getItem(key) ? JSON.parse(localStorage.getItem(key)) : createTrial(s.job.id); const last = cur.reviews[cur.reviews.length - 1]; last.note = "NEWER-WINDOW-NOTE"; last.reviewed = true; last.revision += 4; const raw = JSON.stringify(cur); localStorage.setItem(key, raw); return raw; }, k ?? ("xray:connection-trial:" + encodeURIComponent(await jobId(page)) + ":28fe1e51d38cbb1347e5875870b60bcd4ed9a9a0b9dc66e1bf5a611ce3f693f6"));
    },
    staleWords: /changed in another session/,
    /** The typed review text must still be on screen (in the form or in the kept-text notice) after Retry restore. */
    async typedKept(page, tag) {
      const r = page.getByRole("region", { name: "Structural connection counting trial" });
      return (await r.getByLabel("Review note", { exact: true }).inputValue()) === tag || (await texts(r.getByTestId("connection-unsaved-text"))).includes(tag);
    },
    async pressRetryRestore(page) { await page.getByRole("region", { name: "Structural connection counting trial" }).getByRole("button", { name: "Retry restore" }).click(); await page.waitForTimeout(500); },
    async typedTarget(page) { return page.getByRole("region", { name: "Structural connection counting trial" }).getByLabel("Review note", { exact: true }); },
    async screenshotTarget(page) { return page.getByTestId("connection-save-failure"); },
  },
  // ---- the Altitude source takeoff (the public tower set is not in the repository: the panel is mounted by giving the open synthetic drawing its identity, edits are real clicks) ----
  srctakeoff: {
    id: "srctakeoff", label: "Source takeoff", kind: "local", needsDrawing: true,
    words: /storage is full/,
    async setup(page) {
      await page.evaluate(async (sha) => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); const docId = s.job.activeDocumentId;
        useStudio.setState({ job: { ...s.job, documents: s.job.documents.map((d) => (d.id === docId ? { ...d, sha256: sha } : d)) }, activePlanBinary: s.activePlanBinary ? { ...s.activePlanBinary, sha256: sha } : s.activePlanBinary }); },
      "0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7");
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Quantities & components/ }).first().click(); await page.waitForTimeout(600);
      const sw = page.getByRole("button", { name: "Components & source trials" }); if (await sw.count()) await sw.click().catch(() => {});
      await page.getByRole("region", { name: "Altitude source takeoff" }).waitFor({ timeout: 30000 }); await page.waitForTimeout(500);
    },
    async edit(page, tag) {
      const r = page.getByRole("region", { name: "Altitude source takeoff" });
      const note = r.getByLabel("Count / review note", { exact: true }); await note.scrollIntoViewIfNeeded(); await note.click(); await note.fill(tag);
      await r.getByRole("button", { name: "Save group", exact: true }).click(); await page.waitForTimeout(800);
    },
    async retry(page) { await page.getByRole("region", { name: "Altitude source takeoff" }).getByRole("button", { name: "Save group", exact: true }).click(); await page.waitForTimeout(800); },
    async failureText(page) { return texts(page.getByRole("region", { name: "Altitude source takeoff" }).getByTestId("takeoff-group-save-failure")); },
    async stored(page) { return readLocal(page, "xray:source-takeoff:v1:"); },
    async newer(page) {
      const k = "xray:source-takeoff:v1:" + encodeURIComponent(await jobId(page)) + ":0136bfd4e943f648a74ce0877e5c20ea835b045a679483f465f0a1738a6805a7";
      return page.evaluate(async (x) => { const { createAltitudeTakeoff } = await import("/src/studio/construction/altitudeTakeoff.ts"); const s = (await import("/src/studio/store.ts")).useStudio.getState();
        const cur = localStorage.getItem(x) ? JSON.parse(localStorage.getItem(x)) : createAltitudeTakeoff(s.job.id); cur.revision += 4; const row = cur.rows.find((r) => r.id === "hotel-entrance"); row.note = "NEWER-WINDOW-NOTE"; row.revision += 4; const raw = JSON.stringify(cur); localStorage.setItem(x, raw); return raw; }, k);
    },
    staleWords: /changed in another session/,
    async screenshotTarget(page) { return page.getByTestId("takeoff-group-save-failure"); },
  },
  // ---- recipe decisions (Estimate > fencing bay layout / assumptions) ----
  recipes: {
    id: "recipes", label: "Recipe decisions", kind: "local", needsDrawing: true,
    words: /storage is full/,
    async setup(page) { await openFenceEstimate(page); },
    async edit(page, tag) {
      await page.getByPlaceholder("Name required to accept or reopen assumptions").fill(tag);
      const accept = page.getByRole("button", { name: "Accept assumption" });
      if (await accept.count()) await accept.first().click(); else await page.getByRole("button", { name: "Reopen" }).first().click();
      await page.waitForTimeout(900);
    },
    async failureText(page) { const n = page.locator(".integrity-notice, [role=alert]").filter({ hasText: "Recipe decisions need attention" }).first(); return (await n.count()) ? squash(await n.innerText()) : ""; },
    async cardText(page) { const c = page.locator("section.bom-panel [role=alert]").first(); return (await c.count()) ? squash(await c.innerText()) : ""; },
    async stored(page) { return readLocal(page, "xray:fencing-recipe-state:v1:"); },
    applied: (stored, tag) => Object.values(stored).some((v) => v && v.includes(tag)),
    /** Another writer's NEWER decisions: the first unresolved assumption genuinely accepted (revision + 1, digest recomputed by the app's own code). */
    async newer(page, tag = "RC-OTHER-WINDOW") {
      const key = "xray:fencing-recipe-state:v1:" + encodeURIComponent(await jobId(page));
      return page.evaluate(async ([k, t]) => { const { acceptRecipeAssumption } = await import("/src/studio/fencingRecipes.ts"); const rec = JSON.parse(localStorage.getItem(k));
        const recipe = rec.recipeSet.recipes.find((r) => r.assumptions.some((a) => a.status === "unresolved")); const a = recipe.assumptions.find((x) => x.status === "unresolved");
        const next = await acceptRecipeAssumption(rec.recipeSet, { recipeId: recipe.id, assumptionId: a.id, expectedSetRevision: rec.recipeSet.revision, expectedRecipeRevision: recipe.revision, actor: t, at: new Date().toISOString() });
        localStorage.setItem(k, JSON.stringify({ schema: rec.schema, jobId: rec.jobId, recipeSet: next.recipeSet })); return localStorage.getItem(k); }, [key, tag]);
    },
    staleWords: /changed in another window/,
    async screenshotTarget(page) { return page.locator(".integrity-notice, [role=alert]").filter({ hasText: "Recipe decisions need attention" }).first(); },
  },
  // ---- the export list (Takeoff > Download summary CSV) ----
  exportlog: {
    id: "exportlog", label: "Export list", kind: "local", needsDrawing: true,
    words: /downloaded, but this browser could not save a note/,
    async setup(page) { await traceRun(page); },
    async edit(page) {
      const button = page.getByRole("button", { name: "Download summary CSV", exact: true }); await button.scrollIntoViewIfNeeded();
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), button.click()]);
      await page.waitForTimeout(900); return { filename: download.suggestedFilename() };
    },
    async failureText(page) { return texts(page.getByTestId("export-not-logged")); },
    async stored(page) { return readLocal(page, "xray:export-log:v1:"); },
    applied: (stored) => Object.values(stored).some((v) => v && JSON.parse(v).entries.length >= 1),
    async screenshotTarget(page) { return page.getByTestId("export-not-logged"); },
  },
  // ---- IndexedDB: the project material register ----
  materials: {
    id: "materials", label: "Material register", kind: "idb", needsDrawing: true,
    words: /storage is full/,
    async setup(page) {
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Quantities & components", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Project material takeoff", exact: true }).first().click();
      const panel = page.locator('section[aria-label="Project material takeoff"]'); await panel.waitFor();
      await panel.getByRole("button", { name: "Source documents", exact: true }).click();
      await panel.getByRole("button", { name: "Register active drawing", exact: true }).click();
      await panel.getByText("Project material inventory saved.").waitFor();
      await panel.getByRole("button", { name: "Materials", exact: true }).click();
    },
    /** Add physical material with long notes (a full IndexedDB refuses writes of about 20 KB or more, so the record is made that big with harmless text). */
    async edit(page, tag, { pad = true } = {}) {
      const panel = page.locator('section[aria-label="Project material takeoff"]');
      if (!(await panel.getByRole("button", { name: "Add physical material", exact: true }).count())) return "no-form";
      await panel.getByRole("button", { name: "Add physical material", exact: true }).click();
      await panel.getByLabel("Description", { exact: true }).fill(tag);
      await panel.getByLabel("Stock / order line code", { exact: true }).fill("CODE-" + tag.slice(0, 30));
      await panel.getByLabel("Unique physical scope key", { exact: true }).fill("KEY-" + tag.slice(0, 30));
      if (pad) {
        await panel.getByLabel("Material specification", { exact: true }).fill(filler(2900, 1));
        await panel.getByLabel("Quantity calculation / method", { exact: true }).fill(filler(2900, 2));
        await panel.getByLabel("Unresolved components / properties", { exact: true }).fill(filler(2900, 3));
        await panel.getByLabel("Source / supplier reference").fill(filler(1900, 4));
        await panel.getByLabel("Review note", { exact: true }).fill(filler(2900, 5));
      }
      await panel.getByRole("button", { name: "Save physical material", exact: true }).click();
      try { await page.waitForFunction(() => { const p = document.querySelector('section[aria-label="Project material takeoff"]'); if (!p) return false; return !!p.querySelector('[role="alert"]') || !/Add physical material|Edit physical material/.test(Array.from(p.querySelectorAll("h2")).map((h) => h.innerText).join("|")); }, null, { timeout: 20000, polling: 100 }); } catch { return "no-visible-outcome"; }
      return (await panel.locator('[role="alert"]').count()) ? "alert" : "closed";
    },
    async retry(page, tag) { const p = page.locator('section[aria-label="Project material takeoff"]'); await p.getByRole("button", { name: "Save physical material", exact: true }).click(); await page.waitForTimeout(1200); return tag; },
    async failureText(page) { return texts(page.locator('section[aria-label="Project material takeoff"] [role="alert"]')); },
    async stored(page) { return readIdb(page, "xray-project-materials-v1", "inventories"); },
    applied: (stored, tag) => Object.values(stored).some((v) => v && v.includes(tag)),
    /** Another window's newer register: the stored record with its revision raised by 10, written straight into the database. */
    async newer(page) {
      return page.evaluate(() => new Promise((resolve, reject) => { const q = indexedDB.open("xray-project-materials-v1"); q.onerror = () => reject(q.error);
        q.onsuccess = () => { const db = q.result; const tx = db.transaction("inventories", "readwrite"); const os = tx.objectStore("inventories"); const keys = os.getAllKeys();
          keys.onsuccess = () => { const key = keys.result[0]; const g = os.get(key); g.onsuccess = () => { const v = JSON.parse(g.result); v.revision += 10; const raw = JSON.stringify(v); os.put(raw, key); tx.oncomplete = () => { db.close(); resolve(raw); }; }; }; }; }));
    },
    staleWords: /changed in another window/,
    async pressRetryRestore(page) { await page.locator('section[aria-label="Project material takeoff"]').getByRole("button", { name: "Retry restore" }).click(); await page.waitForTimeout(800); },
    async typedTarget(page) { return page.locator('section[aria-label="Project material takeoff"]').getByLabel("Description", { exact: true }); },
    async typedKept(page, tag) { const p = page.locator('section[aria-label="Project material takeoff"]'); return (await p.getByLabel("Description", { exact: true }).count()) > 0 && (await p.getByLabel("Description", { exact: true }).inputValue()) === tag; },
    async screenshotTarget(page) { return page.locator('section[aria-label="Project material takeoff"] [role="alert"]'); },
  },
  // ---- IndexedDB: the original drawing bytes ----
  plan: {
    id: "plan", label: "Drawing import (original file bytes)", kind: "idb", needsDrawing: false,
    words: /storage is full/,
    async setup(page) { await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(800); },
    async edit(page, tag, { sizeKb = 40 } = {}) {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>' + tag + '</title><desc>' + filler(sizeKb * 1024, 11) + '</desc><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
      const before = await storeState(page, (s) => s.job.documents.length);
      const staleNotice = (await page.locator(".integrity-notice,.building-error").count()) > 0;
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
      await chooser.setFiles({ name: tag + ".svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
      const t0 = Date.now();
      for (;;) {
        if (await storeState(page, (s) => s.job.documents.length) > before) return "imported";
        const notice = (await page.locator(".integrity-notice,.building-error").count()) > 0;
        if (notice && !staleNotice) return "notice";
        if (Date.now() - t0 > (staleNotice ? 9000 : 30000)) return notice ? "notice" : "no-visible-outcome";
        await page.waitForTimeout(150);
      }
    },
    async failureText(page) { return texts(page.locator(".integrity-notice,.building-error")); },
    async stored(page) { return readIdb(page, "xray-plan-content-v1", "projectDocuments"); },
    applied: (stored, tag) => Object.keys(stored).length >= 1 && JSON.stringify(Object.values(stored)).includes(tag),
    async projectDocs(page) { return storeState(page, (s) => s.job.documents.map((d) => d.name)); },
    async screenshotTarget(page) { return page.locator(".integrity-notice,.building-error").first(); },
  },
  // ---- IndexedDB: site photos ----
  photo: {
    id: "photo", label: "Site photo", kind: "idb", needsDrawing: false,
    words: /storage is full/,
    async setup(page) { await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(800); await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.locator("section.photo-evidence-panel").waitFor(); await page.locator("section.photo-evidence-panel").scrollIntoViewIfNeeded(); },
    async edit(page, tag) {
      const png = await makePng(140, 140, 5);
      const section = page.locator("section.photo-evidence-panel");
      const before = await section.locator("article.photo-evidence-card").count();
      const stale = (await section.locator('[role="alert"].photo-evidence-error').count()) > 0;
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), section.getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]);
      await chooser.setFiles({ name: tag + ".png", mimeType: "image/png", buffer: png });
      const t0 = Date.now();
      for (;;) {
        if ((await section.locator("article.photo-evidence-card").count()) > before) return "added";
        const alert = (await section.locator(".photo-evidence-error").count()) > 0;
        if (alert && !stale) return "alert";
        if (Date.now() - t0 > (stale ? 9000 : 30000)) return alert ? "alert" : "no-visible-outcome";
        await page.waitForTimeout(150);
      }
    },
    async failureText(page) { return texts(page.locator("section.photo-evidence-panel .photo-evidence-error")); },
    async stored(page) { return readIdb(page, "xray-photo-content-v2", "project-photo-content"); },
    applied: (stored, tag) => JSON.stringify(Object.values(stored)).includes(tag),
    async screenshotTarget(page) { return page.locator("section.photo-evidence-panel"); },
  },
  // ---- IndexedDB: saved 3D sites ----
  site: {
    id: "site", label: "Saved 3D site", kind: "idb", needsDrawing: false,
    words: /storage is full/,
    async setup(page) {
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Renders", exact: true }).first().click();
      await page.getByText("Import 3D site").first().waitFor();
    },
    async edit(page, tag, { sizeKb = 40 } = {}) {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByText("Import 3D site").first().click()]);
      await chooser.setFiles({ name: tag + ".glb", mimeType: "model/gltf-binary", buffer: makeGlb(tag, sizeKb) });
      await page.getByRole("button", { name: "Save site", exact: true }).waitFor();
      await page.getByRole("button", { name: "Save site", exact: true }).click();
      const t0 = Date.now(); const section = page.locator("section").filter({ has: page.getByText("Import 3D site") }).first();
      for (;;) {
        const t = squash(await section.locator('p[role="status"]').first().innerText().catch(() => ""));
        if (/Site saved to this project/.test(t)) return "saved";
        if (t && !/^(Saving site|Loading saved sites)/.test(t)) return "message";
        if (Date.now() - t0 > 6000 && t === "") return "no-visible-outcome";
        if (Date.now() - t0 > 30000) return "no-visible-outcome";
        await page.waitForTimeout(150);
      }
    },
    async retry(page) { await page.getByRole("button", { name: "Save site", exact: true }).click(); await page.waitForFunction(() => /Site saved to this project/.test(document.body.innerText), null, { timeout: 20000 }); },
    async failureText(page) { const section = page.locator("section").filter({ has: page.getByText("Import 3D site") }).first(); return squash(await section.locator('p[role="status"]').first().innerText().catch(() => "")).replace(/^Site saved to this project on this device\.$/, ""); },
    async stored(page) { return { ...(await readIdb(page, "xray-project-sites-v1", "summaries")), ...Object.fromEntries(Object.entries(await readIdb(page, "xray-project-sites-v1", "files")).map(([k, v]) => ["file" + k, v])) }; },
    applied: (stored, tag) => JSON.stringify(Object.values(stored)).includes(tag),
    async screenshotTarget(page) { return page.locator("section").filter({ has: page.getByText("Import 3D site") }).first(); },
  },
  // ---- IndexedDB: saved project backups (src/studio/ProjectBackups.tsx is claimed by another chat: this case OBSERVES and records the gap) ----
  backups: {
    id: "backups", label: "Saved project backup", kind: "idb", needsDrawing: true, knownGap: "ProjectBackups.tsx shows only error.message and a full browser gives an empty one",
    words: /storage is full/,
    async setup(page) {
      await page.getByRole("button", { name: /^Project\b/ }).first().click();
      await page.getByRole("button", { name: /Backups/ }).first().click();
      await page.locator(".project-backups").waitFor();
      await page.locator(".project-backups").getByRole("button", { name: /Save project backup/ }).waitFor();
      await page.waitForFunction(() => { const b = [...document.querySelectorAll(".project-backups button")].find((x) => /Save project backup/.test(x.innerText)); return b && !b.disabled; });
    },
    async edit(page, tag) {
      const d = page.locator(".project-backups");
      await d.getByLabel("Backup name").fill(tag);
      await d.getByRole("button", { name: /Save project backup/ }).click();
      const t0 = Date.now();
      for (;;) {
        const names = await d.locator(".backup-item h3").allInnerTexts();
        if (names.some((n) => n.includes(tag))) return "saved";
        if ((await d.locator('.backup-notice[role="alert"]').allInnerTexts()).join("").trim()) return "alert";
        if (Date.now() - t0 > 2500 && (await d.getAttribute("aria-busy")) !== "true") return "no-visible-outcome";
        if (Date.now() - t0 > 60000) return "no-visible-outcome";
        await page.waitForTimeout(150);
      }
    },
    async failureText(page) { return texts(page.locator('.project-backups .backup-notice[role="alert"], .project-backups p[role="status"]')); },
    async stored(page) { return { ...(await readIdb(page, "xray-workspace-backups-v1", "summaries")), ...Object.fromEntries(Object.entries(await readIdb(page, "xray-workspace-backups-v1", "packages")).map(([k, v]) => ["pkg" + k, v])) }; },
    applied: (stored, tag) => JSON.stringify(Object.values(stored)).includes(tag),
    async screenshotTarget(page) { return page.locator(".project-backups"); },
  },
};

/** A valid PNG of noise (random pixels, so it does not compress), about w*h*3 bytes. */
export async function makePng(w, h, seed = 3) {
  const zlib = await import("node:zlib"); let s = seed >>> 0;
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w * 3; x++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; raw[y * (w * 3 + 1) + 1 + x] = s >>> 24; } }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td) >>> 0); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 0 })), chunk("IEND", Buffer.alloc(0))]);
}
export { SVG, openDrawing };

/** A synthetic Looplet-style GLB (one triangle, no external resources) padded with harmless notes to about sizeKb KB; passes inspectSiteFile. */
export function makeGlb(address, sizeKb = 40) {
  const pos = Buffer.alloc(36); [0, 0, 0, 10, 0, 0, 0, 0, 10].forEach((v, i) => pos.writeFloatLE(v, i * 4));
  const json = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0], extras: { loopletSite: { schema: "looplet.site/v1", address, center: [153, -27], coordinateSystem: { unit: "metre", verticalScale: 1, verticalDatum: "synthetic" }, terrain: { source: { label: "Synthetic site" } }, notes: [filler(sizeKb * 1024, 21)] } } }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [10, 0, 10] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }] };
  let jt = Buffer.from(JSON.stringify(json)); jt = Buffer.concat([jt, Buffer.alloc((4 - (jt.length % 4)) % 4, 0x20)]);
  const total = 12 + 8 + jt.length + 8 + pos.length; const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8); out.writeUInt32LE(jt.length, 12); out.writeUInt32LE(0x4e4f534a, 16); jt.copy(out, 20);
  const b = 20 + jt.length; out.writeUInt32LE(pos.length, b); out.writeUInt32LE(0x004e4942, b + 4); pos.copy(out, b + 8);
  return out;
}
