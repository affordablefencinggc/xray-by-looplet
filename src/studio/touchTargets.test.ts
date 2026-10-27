import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// U-06: critical actions stay reachable on a small or touch screen: view toggles are at least 24 px (WCAG 2.2) and the plan toolbar wraps instead of running off the edge.
const css = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const rule = (source: string, selector: string) => {
  const at = source.indexOf(selector + " {");
  assert.ok(at >= 0, selector + " exists");
  return source.slice(at, source.indexOf("}", at));
};

test("the architectural view toggles are at least 24 px tall", () => {
  assert.match(rule(css("./architect/architect.css"), ".arch-viewbar label"), /min-height: 24px;/);
});

test("the Drawings next-step controls meet the 44 px touch target", () => {
  const link = rule(css("./nextSteps.css"), ".next-steps-link");
  assert.match(link, /min-height: 44px;/);
  assert.match(link, /min-width: 44px;/);
});

test("the floating plan toolbar wraps and stays inside its pane", () => {
  const toolbar = rule(css("./workspacePanels.css"), ".workbench .canvas-toolbar");
  assert.match(toolbar, /max-width: calc\(100% - 16px\);/);
  assert.match(toolbar, /flex-wrap: wrap;/);
  assert.match(toolbar, /justify-content: center;/);
});
