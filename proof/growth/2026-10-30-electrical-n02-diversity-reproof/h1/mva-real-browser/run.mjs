import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const output = resolve(root, "proof/growth/2026-10-30-electrical-n02-diversity-reproof/h1/mva-real-browser");
mkdirSync(output, { recursive: true });
const base = "http://127.0.0.1:8130/";
const profile = join(process.env.TEMP ?? process.env.TMP ?? root, `codex-b-n02-mva-chrome-profile-${process.pid}-${Date.now()}`);
const injector = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const boardCsv = "board,total ways\nDB-1,6";
const loadCsv = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,1,9,,L1,L1,,,,",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,L3,L3,,,,",
].join("\n");
const errors = [];
let browser;
const report = {
  schemaVersion: 1,
  host: process.env.COMPUTERNAME ?? "unknown",
  preview: base,
  viewport: { width: 1280, height: 800 },
  profile,
  mvaSkill: injector,
  states: [],
  browserErrors: errors,
  lookOnlyAfterMvaInjection: true,
  syntheticInputsOnly: true,
};

try {
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: false,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    args: ["--no-first-run", "--no-default-browser-check"],
  });
  browser = context;
  const page = context.pages()[0] ?? await context.newPage();
  page.on("console", message => { if (message.type() === "error") errors.push({ type: "console", text: message.text() }); });
  page.on("pageerror", error => errors.push({ type: "pageerror", text: String(error) }));
  page.on("requestfailed", request => {
    if (!request.url().startsWith(base) || !/ERR_ABORTED/.test(request.failure()?.errorText ?? "")) {
      errors.push({ type: "requestfailed", url: request.url(), text: request.failure()?.errorText ?? "unknown" });
    }
  });

  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!document.querySelector('[data-hydration-status="ready"]'), null, { timeout: 60000 });
  await page.locator("nav.workflow-nav .workflow-main-tabs button").nth(4).click();
  await page.locator("details.industry-workbench").waitFor({ state: "attached" });
  await page.evaluate(() => {
    const details = document.querySelector("details.industry-workbench");
    if (details && !details.open) details.querySelector(":scope > summary")?.click();
  });
  await page.locator('select[aria-label="Industry worksheet"]').selectOption("electrical");
  await page.locator("form[data-electrical-worksheet='true']").waitFor({ state: "visible" });
  await page.locator("[data-board-import] textarea").fill(boardCsv);
  await page.getByRole("button", { name: "Import boards", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("[data-board-import-status]")?.getAttribute("data-board-import-status") === "imported");
  await page.locator("[data-load-schedule-import] textarea").fill(loadCsv);
  await page.getByRole("button", { name: "Import circuit loads", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("[data-load-import-status]")?.getAttribute("data-load-import-status") === "imported");
  await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
  await page.locator('[data-electrical-section="load-schedule"]').waitFor({ state: "attached" });
  await page.locator('form[data-electrical-worksheet="true"] input[id$="board-0-phase-balance-value"]').fill("20");
  await page.locator('form[data-electrical-worksheet="true"] input[id$="board-0-phase-balance-ref"]').fill("SYNTHETIC DESIGN NOTE N-02");
  await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
  await page.waitForFunction(() => !!document.querySelector('[data-electrical-phase-load] article'));
  const facts = await page.evaluate(() => {
    const card = [...document.querySelectorAll('[data-electrical-phase-load] article')].find(el => el.querySelector("h4")?.innerText.trim() === "Board DB-1");
    const pairs = Object.fromEntries([...card.querySelectorAll("dl > div")].map(el => [el.querySelector("dt")?.innerText.trim(), el.querySelector("dd")?.innerText.trim()]));
    return { pairs, finding: document.querySelector('[data-electrical-section="load-schedule"]')?.innerText ?? "" };
  });
  assert.equal(facts.pairs["Direct connected load"], "18 kW");
  assert.equal(facts.pairs.Demand, "Unknown");
  assert.equal(facts.pairs["Largest imbalance"], "66.7% (L1 to L2)");
  assert.equal(facts.pairs["Threshold source"], "SYNTHETIC DESIGN NOTE N-02");
  assert.match(facts.finding, /check DB-1 way 1 \(circuit C1\)/);
  await page.locator('[data-electrical-section="load-schedule"]').evaluate(el => el.scrollIntoView({ block: "start", inline: "nearest" }));

  await page.addScriptTag({ path: injector });
  report.mvaInjected = await page.evaluate(() => window.__mva?.state?.() ?? null);
  assert.ok(report.mvaInjected, "MVA skill did not expose its API");

  async function capture(device, filename) {
    await page.evaluate(device === "phone" ? () => window.__mva.phone() : () => window.__mva.tablet());
    const state = await page.evaluate(() => window.__mva.state());
    const child = page.frames().find(frame => frame !== page.mainFrame() && frame.url().startsWith(base));
    let embedded = { url: child?.url() ?? null, status: "frame unavailable", text: "" };
    if (child) {
      try {
        await child.waitForFunction(() => !!document.querySelector('[data-hydration-status="ready"]') || /Read-Only Mode|currently open in another window/.test(document.body?.innerText ?? ""), null, { timeout: 30000 });
        embedded = await child.evaluate(() => ({
          url: location.href,
          status: document.querySelector('[data-hydration-status]')?.getAttribute("data-hydration-status") ?? "no hydration attribute",
          text: (document.body?.innerText ?? "").slice(0, 1400),
        }));
      } catch (error) {
        embedded = { url: child.url(), status: "wait timeout", text: String(error) };
      }
    }
    const path = join(output, filename);
    await page.screenshot({ path });
    report.states.push({ device, viewport: state.device === "phone" ? "390x844" : "820x1180", desktopViewport: "1280x800", frame: state, embedded, screenshot: filename, featureStateInFrame: /\b18 kW\b|66\.7%|Board DB-1/.test(embedded.text) });
  }

  await capture("phone", "desktop-plus-phone.png");
  await capture("tablet", "desktop-plus-tablet.png");
  report.browserErrors = errors;
  report.greenMainViewVerified = true;
  report.mainViewFacts = facts;
  report.verdict = "CAPTURED";
  writeFileSync(join(output, "audit.json"), `${JSON.stringify(report, null, 2)}\n`, "ascii");
  console.log(JSON.stringify({ verdict: report.verdict, states: report.states.map(({ device, embedded, featureStateInFrame, screenshot }) => ({ device, status: embedded.status, featureStateInFrame, screenshot })), browserErrors: errors }, null, 2));
} catch (error) {
  report.verdict = "FAILED";
  report.error = String(error?.stack ?? error);
  writeFileSync(join(output, "audit.json"), `${JSON.stringify(report, null, 2)}\n`, "ascii");
  console.error(report.error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
