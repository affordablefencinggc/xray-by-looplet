import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { chromium } from "playwright";

const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const themeTokens = styles.match(/@theme\s*\{([\s\S]*?)\}/)?.[1];
const darkThemeTokens = styles.match(/\.workbench\[data-skin="navy"\]\s*\{([\s\S]*?)\n\}/)?.[1];
assert.ok(themeTokens, "app theme tokens are available for the synthetic layout fixture");
assert.ok(darkThemeTokens, "app dark theme tokens are available for the synthetic layout fixture");

const workspacePanels = readFileSync(new URL("./workspacePanels.css", import.meta.url), "utf8");
const surfaceContrast = readFileSync(new URL("./surfaceContrast.css", import.meta.url), "utf8");
const workflowNavigation = readFileSync(new URL("./workflowNavigation.css", import.meta.url), "utf8");
const registerStyles = readFileSync(new URL("./sourceDrawingRegister.css", import.meta.url), "utf8");

function fixture(skin: "light" | "navy") {
  return `<!doctype html>
    <html><head><style>:root { ${themeTokens} }</style>
    <style>${workspacePanels}</style>
    <style>${surfaceContrast}</style>
    <style>${workflowNavigation}</style>
    <style>${registerStyles}</style>
    <style>${skin === "navy" ? `.workbench[data-skin="navy"] { ${darkThemeTokens} }` : ""}</style>
    <style>body { margin: 0; font-family: var(--font-sans); font-size: 12px; line-height: 1.45; color: var(--color-ink); background: var(--color-bg); }</style></head>
    <body><div class="workbench" data-skin="${skin}">
      <dialog class="workspace-dialog" open aria-label="Synthetic project">
        <div class="project-menu-content">
          <section class="source-drawing-register" aria-label="Synthetic source drawing register">
            <header class="sdr-heading"><div><span class="sdr-kicker">Synthetic project records</span><h2>Source drawing register</h2><p>Fixture content only.</p></div></header>
            <div class="sdr-columns" data-has-drawings="false">
              <section class="sdr-add-source">
                <div class="sdr-section-heading"><div><h3>Unassigned imported sources</h3><p>Synthetic source fixture.</p></div></div>
                <fieldset class="sdr-mode">
                  <legend>How should this source be recorded?</legend>
                  <label><input type="radio" name="synthetic-source-mode" checked><span>Register as a new drawing</span></label>
                  <label><input type="radio" name="synthetic-source-mode" disabled><span>Add as a revision to an existing drawing</span></label>
                </fieldset>
              </section>
            </div>
          </section>
        </div>
      </dialog>
    </div></body></html>`;
}

test("source drawing register stays in the app palette and keeps its mode radios compact and aligned", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const inspect = async (skin: "light" | "navy") => {
      await page.setContent(fixture(skin), { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        const dialog = document.querySelector("dialog");
        if (dialog && !dialog.open) dialog.showModal();
      });
      return page.locator(".source-drawing-register").evaluate((register) => {
        const styles = getComputedStyle(register);
        const card = register.querySelector(".sdr-add-source")!;
        const fieldset = register.querySelector(".sdr-mode")!;
        const labels = [...fieldset.querySelectorAll("label")];
        return {
          registerBackground: styles.backgroundColor,
          registerText: styles.color,
          colorScheme: styles.colorScheme,
          cardBackground: getComputedStyle(card).backgroundColor,
          labels: labels.map((label) => {
            const labelStyle = getComputedStyle(label);
            const input = label.querySelector("input")!;
            const text = label.querySelector("span")!;
            const inputRect = input.getBoundingClientRect();
            const textRect = text.getBoundingClientRect();
            const labelRect = label.getBoundingClientRect();
            return {
              display: labelStyle.display,
              height: labelRect.height,
              inputWidth: inputRect.width,
              inputHeight: inputRect.height,
              inputTextCenterDelta: Math.abs(
                inputRect.y + inputRect.height / 2 - (textRect.y + textRect.height / 2),
              ),
              radioPrecedesText: inputRect.right <= textRect.left,
            };
          }),
        };
      });
    };

    const light = await inspect("light");
    const screenshotPath = process.env.XRAY_SOURCE_DRAWING_REGISTER_LAYOUT_SCREENSHOT;
    if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true });
    assert.equal(light.registerBackground, "rgb(242, 237, 227)");
    assert.equal(light.registerText, "rgb(28, 24, 18)");
    assert.equal(light.cardBackground, "rgb(255, 255, 255)");
    assert.equal(light.colorScheme, "light");
    for (const option of light.labels) {
      assert.equal(option.display, "grid");
      assert.equal(option.inputWidth, 18);
      assert.equal(option.inputHeight, 18);
      assert.ok(option.height <= 60, `radio option should stay compact: ${option.height}px`);
      assert.ok(option.inputTextCenterDelta <= 2, `radio and text should align: ${option.inputTextCenterDelta}px`);
      assert.equal(option.radioPrecedesText, true);
    }

    const dark = await inspect("navy");
    assert.equal(dark.registerBackground, "rgb(37, 39, 37)");
    assert.equal(dark.registerText, "rgb(242, 240, 232)");
    assert.equal(dark.cardBackground, "rgb(44, 46, 42)");
    assert.equal(dark.colorScheme, "dark");
  } finally {
    await browser.close();
  }
});
