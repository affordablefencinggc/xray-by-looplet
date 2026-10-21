import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const outDir = "proof/growth/2026-10-19-project-register-yikes";
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.platform === "win32" ? "msedge" : undefined });
try {
  const context = await browser.newContext({ viewport: { width: 1450, height: 1100 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const response = await page.goto("http://127.0.0.1:8080/", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector(".workbench")?.dataset.hydrationStatus === "ready");
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.locator('dialog[aria-label="Project"] .source-drawing-register').waitFor();
  const metrics = await page.evaluate(() => {
    const workbench = document.querySelector(".workbench");
    const dialog = document.querySelector('dialog[aria-label="Project"]');
    const register = dialog?.querySelector(".source-drawing-register");
    if (!workbench || !dialog || !register) throw new Error("Project dialog did not render");
    const style = (element) => {
      const computed = getComputedStyle(element);
      return { background: computed.backgroundColor, color: computed.color, colorScheme: computed.colorScheme };
    };
    return {
      skin: workbench.dataset.skin ?? null,
      workbench: style(workbench),
      dialog: style(dialog),
      register: style(register),
      addSourceCard: style(register.querySelector(".sdr-add-source")),
      emptyState: style(register.querySelector(".sdr-empty")),
      sourceNames: [...register.querySelectorAll(".sdr-unassigned-file strong")].map(node => node.textContent?.trim() ?? ""),
    };
  });
  await page.screenshot({ path: `${outDir}/project-dialog-live-synthetic.png`, fullPage: false });
  const report = { result: errors.length === 0 ? "PASS" : "FAIL", routeStatus: response?.status() ?? null, errors, metrics };
  writeFileSync(`${outDir}/report.json`, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  await context.close();
} finally {
  await browser.close();
}
