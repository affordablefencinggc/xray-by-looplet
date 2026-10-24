import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// U-05: the Design workspace's small text meets WCAG AA on the surface it sits on, and a keyboard user sees a 3px bar on a focused resize handle.
const css = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const lum = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const colorOf = (source: string, selector: string) => {
  const at = source.indexOf(selector + " {");
  assert.ok(at >= 0, selector + " exists");
  const body = source.slice(at, source.indexOf("}", at));
  return (body.match(/(?:^|\n)\s*color:\s*(#[0-9a-fA-F]{6});/) ?? [])[1];
};

test("small Design workspace text meets AA 4.5:1 on its own background", () => {
  const arch = css("./architect/architect.css");
  const pairs: Array<[string, string]> = [
    [".architect-header p", "#faf8f3"], [".arch-field", "#f4f5ed"], [".arch-note", "#f4f5ed"], [".arch-status", "#dce4df"], [".arch-precision > span", "#edf1ec"],
  ];
  for (const [selector, background] of pairs) {
    const color = colorOf(arch, selector);
    assert.ok(color, selector + " sets a color");
    assert.ok(ratio(color, background) >= 4.5, `${selector} ${color} on ${background} is ${ratio(color, background).toFixed(2)}:1`);
  }
});

test("the evidence surface label uses the muted ink, not the pale blue meant for dark panels", () => {
  assert.match(css("../styles.css"), /\.evidence-surface-label \{[^}]*color: var\(--color-muted\);/);
});

test("a focused resize handle shows a 3px bar", () => {
  const rules = css("./adjustableTopRow.css");
  assert.match(rules, /\.top-row-resizer:focus-visible::after \{ top: 1px; height: 3px;/);
  assert.match(rules, /\.diagnostics-resize-grip:focus-visible::after \{ top: 1px; height: 3px;/);
});

// Both rules have the same specificity, so the later one wins: the 3px bar must come after the 1px hover hairline.
test("the 3px focus bar is declared after the 1px hover hairline so it is the one that shows", () => {
  const rules = css("./adjustableTopRow.css");
  for (const handle of [".top-row-resizer", ".diagnostics-resize-grip"]) {
    const hairline = rules.indexOf(`${handle}:hover::after`);
    const bar = rules.indexOf(`${handle}:focus-visible::after { top: 1px; height: 3px;`);
    assert.ok(hairline >= 0 && bar >= 0, `${handle} rules found`);
    assert.ok(bar > hairline, `${handle}: the focus bar must come after the hover hairline`);
  }
});
