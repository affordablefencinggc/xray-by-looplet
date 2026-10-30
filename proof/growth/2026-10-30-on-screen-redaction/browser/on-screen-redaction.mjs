// Z-08 on screen: failure and status text that quotes a file name or a message is cleaned before it is shown. Desktop 1280x800 and tablet
// 834x1112, headless, a fresh profile per size, real pointer clicks and keyboard typing. Per size:
//   1. Open drawing is given a file whose name carries a key-shaped piece and whose bytes are not a whole PDF: the "Plan source needs
//      attention" banner (the one in the support-report capture) shows the refusal with the piece replaced by [redacted] and the rest of
//      the message intact; the key is not in the banner's text or markup, and a name with no key in it (a second file) is shown as it is.
//   2. Project > Backups: a backup named with a key-shaped piece is saved; the notice "saved and verified" shows it redacted.
//   3. A chat message is sent to a stand-in provider (page.route on /api/minimax-ai) that fails with 502 and echoes a bearer token and a
//      key; the assistant's failure line shows neither.
//   Names the app stores for the person are shown as stored (the backup's own row keeps its name); only failure and status text is cleaned.
//   node on-screen-redaction.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8133/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `on-screen-redaction-red${tag ? "-" + tag : ""}.json` : "on-screen-redaction.json");
const evidence = makeEvidence({ schema: "xray.on-screen-redaction-journey/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/Studio.tsx", "src/studio/ProjectBackups.tsx", "src/studio/assistant/ConversationView.tsx", "src/lib/credentialShapes.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

// Every value below is invented for this run.
const FILE_KEY = "PlantedFileKey0123456789abcdef";
const FILE_NAME = `Quokka plans api_key=${FILE_KEY}.pdf`;
const PLAIN_NAME = "Ground floor plan rev B.pdf";
const BACKUP_KEY = "PlantedBackupKey9876543210fedcba";
const BACKUP_NAME = `Before changes token=${BACKUP_KEY}`;
const ECHO_BEARER = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwbGFudGVkLW9uc2NyZWVuIn0.UGxhbnRlZE9uU2NyZWVuU2lnbmF0dXJlMDEyMzQ1Njc4OQ";
const ECHO_KEY = "PlantedEchoKey9876543210fedcba";
const BAD_PDF = Buffer.from("%PDF-1.7\nsynthetic bytes that are not a whole PDF\n");

const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };

async function journey(browser, vp) {
  const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
  const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  await context.route("**/api/minimax-ai", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.fulfill({ json: { provider: "minimax", model: "MiniMax-M2", configured: true, available: true, message: "Deterministic stand-in provider" } });
    return route.fulfill({ status: 502, json: { error: `upstream failure using Authorization: Bearer ${ECHO_BEARER} and api_key=${ECHO_KEY}` } });
  });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await ready(page);

    // 1. The Plan source banner.
    const refuse = async (name) => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name, mimeType: "application/pdf", buffer: BAD_PDF });
      await page.getByText("No plans were imported", { exact: false }).first().waitFor({ timeout: 30000 });
      await page.waitForTimeout(600);
    };
    await refuse(FILE_NAME);
    const banner = page.locator(".integrity-notice", { hasText: "Plan source needs attention" }).first();
    const bannerText = clean(await banner.innerText()).replace(/\s+/g, " "), bannerHtml = await banner.innerHTML();
    note("the-banner-shows-the-refusal-with-the-key-piece-replaced", bannerText.slice(0, 260),
      /No plans were imported\. 1 selected file needs attention:/.test(bannerText) && /Quokka plans api_key=\[redacted\]/.test(bannerText) && /The PDF has no complete end marker and cannot be counted safely\./.test(bannerText));
    note("the-key-is-not-in-the-banner-text-or-markup", `${bannerText.includes(FILE_KEY) ? "TEXT HAS KEY " : ""}${bannerHtml.includes(FILE_KEY) ? "MARKUP HAS KEY" : "no key in text or markup"}`, !bannerText.includes(FILE_KEY) && !bannerHtml.includes(FILE_KEY));
    await shot(page, vp.name, "01-banner-key-redacted.png", "The Plan source banner: the refused file's key-shaped piece is [redacted], the rest of the message is intact");
    await refuse(PLAIN_NAME);
    const plainText = clean(await page.locator(".integrity-notice", { hasText: "Plan source needs attention" }).first().innerText()).replace(/\s+/g, " ");
    note("a-name-with-no-key-is-shown-as-it-is", plainText.slice(0, 220), plainText.includes(PLAIN_NAME));

    // 2. Project > Backups: a backup named with a key-shaped piece.
    await page.getByRole("button", { name: /^Project/ }).first().click(); await page.waitForTimeout(700);
    await page.locator("button.backup-trigger").click(); await page.waitForTimeout(900);
    const nameBox = page.getByLabel("Backup name", { exact: true });
    await nameBox.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(BACKUP_NAME);
    await page.getByRole("button", { name: "Save project backup" }).click();
    const notice = page.locator(".backup-notice", { hasText: "saved and verified" }).first();
    await notice.waitFor({ timeout: 60000 });
    const noticeText = clean(await notice.innerText()).replace(/\s+/g, " "), noticeHtml = await notice.innerHTML();
    note("the-backup-notice-shows-the-name-with-the-key-piece-replaced", noticeText, /Before changes token=\[redacted\].{1,2} saved and verified on this device\./.test(noticeText) && !noticeText.includes(BACKUP_KEY) && !noticeHtml.includes(BACKUP_KEY));
    await notice.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-backup-notice-key-redacted.png", "Project > Backups: the notice after saving a backup whose name carried a key-shaped piece");
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    if (await page.locator(".backup-notice").count()) await page.getByRole("button", { name: /close|done/i }).first().click().catch(() => {});

    // 3. The assistant's failure line.
    if (!(await page.locator("#live-assistant-prompt").count())) await page.locator(".live-assistant-launcher").click();
    const composer = page.locator("#live-assistant-prompt");
    await composer.waitFor({ timeout: 20000 }); await composer.click(); await page.keyboard.type("Please check the plan.");
    await page.locator('button[aria-label="Send assistant message"]').click();
    const failed = page.locator(".assistant-chat-error").first();
    await failed.waitFor({ timeout: 60000 });
    const failedText = clean(await failed.innerText()).replace(/\s+/g, " "), failedHtml = await failed.innerHTML();
    note("the-assistant-failure-line-shows-neither-planted-token", failedText.slice(0, 200), /upstream failure using Authorization: Bearer \[redacted\] and api_key=\[redacted\]/.test(failedText) && !failedHtml.includes(ECHO_KEY) && !failedHtml.includes(ECHO_BEARER.split(".")[2]));
    await shot(page, vp.name, "03-assistant-failure-redacted.png", "The assistant's failure line with the bearer token and key redacted");
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
  } finally { await context.close(); }
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    try { await journey(browser, vp); }
    catch (error) { if (!red) throw error; failures.push(clean(error instanceof Error ? error.message : error)); }
  }
  if (red) failure = Error(failures.length === viewports.length ? failures.join(" || ") : `RED RUN INVALID: only ${failures.length} of ${viewports.length} viewports failed: ${failures.join(" || ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { const valid = failure && !String(evidence.failure).startsWith("RED RUN INVALID"); console.log(valid ? `On-screen-redaction red run failed as expected: ${evidence.failure}` : `On-screen-redaction red run is NOT a valid red: ${evidence.failure}`); process.exitCode = valid ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`On-screen-redaction PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
