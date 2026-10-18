import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const output = resolve("proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080/route-isolation-results.json");
const checkoutRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const checkoutBranch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const checkoutHead = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const sourcePath = "public/industry-coverage/index.html";
const workingTreeHash = createHash("sha256").update(readFileSync(resolve(checkoutRoot, sourcePath))).digest("hex");
const headHash = createHash("sha256").update(execFileSync("git", ["show", `HEAD:${sourcePath}`])).digest("hex");
if (workingTreeHash !== headHash) throw new Error("The Industry Coverage page differs from the recorded checkout commit");
const browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message));
page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });

try {
  const response = await page.goto("http://127.0.0.1:8080/industry-coverage/index.html", { waitUntil: "domcontentloaded" });
  const pageInfo = await page.evaluate(() => ({
    title: document.title,
    heading: document.querySelector("h1")?.textContent?.trim() ?? null,
    dialogs: document.querySelectorAll('dialog, [role="dialog"]').length,
    projectRegister: Boolean(document.querySelector(".source-drawing-register")),
    matchingProjectButtons: [...document.querySelectorAll("button")]
      .map(button => button.textContent?.trim() ?? "")
      .filter(text => /project|source drawing register/i.test(text)),
    iframeCount: document.querySelectorAll("iframe").length,
  }));
  const report = {
    result: response?.status() === 200 && pageInfo.dialogs === 0 && !pageInfo.projectRegister && browserErrors.length === 0 ? "PASS" : "FAIL",
    checkedAt: new Date().toISOString(),
    status: response?.status() ?? null,
    url: page.url(),
    checkout: { root: checkoutRoot, branch: checkoutBranch, head: checkoutHead, sourcePath, sourceSha256: workingTreeHash, matchesHead: true },
    ...pageInfo,
    browserErrors,
    limits: [
      "This confirms the standalone report route does not itself render a Project dialog.",
      "It does not identify the origin of a dialog visible in a screenshot of that route.",
    ],
  };
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (report.result !== "PASS") process.exitCode = 1;
} finally {
  await browser.close();
}
