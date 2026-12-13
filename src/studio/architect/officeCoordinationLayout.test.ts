import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

test("office coordination stacks the 3D split view at full width above the Revision A/B comparison", () => {
  const coordCss = read("./officeCoordination.css");
  const viewportCss = read("./officeViewport.css");
  const coordTsx = read("./OfficeCoordination.tsx");
  const viewportTsx = read("./OfficeViewport.tsx");

  // Full-width column stack so desktop (1440px, 3343px) and tablet (820px) open in Split view instead of a 29% sidebar.
  assert.match(coordCss, /\.of-main\s*\{[^}]*display:\s*flex;\s*flex-direction:\s*column;/);
  assert.doesNotMatch(coordCss, /grid-template-columns:\s*minmax\(215px,\s*29%\)/);
  assert.doesNotMatch(coordCss, /grid-template-columns:\s*minmax\(172px,\s*26%\)/);

  // Explicit responsive stage height for the inline 3D panel; never reordered below the table on narrow screens.
  assert.match(viewportCss, /\.ov-panel\s*\{[^}]*height:\s*clamp\(500px,\s*66dvh,\s*720px\);/);
  assert.doesNotMatch(viewportCss, /\.ov-panel\s*\{[^}]*order:\s*2;/);

  // Inline slot fills its stage when the panel fits in the viewport, and preserves sticky clamping when taller.
  assert.match(viewportTsx, /if \(panel\.clientHeight <= scroller\.clientHeight\)/);

  // Revision A/B comparison, L04 reroute, L07 blockage, and Manhattan night attribution remain intact.
  assert.match(coordTsx, /L04 · Duct rerouted/);
  assert.match(coordTsx, /L07 · Terminal blocked/);
  assert.match(coordTsx, /name="Revision A"/);
  assert.match(coordTsx, /name="Revision B"/);
  assert.match(viewportTsx, /NYC · Bruno_53/);
});
