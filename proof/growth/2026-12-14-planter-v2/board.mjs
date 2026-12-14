import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const folder = process.env.BOARD_OUT || import.meta.dirname;
const exportDir = process.env.EXPORT_DIR || "test-results/Hillside-Planter-v2";
mkdirSync(folder, { recursive: true });
mkdirSync(exportDir, { recursive: true });
const html = readFileSync(join(import.meta.dirname, "planter.html"), "utf8").replace(
  /"([.a-z0-9/-]+\.png)"/g,
  (_, path) => {
    const f = join(import.meta.dirname, path);
    return '"data:image/png;base64,' + readFileSync(f).toString("base64") + '"';
  },
);
assert.equal(html.match(/data:image\/png/g)?.length, 2);
writeFileSync(join(exportDir, "Hillside-Planter-v2.html"), html);
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", (r) =>
    r.request().isNavigationRequest()
      ? r.fulfill({ contentType: "text/html", body: html })
      : r.fulfill({ status: 204 }),
  );
  await page.goto("https://planter.invalid/");
  const cdp = await page.context().newCDPSession(page);
  const inject = readFileSync(process.env.USERPROFILE + "/.agents/skills/multi-view-audit/inject.js", "utf8");
  const r = await cdp.send("Runtime.evaluate", { expression: inject + "\n;window.__mva.topLevel(false);" });
  assert.ok(!r.exceptionDetails);
  await page.waitForSelector('iframe[title="Multi-view audit device frame"]');
  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame());
  async function proof(name, f, width, fullPage = false) {
    await f.waitForFunction((w) => innerWidth === w, width);
    const bounds = await f.evaluate(async () => {
      await Promise.all([...document.images].map((i) => i.decode()));
      return [innerWidth, innerHeight, document.documentElement.scrollWidth - innerWidth, document.images.length];
    });
    console.log(name, bounds);
    assert.equal(bounds[2], 0);
    assert.equal(bounds[3], 2);
    await page.screenshot({ path: join(folder, "board-" + name + ".png"), fullPage });
  }
  await proof("phone", frame, 390);
  await frame.getByRole("button", { name: "Hide highlights" }).click();
  assert.equal(await frame.locator(".mark").first().isVisible(), false);
  await frame.getByRole("button", { name: "Show highlights" }).click();
  await page.evaluate(() => window.__mva.tablet());
  await proof("tablet", frame, 820);
  await page.evaluate(() => window.__mva.close());
  await proof("desktop", page, 1440, true);
  await page.setViewportSize({ width: 1920, height: 1010 });
  await proof("comparison", page, 1920, true);
  assert.deepEqual(errors, []);
  console.log("No console or page errors");
} finally {
  await browser.close();
}
