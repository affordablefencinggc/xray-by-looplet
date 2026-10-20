import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(directory, "adjustableTopRow.css"), "utf8");
const component = readFileSync(join(directory, "AdjustableTopRow.tsx"), "utf8");

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `missing CSS rule for ${selector}`);
  return match[1];
}

test("saved expanded heights cannot cap content or create a nested scrollbar", () => {
  const row = rule(".adjustable-top-row");
  const content = rule(".adjustable-top-content");
  assert.match(row, /display:\s*grid/);
  assert.match(row, /min-height:\s*max-content/);
  assert.match(component, /minHeight:\s*visibleCollapsed\s*\?\s*28\s*:\s*"max-content"/);
  assert.match(content, /height:\s*auto/);
  assert.match(content, /overflow:\s*visible/);
  assert.doesNotMatch(content, /overflow:\s*auto/);
  assert.doesNotMatch(content, /height:\s*100%/);
});

test("collapse controls occupy a row-local column and ignore assistant seam coordinates", () => {
  const toggle = rule(".top-row-toggle");
  const chevron = rule(".top-row-chevron");
  assert.match(rule(".adjustable-top-row"), /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+44px/);
  assert.match(toggle, /grid-column:\s*2/);
  assert.match(toggle, /grid-row:\s*1/);
  assert.match(toggle, /width:\s*44px/);
  assert.match(toggle, /height:\s*44px/);
  assert.doesNotMatch(toggle, /assistant-seam-left/);
  assert.match(chevron, /right:\s*14px/);
  assert.match(chevron, /left:\s*auto/);
  assert.doesNotMatch(chevron, /assistant-seam-left/);
});
