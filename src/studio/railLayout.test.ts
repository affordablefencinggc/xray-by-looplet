import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_RAILS, fitRails, railWidth, readRailWidths } from "./railLayout.ts";

// U-03: a layout saved on one monitor restores on another without squeezing the drawing area out.
test("widths saved on a wide monitor are narrowed so the centre keeps 560 px, right rail first", () => {
  const saved = { left: 440, right: 600 };
  assert.deepEqual(fitRails(saved, 1920), saved, "nothing changes where it already fits");
  const at1280 = fitRails(saved, 1280);
  assert.equal(1280 - at1280.left - at1280.right >= 560, true, "the centre is at least 560 px at 1280");
  assert.equal(at1280.right, 320, "the right rail gave way first, to its minimum");
  assert.equal(at1280.left, 400, "then the left rail");
  const at1500 = fitRails(saved, 1500);
  assert.equal(at1500.left, 440, "the left rail keeps its saved width while the right gives way");
  assert.equal(at1500.right, 500);
  assert.equal(1500 - at1500.left - at1500.right, 560);
});

test("rails never go below their minimums, even where the centre cannot keep 560 px", () => {
  assert.deepEqual(fitRails({ left: 440, right: 600 }, 700), { left: 200, right: 320 });
  assert.deepEqual(fitRails({ ...DEFAULT_RAILS }, 1280), { ...DEFAULT_RAILS });
});

test("fitting does not touch the saved values: reading them back gives what was stored", () => {
  assert.deepEqual(readRailWidths(JSON.stringify({ left: 440, right: 600 })), { left: 440, right: 600 });
  assert.equal(railWidth("right", 600, 1280, 440) >= 320, true);
});

test("the workspace draws with the fitted widths and persists the saved ones", () => {
  const source = readFileSync(new URL("./WorkspaceRails.tsx", import.meta.url), "utf8");
  assert.equal(DEFAULT_RAILS.right, 400);
  assert.match(source, /const fitted = fitRails\(widths, viewportWidth\);/);
  assert.match(source, /"--left-menu-track": leftCollapsed \? "0px" : `\$\{fitted\.left\}px`/);
  assert.match(source, /localStorage\.setItem\(RAIL_LAYOUT_KEY, JSON\.stringify\(widths\)\)/);
  assert.doesNotMatch(source, /addEventListener\(["']scroll["']/);
  assert.doesNotMatch(source, /invalidateScope\s*=/);
  const railCss = readFileSync(new URL("./assistantRail.css", import.meta.url), "utf8");
  assert.doesNotMatch(railCss, /\.arch-inspector\s*\{[\s\S]*?visibility:\s*hidden/);
  assert.doesNotMatch(railCss, /\.measure-inspector[\s\S]*?visibility:\s*hidden/);
  assert.doesNotMatch(railCss, /\.building-inspector[\s\S]*?visibility:\s*hidden/);
});
