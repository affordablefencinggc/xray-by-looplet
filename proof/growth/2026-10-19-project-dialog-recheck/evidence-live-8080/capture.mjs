import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";

const root = resolve("proof/growth/2026-10-19-project-dialog-recheck/evidence-live-8080");
mkdirSync(root, { recursive: true });
const startedAt = new Date().toISOString();
const checkoutRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const checkoutBranch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();
const checkoutHead = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const sourcePaths = [
  "src/studio/SourceDrawingRegister.tsx",
  "src/studio/sourceDrawingRegister.css",
  "src/studio/workspacePanels.css",
  "src/studio/surfaceContrast.css",
];
const sourceFiles = sourcePaths.map(path => {
  const workingTreeSha256 = createHash("sha256").update(readFileSync(resolve(checkoutRoot, path))).digest("hex");
  const headSha256 = createHash("sha256").update(execFileSync("git", ["show", `HEAD:${path}`])).digest("hex");
  if (workingTreeSha256 !== headSha256) throw new Error(`${path} differs from the recorded checkout commit`);
  return { path, sha256: workingTreeSha256, matchesHead: true };
});
const listener = process.platform === "win32"
  ? JSON.parse(execFileSync("powershell.exe", ["-NoProfile", "-Command", "$listener = Get-NetTCPConnection -LocalPort 8080 -State Listen | Select-Object -First 1; if (!$listener) { throw 'No listener on 8080' }; $ownerId = $listener.OwningProcess; $process = Get-CimInstance Win32_Process -Filter \"ProcessId=$ownerId\"; [pscustomobject]@{ processId = $process.ProcessId; commandLine = $process.CommandLine } | ConvertTo-Json -Compress"], { encoding: "utf8" }))
  : null;
if (listener && !listener.commandLine.replaceAll("\\", "/").toLowerCase().includes(checkoutRoot.replaceAll("\\", "/").toLowerCase())) {
  throw new Error("The live 8080 listener does not belong to the recorded checkout");
}

const browser = await chromium.launch({ headless: true, ...(process.platform === "win32" ? { channel: "msedge" } : {}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const browserErrors = [];
page.on("pageerror", error => browserErrors.push(error.message));
page.on("console", message => { if (message.type() === "error") browserErrors.push(message.text()); });

try {
  const response = await page.goto("http://127.0.0.1:8080/", { waitUntil: "domcontentloaded" });
  if (response?.status() !== 200) throw new Error(`App returned HTTP ${response?.status() ?? "no response"}`);
  await page.waitForFunction(() => document.querySelector(".workbench")?.dataset.hydrationStatus === "ready");
  const importedNames = await page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { inspectPlanBytes } = await import("/src/studio/documents.ts");
    await useStudio.getState().hydratePersistence();
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M10 10L90 10L90 90L10 90Z"/></svg>');
    const first = await inspectPlanBytes({ name: "Synthetic-A101-P1.svg", bytes: svg, source: "web" }, "2026-10-18T00:00:00.000Z");
    await useStudio.getState().importPlan(first);
    return useStudio.getState().job.documents.filter(document => document.source === "web").map(document => document.name);
  });
  if (importedNames.length !== 1 || importedNames[0] !== "Synthetic-A101-P1.svg") {
    throw new Error("Isolated browser did not contain only the synthetic drawing fixture");
  }

  await page.getByRole("button", { name: "Project", exact: true }).click();
  const dialog = page.locator('dialog[aria-label="Project"]');
  await dialog.locator(".source-drawing-register").waitFor();

  async function positionRegister() {
    await page.evaluate(() => {
      const container = document.querySelector('dialog[aria-label="Project"]');
      const panel = container?.querySelector(".source-drawing-register");
      const sticky = container?.querySelector(".workspace-dialog-heading");
      if (!container || !panel || !sticky) throw new Error("Project drawing register is missing");
      const top = panel.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      container.scrollTo({ top: Math.max(0, top - sticky.getBoundingClientRect().height - 8), behavior: "instant" });
    });
  }

  async function inspectViewport(label, screenshot) {
    await positionRegister();
    const metrics = await page.evaluate(() => {
      const dialog = document.querySelector('dialog[aria-label="Project"]');
      const panel = dialog?.querySelector(".source-drawing-register");
      const optionLabel = panel?.querySelector(".sdr-mode label");
      const radio = panel?.querySelector('.sdr-mode input[type="radio"]');
      const optionText = optionLabel?.querySelector("span");
      if (!dialog || !panel || !optionLabel || !radio || !optionText) throw new Error("Register mode choices did not render");
      const rootStyle = getComputedStyle(panel);
      const radioStyle = getComputedStyle(radio);
      const labelStyle = getComputedStyle(optionLabel);
      const radioRect = radio.getBoundingClientRect();
      const textRect = optionText.getBoundingClientRect();
      const labelRect = optionLabel.getBoundingClientRect();
      const names = [...panel.querySelectorAll(".sdr-unassigned-file strong")].map(node => node.textContent?.trim() ?? "");
      return {
        panelBackground: rootStyle.backgroundColor,
        panelText: rootStyle.color,
        panelWidth: panel.clientWidth,
        panelScrollWidth: panel.scrollWidth,
        dialogWidth: dialog.clientWidth,
        dialogScrollWidth: dialog.scrollWidth,
        labelDisplay: labelStyle.display,
        labelJustify: labelStyle.justifyContent,
        labelHeight: labelRect.height,
        radioToTextGap: textRect.left - radioRect.right,
        radio: { width: radioStyle.width, height: radioStyle.height, minHeight: radioStyle.minHeight, padding: radioStyle.padding },
        sourceNames: names,
      };
    });
    if (metrics.panelScrollWidth > metrics.panelWidth + 2) throw new Error(`${label}: register overflows horizontally`);
    if (metrics.dialogScrollWidth > metrics.dialogWidth + 2) throw new Error(`${label}: project dialog overflows horizontally`);
    if (metrics.panelBackground === "rgb(30, 41, 59)") throw new Error(`${label}: obsolete navy register surface returned`);
    if (metrics.labelDisplay !== "flex") throw new Error(`${label}: radio option label is not a row`);
    if (metrics.labelJustify !== "flex-start" || metrics.radioToTextGap < 0 || metrics.radioToTextGap > 14 || metrics.labelHeight > 54) {
      throw new Error(`${label}: radio and option text are not compactly aligned`);
    }
    if (metrics.radio.width !== "18px" || metrics.radio.height !== "18px" || metrics.radio.minHeight !== "18px" || metrics.radio.padding !== "0px") {
      throw new Error(`${label}: radio control did not retain its 18px native size`);
    }
    if (!metrics.sourceNames.length || metrics.sourceNames.some(name => !name.startsWith("Synthetic-"))) {
      throw new Error(`${label}: register proof contains a non-synthetic source name`);
    }
    await page.screenshot({ path: resolve(root, screenshot), fullPage: false });
    return metrics;
  }

  const desktop = await inspectViewport("desktop", "register-light-desktop.png");
  const originalSkin = await page.evaluate(() => {
    const workbench = document.querySelector(".workbench");
    if (!workbench) throw new Error("Cannot inspect the alternate workbench skin");
    return workbench.getAttribute("data-skin");
  });
  await page.evaluate(() => {
    const workbench = document.querySelector(".workbench");
    if (!workbench) throw new Error("Cannot inspect the alternate workbench skin");
    workbench.setAttribute("data-skin", "navy");
  });
  const darkSkin = await page.evaluate(() => {
    const panel = document.querySelector('dialog[aria-label="Project"] .source-drawing-register');
    const radio = panel?.querySelector('.sdr-mode input[type="radio"]');
    const label = panel?.querySelector(".sdr-mode label");
    if (!panel || !radio || !label) throw new Error("Cannot inspect the alternate workbench skin");
    const radioStyle = getComputedStyle(radio);
    return {
      background: getComputedStyle(panel).backgroundColor,
      text: getComputedStyle(panel).color,
      radioWidth: radioStyle.width,
      radioHeight: radioStyle.height,
      labelDisplay: getComputedStyle(label).display,
      labelJustify: getComputedStyle(label).justifyContent,
    };
  });
  await page.screenshot({ path: resolve(root, "register-dark-desktop.png"), fullPage: false });
  await page.evaluate((skin) => {
    const workbench = document.querySelector(".workbench");
    if (!workbench) return;
    if (skin === null) workbench.removeAttribute("data-skin");
    else workbench.setAttribute("data-skin", skin);
  }, originalSkin);
  if (darkSkin.background !== "rgb(38, 38, 38)" || darkSkin.text !== "rgb(242, 242, 242)" || darkSkin.radioWidth !== "18px" || darkSkin.radioHeight !== "18px" || darkSkin.labelDisplay !== "flex" || darkSkin.labelJustify !== "flex-start") {
    throw new Error(`Alternate workbench skin mismatch: ${JSON.stringify(darkSkin)}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await inspectViewport("mobile", "register-light-mobile.png");
  if (browserErrors.length) throw new Error(`Browser errors: ${browserErrors.join(" | ")}`);

  const report = {
    result: "PASS",
    startedAt,
    completedAt: new Date().toISOString(),
    routeStatus: 200,
    origin: "http://127.0.0.1:8080/",
    checkout: { root: checkoutRoot, branch: checkoutBranch, head: checkoutHead, sourceFiles },
    listener,
    fixtures: importedNames,
    browserErrors,
    darkSkin,
    viewports: { desktop: { width: 1280, height: 800, ...desktop }, mobile: { width: 390, height: 844, ...mobile } },
  };
  writeFileSync(resolve(root, "browser-results.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  await browser.close();
}
