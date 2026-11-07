// Journey D: the sheet PNG ("Export sheet PNG", Design > Architectural workspace > Drawing sheets), reached by Tab from the top of the page and pressed by key.
// Legibility of the sheet raster was read by I-08 (Pillow); this adds the keyboard path, the accessibility tree and a second reader.
import { openDesignWorkspace } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { axNodesIn, visible } from "./ax.mjs";
import { activeInfo, pillow, saveDownload, tabUntil, tryReadPng } from "./common.mjs";

export async function sheetJourney({ page, check, observe, group, shot, outDir }) {
  await openDesignWorkspace(page);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
  const paper = page.locator('svg[aria-label="Scaled architectural drawing sheet"]');
  await paper.waitFor({ timeout: 30000 }); await page.waitForTimeout(1200);
  await group("D-sheet", async () => {
    const all = await axNodesIn(page, "body"), btn = visible(all.nodes).find((n) => n.role === "button" && n.name.trim() === "Export sheet PNG");
    check("sheet:ax-export-button-is-a-named-focusable-button", !!btn && btn.focusable && !btn.disabled, btn ? `role ${btn.role}; name "${btn.name}"; description "${btn.description}"` : "no button named Export sheet PNG");
    const svg = visible((await axNodesIn(page, 'svg[aria-label="Scaled architectural drawing sheet"]')).nodes)[0];
    check("sheet:ax-sheet-has-a-name", !!svg && svg.name.length > 5, `${svg?.role} "${svg?.name}"`);
    const tabs = await tabUntil(page, { tag: "BUTTON", label: "Export sheet PNG" });
    check("sheet:export-is-reached-by-tab", tabs > 0, `${tabs} Tab presses from the top of the page`);
    const info = await activeInfo(page);
    check("sheet:export-shows-a-focus-indicator-and-is-on-screen", info.outline && info.onScreen, `outline/shadow ${info.outline}, on screen ${info.onScreen}`);
    await shot(page, "export-focused", "Export sheet PNG has keyboard focus");
    const file = await saveDownload(page, outDir, () => page.keyboard.press("Enter"), { wait: 60000, rename: "sheet.png" });
    check("sheet:file-is-named-for-the-sheet", /^xray-.+\.png$/.test(file.name), `downloaded as ${file.name}`);
    const { png, error } = tryReadPng(file.bytes);
    check("sheet:own-reader-accepts-the-png", !!png, error ?? `every chunk CRC valid, ${png?.width}x${png?.height}, ${png?.chunks.length} chunks`);
    if (!png) return;
    const pil = pillow(file.path, 200);
    check("sheet:sheet-size-is-A3-at-about-144-dpi", png.width === 2381 && png.height === 1684, `${png.width}x${png.height} (A3 landscape 420 x 297 mm at 144 dpi is 2381 x 1684)`);
    check("sheet:pillow-agrees-on-size-and-dpi", pil.format === "PNG" && pil.size[0] === png.width && pil.size[1] === png.height && pil.dpi.length === 2 && Math.abs(pil.dpi[0] - 144) < 0.5, `Pillow ${pil.pillow}: ${pil.format} ${pil.size.join("x")}, dpi ${pil.dpi.join("x")}`);
    let dark = 0, opaque = 0, minX = png.width, maxX = -1, minY = png.height, maxY = -1;
    for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
      const k = (y * png.width + x) * 4, a = png.rgba[k + 3];
      if (a > 0) opaque++;
      if (a > 128 && png.rgba[k] + png.rgba[k + 1] + png.rgba[k + 2] < 300) { dark++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    check("sheet:sheet-has-drawn-ink-across-the-paper", dark > png.width * png.height * 0.001 && maxX - minX > png.width * 0.6 && maxY - minY > png.height * 0.6, `${dark} dark pixels (${(dark / (png.width * png.height) * 100).toFixed(2)} percent), ink spans ${maxX - minX + 1}x${maxY - minY + 1}`);
    check("sheet:paper-is-opaque-not-transparent", opaque > png.width * png.height * 0.95, `${(opaque / (png.width * png.height) * 100).toFixed(1)} percent of pixels have alpha above 0`);
  });
}
