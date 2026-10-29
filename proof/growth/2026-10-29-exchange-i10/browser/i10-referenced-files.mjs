// I-10: missing external dependencies are reported before issue. In this app a project's originals (drawings and photos) live on the
// device outside the project record; the handover package is the project backup. At 1280x800 and 834x1112, with real pointer events:
//   open three synthetic SVG drawings with the real Open drawing chooser; Project > Backups: the Referenced files section lists all three,
//   stored and verified, with what uses each; then two of the stored originals are removed from the browser's plan store (the fixture
//   step: it stands for storage cleared or lost outside the app); Check again: both are reported missing, by name; Save project backup:
//   refused, naming both, and no backup is added; after a reload the same two are still reported.
// Expected names come from the project record the app saved, not from the app's check.
//   node i10-referenced-files.mjs [--base=...] [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `i10-referenced-files-red${tag ? "-" + tag : ""}.json` : "i10-referenced-files.json");
const evidence = makeEvidence({ schema: "xray.i10.referenced-files/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/referencedFiles.ts", "src/studio/ReferencedFilesPanel.tsx", "src/studio/referencedFiles.css", "src/studio/ProjectBackups.tsx", "src/studio/projectBackup.ts", "src/studio/documents.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const svg = (label, w) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="120" viewBox="0 0 ${w} 120"><title>${label}</title><rect x="8" y="8" width="${w - 16}" height="104" fill="none" stroke="#173b38" stroke-width="2"/><text x="20" y="64">${label}</text></svg>`;
const DRAWINGS = [["Synthetic-Ground-Plan.svg", 240], ["Synthetic-Site-Survey.svg", 260], ["Synthetic-Roof-Plan.svg", 280]];

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const job = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job);
    const backupCount = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const { projectBackupAccessForProject } = await import("/src/studio/projectBackupStorage.ts"); return (await projectBackupAccessForProject(useStudio.getState().job.id).list()).length; });
    const section = page.locator('section[aria-label="Referenced files"]');
    const openBackups = async () => {
      await page.locator("button.project-menu-trigger").click();
      await page.getByRole("button", { name: /Backups/ }).first().click();
      await section.waitFor({ timeout: 20000 });
      await page.waitForFunction(() => !!document.querySelector('section[aria-label="Referenced files"] [data-referenced-files]'), null, { timeout: 30000 });
    };
    const shown = () => section.evaluate((el) => ({
      summary: el.querySelector("[data-referenced-files]")?.textContent ?? "",
      state: el.querySelector("[data-referenced-files]")?.getAttribute("data-referenced-files") ?? null,
      files: [...el.querySelectorAll("li[data-reference]")].map((li) => ({ name: li.dataset.referenceName, status: li.dataset.reference, text: li.textContent })),
    }));

    // 1. Three synthetic drawings opened together with the real Open drawing chooser (it takes several files).
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(DRAWINGS.map(([name, w]) => ({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svg(name.replace(/\.svg$/, ""), w)) })));
    await page.waitForFunction(async (names) => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return names.every((n) => s.job.documents.some((d) => d.name === n)) && s.lastSavedJobRevision === s.job.revision; }, DRAWINGS.map(([n]) => n), { timeout: 90000 });
    await page.waitForTimeout(1500);
    const j0 = await job(), docs = j0.documents.filter((d) => d.source !== "sample");
    step("three-drawings-are-in-the-project", docs.map((d) => d.name).join(", "), docs.length === 3 && DRAWINGS.every(([n]) => docs.some((d) => d.name === n)));

    // 2. Project > Backups: all three listed, stored and verified, with what uses each.
    await openBackups();
    const before = await shown();
    step("all-referenced-files-are-listed-as-stored-and-verified", JSON.stringify(before),
      before.state === "ok" && before.summary === "All 3 referenced files are stored on this device and match their recorded identity." && before.files.length === 3 && before.files.every((f) => f.status === "present"));
    const open = before.files.find((f) => f.name === docs.find((d) => d.id === j0.activeDocumentId)?.name);
    step("the-open-drawing-is-named-as-a-dependant", open?.text ?? "none", !!open && /Used by the open drawing/.test(open.text));
    await section.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-all-referenced-files-present.png", "Project backups: the three referenced drawings, stored and verified");

    // 3. Fixture: two stored originals are removed from the plan store, as storage cleared outside the app would.
    const gone = docs.slice(0, 2);
    await page.evaluate(async (ids) => { const { useStudio } = await import("/src/studio/store.ts"); const { createBrowserPlanStore } = await import("/src/studio/documents.ts"); const store = createBrowserPlanStore(); for (const id of ids) await store.remove(useStudio.getState().job.id, id); }, gone.map((d) => d.id));
    await section.getByRole("button", { name: "Check again", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('section[aria-label="Referenced files"] [data-referenced-files]')?.getAttribute("data-referenced-files") === "problems", null, { timeout: 30000 });
    const after = await shown();
    const expected = `2 of 3 referenced files cannot be used: ${gone[0].name} is missing; ${gone[1].name} is missing.`;
    step("both-missing-files-are-reported-by-name", JSON.stringify(after), after.summary === expected && after.files.filter((f) => f.status === "missing").map((f) => f.name).sort().join() === gone.map((d) => d.name).sort().join());
    await section.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-two-files-missing.png", "after two originals are gone: both reported missing, by name, with what uses them");

    // 4. Save project backup: refused before anything is captured, naming both; no backup is added.
    const count0 = await backupCount();
    await page.getByRole("button", { name: /Save project backup/ }).click();
    const alert = page.locator(".project-backups .backup-notice[role=alert]");
    await alert.waitFor({ timeout: 30000 });
    const refusal = clean(await alert.innerText());
    const count1 = await backupCount();
    step("saving-a-backup-is-refused-naming-every-missing-file", `${refusal} | backups ${count0} -> ${count1}`,
      refusal.startsWith("2 referenced files cannot be used:") && gone.every((d) => refusal.includes(d.name + " is missing")) && /Nothing was saved\./.test(refusal) && count1 === count0);
    await alert.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-backup-refused.png", "Save project backup refused, naming both missing files; no backup added");

    // 5. After a reload the report is the same: it is read from storage, not remembered by the page.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
    await openBackups();
    const reloaded = await shown();
    step("after-a-reload-the-same-files-are-reported", reloaded.summary, reloaded.summary === expected);
    const unexpected = errors.filter((e) => !/Failed to load resource|plan bytes|source bytes|unavailable/i.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    evidence.browserErrors.push(...errors);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "I-10", red, failure, evidence });
