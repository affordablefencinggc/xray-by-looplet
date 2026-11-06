// Self-walk probe for R-11 and R-12 (wk-r11, 2026-11-06): what the two panels do with an empty, a duplicate and a huge entry. It records what it READS;
// it has no pass or fail beyond finishing, and it is not part of the acceptance checks. Headless Chromium, desktop 1280x800 and tablet 834x1112, real typing.
//   node selfwalk.mjs <base url>
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { boot, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton } from "./button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8124/";
const MID = String.fromCharCode(0xb7), EM = String.fromCharCode(0x2014), DEG = String.fromCharCode(0xb0);
const ascii = (s) => String(s ?? "").replace(/[^\x09\x0a\x0d\x20-\x7e]/g, (c) => (c === EM ? "-" : c === MID ? "|" : c === DEG ? "deg" : "?"));
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r11-r12.selfwalk/v1", baseUrl, startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) }, runs: [], screenshots: [], browserErrors: [] };

async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A");
  if (text === "") await page.keyboard.press("Backspace"); else await page.keyboard.insertText(String(text));
}
const storedLabels = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-revisions:v1:")).flatMap((k) => JSON.parse(localStorage.getItem(k)).revisions.map((r) => r.label)));

async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, r11: {}, r12: {} };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, "runs-selfwalk", vp.name), { recursive: true });
    const relative = `runs-selfwalk/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  try {
    await openDesignWithButton(page);
    // ---------------- R-11
    const panel = page.getByTestId("model-revision-comparison");
    await panel.scrollIntoViewIfNeeded();
    if (!(await panel.evaluate((el) => el.open))) await panel.locator("summary").click();
    run.r11.compareRowBeforeAnySave = await page.getByTestId("model-revision-compare").count();
    const label = page.getByTestId("model-revision-label"), save = page.getByTestId("model-revision-save");
    const saveWith = async (text) => { await typeInto(page, label, text); await save.click(); await page.waitForTimeout(400); };
    await saveWith("");
    await saveWith("   ");
    await saveWith("Option A");
    await saveWith("Option A");
    const huge = "H".repeat(200);
    await typeInto(page, label, huge);
    run.r11.hugeFieldLengthAfterTyping200 = (await label.inputValue()).length;
    await save.click(); await page.waitForTimeout(400);
    run.r11.storedLabelsNewestFirst = (await storedLabels(page)).map((l) => (l.length > 20 ? `${l.slice(0, 6)}...(${l.length} chars)` : l));
    run.r11.panelSummary = ascii((await panel.locator("summary").innerText()).replace(/\s+/g, " "));
    const options = (await page.getByTestId("model-revision-baseline").locator("option").allInnerTexts()).map((t) => ascii(t.split(` ${MID} `)[0]).slice(0, 24));
    run.r11.baselineListLabels = options;
    await page.getByTestId("model-revision-compare").click();
    await page.getByTestId("model-revision-diff").waitFor({ state: "visible" });
    run.r11.identicalCompareText = ascii((await page.getByTestId("model-revision-diff").innerText()).replace(/\s+/g, " ")).slice(0, 160);
    await page.getByTestId("model-revision-diff").scrollIntoViewIfNeeded();
    await shot("01-r11-empty-duplicate-huge-labels.png", "Five saves: empty, spaces, Option A twice, a 200-character label; the baseline list and an identical comparison");
    // ---------------- R-12
    const federation = page.getByTestId("model-federation-controls");
    await federation.scrollIntoViewIfNeeded();
    if (!(await federation.locator("details").evaluate((el) => el.open))) await federation.locator("summary").first().click();
    await page.getByTestId("federation-align").waitFor({ state: "visible" });
    await page.getByTestId("federation-model-b").selectOption("caroline");
    await page.waitForFunction(() => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && e.every((v) => /^[a-f0-9]{64}$/.test(v)) && e[0] !== e[1]; }, null, { timeout: 60000 });
    const modelA = page.locator('fieldset[aria-label$="current model federation metadata"]');
    const alertText = async () => ascii((await page.locator('[data-testid="model-federation-controls"] [role="alert"]').allInnerTexts()).join(" / ").replace(/\s+/g, " ")).slice(0, 200);
    const align = page.getByTestId("federation-align");
    await typeInto(page, modelA.getByLabel("Version", { exact: true }), "");
    await align.click(); await page.waitForTimeout(500);
    run.r12.emptyVersion = { alert: await alertText(), summaryShown: await page.getByTestId("federation-summary").count() };
    await typeInto(page, modelA.getByLabel("Version", { exact: true }), "V".repeat(150));
    run.r12.hugeVersionFieldLengthAfterTyping150 = (await modelA.getByLabel("Version", { exact: true }).inputValue()).length;
    await typeInto(page, modelA.getByLabel("Origin X (m)", { exact: true }), "1e999");
    await align.click(); await page.waitForTimeout(500);
    run.r12.originX_1e999 = { alert: await alertText(), summaryShown: await page.getByTestId("federation-summary").count() };
    await typeInto(page, modelA.getByLabel("Origin X (m)", { exact: true }), "");
    await align.click(); await page.waitForTimeout(500);
    run.r12.originXEmpty = { alert: await alertText(), summaryShown: await page.getByTestId("federation-summary").count() };
    await typeInto(page, modelA.getByLabel("Origin X (m)", { exact: true }), "0");
    await align.click(); await page.waitForTimeout(800);
    run.r12.afterFixingOrigin = { alert: await alertText(), summaryShown: await page.getByTestId("federation-summary").count() };
    run.r12.modelBChoices = (await page.getByTestId("federation-model-b").locator("option").allInnerTexts()).map(ascii);
    await shot("02-r12-empty-and-huge-entries.png", "Federation: an empty version, a 150-character version and a non-finite origin; the alert and the summary");
  } catch (error) {
    run.error = ascii(String(error?.message ?? error)).slice(0, 400);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${ascii(e)}`));
    await context.close();
  }
}
const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(import.meta.dirname, "selfwalk.json"), JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log(JSON.stringify(evidence.runs, null, 2));
