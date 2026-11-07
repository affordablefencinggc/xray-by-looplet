// Q-12 look-only pass at 390x844 and 820x1180 (headless Chromium, fresh context per size, synthetic data, nothing asserted).
// The same three situations as q12-journey.mjs, done once: a refused drawing (a PDF with no pages), a stale project library (Move to bin after the other window changed the registry) and a
// cancelled AI layout. For each: is the sentence inside the window, is anything cut off, does the page scroll sideways. These two sizes are LOOK-ONLY (the project's browser evidence is
// 1280x800 and 834x1112); the multi-view-audit device frame cannot host this app headless ($_TSR error), so these are plain viewports and not the frame.
//   node q12-phone-look.mjs <base url>
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, shotWriter } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { installProvider } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const resultPath = join(import.meta.dirname, "q12-phone-look.json");
const SIZES = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const NO_PAGES = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n";
const LAYOUT = { name: "Synthetic studio layout", assumptions: ["Egress widths are not checked."], walls: [{ a: [0, 0], b: [9000, 0] }, { a: [9000, 0], b: [9000, 6000] }, { a: [9000, 6000], b: [0, 6000] }, { a: [0, 6000], b: [0, 0] }], openings: [], rooms: [{ name: "Studio", point: [4500, 3000] }] };
const evidence = makeEvidence({ schema: "xray.q12.phone-look/v1", baseUrl, mode: "look-only", repoRoot, sourcePaths: ["src/studio/projectRecycleBin.ts", "src/studio/architect/ArchitectAi.tsx", "src/studio/documents.ts"] });
const shot = shotWriter({ packageDir, evidence, red: false });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const tab = async (page, name) => { await MAIN(page, name).click(); await page.waitForTimeout(900); };
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
const sideways = (page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
const where = async (loc, page) => { const b = await loc.first().boundingBox().catch(() => null); const vh = page.viewportSize().height; return b ? { top: Math.round(b.y), bottom: Math.round(b.y + b.height), inWindow: b.y >= 0 && b.y + b.height <= vh } : null; };

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.looks = [];
  for (const vp of SIZES) {
    const look = (id, value) => { evidence.looks.push({ size: vp.name, id, value }); console.log(`[${vp.name}] ${id} = ${JSON.stringify(value).slice(0, 300)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { look(id + "-could-not-be-reached", squash(String(e.message ?? e)).slice(0, 240)); } };

    await attempt("refused-drawing", async () => {
      const errors = []; const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
      await tab(page, "Drawings");
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click({ force: true })]);
      await chooser.setFiles({ name: "no-pages.pdf", mimeType: "application/pdf", buffer: Buffer.from(NO_PAGES) }); await page.waitForTimeout(2500);
      const s = page.getByText(/No plans were imported/);
      look("refused-drawing", { sentence: (await s.count()) >= 1, text: squash(await s.first().innerText().catch(() => "")).slice(0, 200), where: await where(s, page), sidewaysPx: await sideways(page), browserErrors: errors.length });
      await shot(page, vp.name, "13-refused-drawing.png", "a PDF with no pages refused at " + vp.name);
      await context.close();
    });

    await attempt("stale-library", async () => {
      const errors = []; const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
      const job = () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")); } catch { return null; } });
      await page.locator(".project-name").click();
      await page.getByLabel("Project name", { exact: true }).fill("Stale subject");
      await page.getByRole("button", { name: "Save project name" }).click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name === "Stale subject", null, { timeout: 30000 });
      await closeDialogs(page);
      const job1 = (await job()).id;
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
      await closeDialogs(page);
      await MAIN(page, "Project").click(); await page.waitForTimeout(600);
      await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(900);
      const row = page.locator(`li[data-project-id="${job1}"]`);
      await page.evaluate(async ({ id }) => {
        const m = await import("/src/studio/projectRegistry.ts"), reg = m.readRegistryStrict(localStorage);
        localStorage.setItem(m.PROJECT_REGISTRY_KEY, m.serializeRegistry({ ...reg, entries: reg.entries.map((e) => e.id === id ? { ...e, deletedAt: "2026-01-01T00:00:00.000Z" } : e) }));
      }, { id: job1 });
      await row.getByRole("button", { name: "Move to bin", exact: true }).click(); await page.waitForTimeout(1200);
      const s = page.locator(".project-library [role=alert], .project-library [role=status]").filter({ hasText: /library changed|Refresh/ });
      look("stale-library", { sentence: (await s.count()) >= 1, text: squash(await s.first().innerText().catch(() => "")).slice(0, 200), where: await where(s, page), rowStillListed: (await row.count()) === 1, sidewaysPx: await sideways(page), browserErrors: errors.length });
      await shot(page, vp.name, "14-stale-library-refused.png", "a stale Move to bin refused at " + vp.name, ".project-library");
      await context.close();
    });

    await attempt("ai-layout-cancel", async () => {
      const errors = []; const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
      await page.route("**/api/material-ai", (route) => route.fulfill({ json: { provider: "Gemini", model: "gemini-test-fixture", configured: true, available: true, message: "Deterministic test fixture" } }));
      await page.route("**/api/architect-ai", async (route) => {
        const raw = route.request().postData(), body = JSON.parse(raw);
        await new Promise((resolve) => setTimeout(resolve, 3000));
        try { await route.fulfill({ json: { run: { schema: "xray.architect-ai/v1", id: body.requestId, projectId: body.projectId, designRevision: body.designRevision, result: LAYOUT, provider: "Gemini (deterministic fixture)", model: "gemini-test-fixture", requestDigest: createHash("sha256").update(raw).digest("hex") } } }); } catch { /* aborted */ }
      });
      await installProvider(page, { delayMs: 3000 });
      await tab(page, "Design");
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(1800);
      await page.getByRole("button", { name: "AI layout", exact: true }).click(); await page.waitForTimeout(1200);
      await page.waitForFunction(() => { const b = [...document.querySelectorAll("button")].find((x) => /Generate AI proposal/.test(x.textContent || "")); return b && !b.disabled; }, null, { timeout: 30000 });
      await page.getByRole("button", { name: "Generate AI proposal" }).click();
      await page.getByRole("button", { name: "Cancel", exact: true }).waitFor({ timeout: 4000 });
      const cancel = page.getByRole("button", { name: "Cancel", exact: true });
      const cancelWhere = await where(cancel, page);
      await cancel.click(); await page.waitForTimeout(700);
      const s = page.locator('[role="alert"]').filter({ hasText: /AI layout cancelled/ });
      look("ai-layout-cancel", { sentence: (await s.count()) >= 1, text: squash(await s.first().innerText().catch(() => "")).slice(0, 200), cancelButtonWhereBeforeClick: cancelWhere, sentenceWhere: await where(s, page), sidewaysPx: await sideways(page), browserErrors: errors.length });
      await shot(page, vp.name, "15-ai-layout-cancelled.png", "AI layout cancelled at " + vp.name, ".arch-ai");
      await context.close();
    });
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
console.log("Q-12 phone look " + evidence.result + (evidence.failure ? " " + evidence.failure.slice(0, 300) : ""));
