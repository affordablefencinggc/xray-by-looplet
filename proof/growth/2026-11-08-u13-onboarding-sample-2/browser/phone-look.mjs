// U-13 look-only pass at 390x844 and 820x1180 (headless Chromium, fresh context per size, synthetic data, nothing asserted).
// What is looked at: the Getting started card and its Hide choice, and the labelled sample network in Estimate > Industry worksheets > HVAC. For each: is the label inside the window, does the page scroll sideways.
// These two sizes are LOOK-ONLY (the project's browser evidence is 1280x800 and 834x1112); the multi-view-audit device frame cannot host this app headless ($_TSR error), so these are plain viewports and
// not the frame.
//   node phone-look.mjs <base url>
import { join } from "node:path";
import { chromium } from "playwright";
import { bootPage, clean, finish, makeEvidence, shotWriter } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8128/";
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const resultPath = join(import.meta.dirname, "phone-look.json");
const SIZES = [{ name: "phone-390x844", width: 390, height: 844 }, { name: "tablet-820x1180", width: 820, height: 1180 }];
const evidence = makeEvidence({ schema: "xray.u13.phone-look/v1", baseUrl, mode: "look-only", repoRoot, sourcePaths: ["src/studio/GettingStarted.tsx", "src/studio/industries/hvac/HvacCoordinationPanel.tsx"] });
const shot = shotWriter({ packageDir, evidence, red: false });
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const sideways = (page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
const where = async (loc, page) => { const b = await loc.first().boundingBox().catch(() => null); const vh = page.viewportSize().height; return b ? { top: Math.round(b.y), bottom: Math.round(b.y + b.height), inWindow: b.y >= 0 && b.y + b.height <= vh } : null; };

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.looks = [];
  for (const vp of SIZES) {
    const errors = [];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors); page.setDefaultTimeout(20000);
    const look = (id, value) => { evidence.looks.push({ size: vp.name, id, value }); console.log(`[${vp.name}] ${id} = ${JSON.stringify(value).slice(0, 300)}`); };
    const attempt = async (id, fn) => { try { await fn(); } catch (e) { look(id + "-could-not-be-reached", squash(String(e.message ?? e)).slice(0, 240)); } };
    await attempt("getting-started-card", async () => {
      const card = page.locator('section[aria-label="Getting started"]'); await card.waitFor();
      const hide = card.getByRole("button", { name: "Hide this card", exact: true });
      look("getting-started-card", { statement: /Nothing you see is an example/.test(squash(await card.innerText())), hideButtonWhere: await where(hide, page), cardWhere: await where(card, page), sidewaysPx: await sideways(page) });
      await shot(page, vp.name, "06-card-first-visit.png", "the Getting started card on a first visit at " + vp.name);
      await hide.scrollIntoViewIfNeeded(); await hide.click(); await page.waitForTimeout(700);
      const note = page.locator('section[aria-label="Getting started (hidden)"]');
      look("hidden-note", { text: squash(await note.innerText().catch(() => "")).slice(0, 160), where: await where(note, page), sidewaysPx: await sideways(page) });
    });
    await attempt("hvac-sample-network", async () => {
      await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1000);
      const sum = page.locator('summary[aria-label="Industry worksheets"]').first(); await sum.scrollIntoViewIfNeeded(); await sum.click(); await page.waitForTimeout(500);
      await page.locator('select[aria-label="Industry worksheet"]').selectOption("hvac"); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Start with labelled sample network" }).click(); await page.waitForTimeout(1200);
      const reference = page.getByLabel("Network source reference"), evidenceSel = page.getByLabel("Network evidence");
      await reference.scrollIntoViewIfNeeded();
      look("hvac-sample-network", { reference: await reference.inputValue(), evidence: squash(await evidenceSel.locator("option:checked").innerText()), referenceWhere: await where(reference, page), evidenceWhere: await where(evidenceSel, page), sidewaysPx: await sideways(page) });
      await shot(page, vp.name, "07-hvac-sample-network.png", "the labelled sample network at " + vp.name);
    });
    look("browser-errors", errors.map(clean).slice(0, 4));
    await context.close();
  }
  finish(evidence, resultPath, null);
} catch (error) { finish(evidence, resultPath, error); }
finally { await browser?.close(); }
console.log("U-13 phone look " + evidence.result + (evidence.failure ? " " + evidence.failure.slice(0, 300) : ""));
