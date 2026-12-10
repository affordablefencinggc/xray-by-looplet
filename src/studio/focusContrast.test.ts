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

// U-05 fixes (2026-11-10), F2: a small text keeps the full strength of its colour. The contrast scan multiplies in the opacity of an element and of its ancestors; it read the Drawings
// resize hint at 3.25:1 and the collapsed Takeoff row's "contains" caption at 3.9:1, and both at 4.73:1 once the opacity was left out (proof/growth/2026-11-09-u05-analysis, finding F2).
const ruleBody = (source: string, selector: string) => {
  const at = source.indexOf(selector + " {");
  assert.ok(at >= 0, selector + " exists");
  return source.slice(at, source.indexOf("}", at));
};
const opacitiesIn = (body: string) => [...body.matchAll(/(?:^|[\s;{])opacity:\s*([0-9.]+)/g)].map((m) => Number(m[1]));

test("the resize hint and the collapsed-row caption are not dimmed by opacity", () => {
  const cases: Array<[string, string]> = [["./sheetsLayout.css", ".size-handle-hint"], ["./adjustableTopRow.css", ".top-row-contains"]];
  const dimmed: string[] = [];
  for (const [file, selector] of cases) {
    for (const value of opacitiesIn(ruleBody(css(file), selector))) if (value < 1) dimmed.push(`${selector} in ${file} has opacity ${value}`);
  }
  assert.deepEqual(dimmed, [], "the contrast scan counts opacity against a text");
});

test("the two hint texts keep their size and their muted ink", () => {
  assert.match(ruleBody(css("./sheetsLayout.css"), ".size-handle-hint"), /font-size: 12px;/);
  assert.match(ruleBody(css("./adjustableTopRow.css"), ".top-row-contains"), /color: var\(--color-muted\);/);
});

// U-05 fixes (2026-11-10), F4: in forced colors (Windows high contrast) the current main tab, the current sub-tab and the pressed Settings skin choice show their state. Their normal-colour cue is a background and an
// inset box-shadow, and forced colors takes both away: a pixel measurement read 0 on every edge (proof/growth/2026-11-09-u05-analysis-looks, forced-cues). The cue added is a frame drawn by ::after in the system
// Highlight colour. It is inside the control (inset 0), so the control keeps its size, and it is not an outline, so the browser's own focus ring on the control is not replaced.
const blockOf = (source: string, header: string) => {
  const at = source.indexOf(header + " {");
  assert.ok(at >= 0, header + " exists");
  let depth = 0;
  for (let i = source.indexOf("{", at); i < source.length; i++) {
    if (source[i] === "{") depth++;
    if (source[i] === "}" && --depth === 0) return { text: source.slice(source.indexOf("{", at) + 1, i), start: at, end: i + 1 };
  }
  throw new Error(header + " is not closed");
};
const rulesIn = (block: string) => [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(",").map((s) => s.trim()), body: m[2] }));
const FORCED_GROUPS = [
  ".workflow-nav button[aria-current]",
  ".workflow-context button[aria-current]",
  '.settings-actions .pill[aria-pressed="true"]',
];

test("forced colors: the current tab, the current sub-tab and the pressed skin choice get a Highlight frame", () => {
  const source = css("./workflowNavigation.css");
  const rules = rulesIn(blockOf(source, "@media (forced-colors: active)").text);
  for (const group of FORCED_GROUPS) {
    const frame = rules.find((r) => r.selectors.includes(group + "::after"));
    assert.ok(frame, `${group}::after has a rule in the forced-colors block`);
    assert.match(frame.body, /content:\s*"";/);
    assert.match(frame.body, /position:\s*absolute;/);
    assert.match(frame.body, /inset:\s*0;/);
    assert.match(frame.body, /border:\s*2px solid Highlight;/);
    assert.match(frame.body, /pointer-events:\s*none;/);
    const host = rules.find((r) => r.selectors.includes(group));
    assert.ok(host, `${group} itself is made the frame's containing block`);
    assert.match(host.body, /position:\s*relative;/);
  }
});

test("forced colors: the frame leaves the size of the control and its focus ring alone", () => {
  const rules = rulesIn(blockOf(css("./workflowNavigation.css"), "@media (forced-colors: active)").text);
  for (const rule of rules) {
    const onControl = rule.selectors.some((s) => FORCED_GROUPS.includes(s));
    const properties = [...rule.body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map((m) => m[1]);
    if (onControl) assert.deepEqual(properties, ["position"], `${rule.selectors.join(", ")} sets only position (a size, margin, border or outline here would move the control or hide its focus ring)`);
    else assert.ok(!properties.includes("outline") && !properties.includes("outline-offset"), `${rule.selectors.join(", ")} does not touch the outline`);
  }
});

test("forced colors: the frame is only in the forced-colors block, so normal colours keep their look", () => {
  const source = css("./workflowNavigation.css");
  const block = blockOf(source, "@media (forced-colors: active)");
  const outside = (source.slice(0, block.start) + source.slice(block.end)).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/Highlight/.test(outside), "no Highlight outside the forced-colors block (comments do not count)");
  for (const group of FORCED_GROUPS) assert.ok(!outside.includes(group + "::after"), `${group}::after only in the forced-colors block`);
  assert.equal([...source.matchAll(/@media \(forced-colors: active\) \{/g)].length, 1, "one forced-colors block, at the top level of the file");
});

// U-05 fixes (2026-11-10), F1 (focus not obscured): at desktop widths the closed Live assistant launcher covers the right end of the bottom row, and on every screen without a right-hand column (Drawings, Design,
// Design > Architectural workspace, Visualise) the closed Diagnostics strip runs under it, so its toggle, right-aligned by the 'Report a problem' button's margin-right: auto, lay wholly under the launcher: a keyboard
// user tabbing to it saw nothing (the cited focus walk failed on it). The toggle now sits beside the 'Report a problem' button at the left end, as on tablet. The sheet is a new file; the sheets that own the launcher
// (assistantPanel.css, assistantRail.css), the strip (workspacePanels.css, workspace-shell.css, supportReport.css) and WorkspaceDiagnostics.tsx are not edited.
const specificity = (selector: string) => (selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+(?:\([^)]*\))?/g) ?? []).length;
const COLLAPSED_BAR = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-diagnostics-bar';
const REPORT_BUTTON = COLLAPSED_BAR + " .workspace-report-problem";

test("desktop: the closed diagnostics strip keeps its toggle beside 'Report a problem', clear of the launcher", () => {
  const rules = rulesIn(blockOf(css("./diagnosticsToggleClearance.css"), "@media (min-width: 941px)").text);
  const strip = rules.find((r) => r.selectors.includes(COLLAPSED_BAR));
  assert.ok(strip, "the closed strip has a rule");
  assert.match(strip.body, /justify-content:\s*flex-start;/);
  const report = rules.find((r) => r.selectors.includes(REPORT_BUTTON));
  assert.ok(report, "the report button has a rule");
  assert.match(report.body, /margin-right:\s*0;/);
});

test("the clearance rules start where the launcher's desktop block starts and only touch the closed strip", () => {
  assert.match(css("./assistantPanel.css"), /@media \(min-width: 941px\) \{\s*\.live-assistant:not\(\.is-open\) \{/, "the launcher's desktop block starts at 941px");
  const source = css("./diagnosticsToggleClearance.css");
  assert.deepEqual([...source.matchAll(/@media ([^{]+) {/g)].map((m) => m[1]), ["(min-width: 941px)", "(max-width: 940px)", "(max-width: 440px)", "(min-width: 761px) and (max-width: 940px)"], "four media blocks: the desktop clearance, the narrow pin, the phone compaction and the tablet Settings width, nothing else");
  for (const rule of rulesIn(blockOf(source, "@media (min-width: 941px)").text)) {
    for (const selector of rule.selectors) assert.ok(selector.startsWith('.workspace-rails .workspace-diagnostics[data-expanded="false"]'), `${selector} is scoped to the closed strip`);
  }
});

test("the clearance rule for the report button is more specific than the rule that right-aligns the toggle", () => {
  const owner = css("./supportReport.css");
  const margins = [...owner.matchAll(/([^{}]+)\{[^{}]*margin-right:\s*auto;[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(margins.length >= 1, "supportReport.css right-aligns the toggle with margin-right: auto");
  for (const selector of margins) assert.ok(specificity(REPORT_BUTTON) > specificity(selector), `${REPORT_BUTTON} (${specificity(REPORT_BUTTON)}) beats ${selector} (${specificity(selector)})`);
});

test("styles.css imports the clearance sheet among its imports, before any rule", () => {
  const styles = css("../styles.css");
  const at = styles.indexOf('@import "./studio/diagnosticsToggleClearance.css";');
  assert.ok(at >= 0, "imported");
  const firstRule = styles.search(/^[^@\s/][^\n]*\{/m);
  assert.ok(at < firstRule, "an @import must come before the first rule or the browser ignores it");
});

// Narrow-width follow-up to the U-05 fixes (2026-11-10), F9 + F10: on tablet and phone widths the Takeoff and Settings columns hold a content block that cannot shrink (min-height: 100%) in a column that cannot scroll at tablet width, so the closed
// diagnostics strip lay wholly below the viewport (y 1112 of 1112 px), out of reach of a touch, and the opened strip grew DOWNWARD past the edge with its toggle under the closed Live assistant launcher: a tap could not close it. The strip is now pinned
// to the bottom of its column (position: sticky; bottom: 0), so it is always in view and an opened strip grows upward, as it already did on Drawings. New rules in the same new sheet; WorkspaceDiagnostics.tsx and the sheets that own the strip and the launcher are not edited.
const PIN_SELECTOR = ".workspace-rails .studio-main > .workspace-diagnostics";

test("narrow: the diagnostics strip is pinned to the bottom of its column", () => {
  const rules = rulesIn(blockOf(css("./diagnosticsToggleClearance.css"), "@media (max-width: 940px)").text);
  const pin = rules.find((r) => r.selectors.includes(PIN_SELECTOR));
  assert.ok(pin, "the pin rule exists inside the max-width: 940px block");
  assert.match(pin.body, /position:\s*sticky;/);
  assert.match(pin.body, /bottom:\s*0;/);
  const z = Number((pin.body.match(/z-index:\s*(\d+);/) ?? [])[1]);
  // the plan canvas toolbar is z-index 10 and reached 5 px into the strip when the strip was 6; the Settings panel is 30 and the Live assistant 80, and the strip must stay under both
  assert.ok(z > 10 && z < 30, `the strip z-index ${z} is above the plan toolbar (10) and under the Settings panel (30)`);
});

test("the narrow pin uses the tablet bottom row's own breakpoint and beats the strip's position: relative", () => {
  assert.match(css("./workspace-shell.css"), /@media \(max-width: 940px\) \{\s*\.workspace-diagnostics-bar \{[^}]*padding-right: 50%/, "the tablet bottom row is at 940px and under");
  const owner = css("./workspacePanels.css");
  const relative = [...owner.matchAll(/([^{}]+)\{[^{}]*position:\s*relative;[^{}]*margin-top:\s*auto;[^{}]*\}/g)].map((m) => m[1].trim());
  assert.ok(relative.length >= 1, "workspacePanels.css gives the strip position: relative");
  for (const selector of relative) assert.ok(specificity(PIN_SELECTOR) > specificity(selector), `${PIN_SELECTOR} (${specificity(PIN_SELECTOR)}) beats ${selector} (${specificity(selector)})`);
});

// Narrow-width follow-up (2026-11-10), F11: at 440 px and under the closed strip's two buttons need 201 px, the bar leaves them half the width minus 8 px (152 px at 320 wide, 172 at 360, 187 at 390, 199 at 414), and the Diagnostics toggle lay under the
// closed Live assistant launcher (10 of 25 points visible at 320, 15 at 360, 20 at 375 and 390). Both buttons take less padding, the toggle a tighter label gap, and the Report label may shrink to an ellipsis (its accessible name is whole).
const COLLAPSED_STRIP = '.workspace-rails .workspace-diagnostics[data-expanded="false"] .workspace-diagnostics-bar';
test("phone: the closed strip's two buttons are compacted so the toggle clears the launcher", () => {
  const rules = rulesIn(blockOf(css("./diagnosticsToggleClearance.css"), "@media (max-width: 440px)").text);
  const report = rules.find((r) => r.selectors.includes(COLLAPSED_STRIP + " .workspace-report-problem"));
  assert.ok(report, "the report button has a phone rule");
  for (const decl of [/padding-inline:\s*6px;/, /flex:\s*0 1 auto;/, /min-width:\s*0;/, /display:\s*block;/, /overflow:\s*hidden;/, /text-overflow:\s*ellipsis;/, /white-space:\s*nowrap;/]) assert.match(report.body, decl);
  const toggle = rules.find((r) => r.selectors.includes(COLLAPSED_STRIP + " .workspace-diagnostics-toggle"));
  assert.ok(toggle, "the toggle has a phone rule");
  assert.match(toggle.body, /padding-inline:\s*6px;/);
  assert.match(toggle.body, /gap:\s*4px;/);
});

test("the phone compaction only touches the closed strip and is more specific than the rules it replaces", () => {
  for (const rule of rulesIn(blockOf(css("./diagnosticsToggleClearance.css"), "@media (max-width: 440px)").text)) {
    for (const selector of rule.selectors) assert.ok(selector.startsWith('.workspace-rails .workspace-diagnostics[data-expanded="false"]'), `${selector} is scoped to the closed strip`);
  }
  const owners = [[css("./supportReport.css"), /([^{}]+)\{[^{}]*padding-inline:\s*12px;[^{}]*\}/g], [css("./workflowNavigation.css"), /([^{}]+\.workspace-diagnostics-toggle)\s*\{[^{}]*padding-inline:\s*12px;[^{}]*\}/g]] as const;
  for (const [source, pattern] of owners) {
    const selectors = [...source.matchAll(pattern)].map((m) => m[1].trim());
    assert.ok(selectors.length >= 1, "an owner rule with padding-inline: 12px exists");
    for (const selector of selectors) assert.ok(specificity(COLLAPSED_STRIP + " .workspace-report-problem") > specificity(selector), `${selector} stays weaker than the compaction`);
  }
});

// Narrow-width follow-up (2026-11-10), F10 on Settings at tablet width: the Settings panel is position: absolute, z-index 30, width var(--right-menu-width) (320 px at 834) and lay over the right part of the opened strip, whose toggle spans x 451 to 822 at 834 wide: only its
// left 63 px (5 of 25 points) could be tapped. While the panel is open the strip is capped at the panel's left edge: max-width: calc(100vw - the panel's own width variable - 12px), the 12px being the strip's own left gutter (x = 12 whether it comes from the column's
// padding or from the inline margin-left the studio sets). Two versions went before it: max-width 100% - 308px assumed the column padding and ended 24 px under the panel when Settings opens over Takeoff (the column has none there); margin-right did nothing there because the
// studio sets an inline width (810px) on the strip, which only a max-width can cap. Between 761 and 940 px only: at 760 and under the panel is a full-width sheet over the whole lower area (workspacePanels.css), by design.
const SETTINGS_STRIP = ".workspace-rails:has(.workspace-settings) .studio-main > .workspace-diagnostics";
test("tablet: while the Settings panel is open the strip stops at the panel's left edge", () => {
  const rules = rulesIn(blockOf(css("./diagnosticsToggleClearance.css"), "@media (min-width: 761px) and (max-width: 940px)").text);
  const rule = rules.find((r) => r.selectors.includes(SETTINGS_STRIP));
  assert.ok(rule, "the Settings rule exists");
  assert.match(rule.body, /max-width:\s*calc\(100vw - var\(--right-menu-width, 400px\) - 12px\);/);
});

test("the Settings width rule follows the panel's own width variable and the 760 px point where the panel goes full width", () => {
  const panels = css("./workspacePanels.css");
  assert.match(panels, /\.workspace-settings \{[^}]*position: absolute;[^}]*z-index: 30;[^}]*width: var\(--right-menu-width, 400px\);/);
  assert.match(panels, /@media \(max-width: 760px\) \{[^@]*\.workspace-settings \{\s*width: 100%;/);
  assert.ok(specificity(SETTINGS_STRIP) > specificity(".workspace-rails .studio-main > .workspace-diagnostics"), "the Settings rule is stronger than the narrow pin");
});

// F12 (2026-11-10, chief GO after the F12 analysis, proof/growth/2026-11-10-f12-analysis): on Design > Sketch & redesign > Source annotations the plan canvas toolbar (IsoCanvas.tsx, position: absolute; bottom: 5px in the plan preview) lay
// below the edge of its own scrolling column, because the preview keeps a minimum height of clamp(360px, 66vh, 640px) with flex-shrink: 0 whatever room the banners above it leave. At 834x1112, 940x1100 and 941x1100 with an uncalibrated drawing
// all eight toolbar buttons read 0 of 25 (in the strip's row, under the strip, the launcher and the status light); at 768x1024 the toolbar was below the fold. A new sheet lets the preview shrink into the room the column has left, on portrait
// tablets only. The 1155 px is derived, not chosen: today's banner stack above the plan (the two uncalibrated banners, 120 px) and the toolbar row put the toolbar's bottom at about 1111 px, and it clears the 45 px strip row only from a window
// 1156 px tall (820x1180 clear, 834x1112 not). Change the banners and the number must be re-derived: the pin below goes red on purpose.
const PLAN_FIT_MEDIA = "@media (orientation: portrait) and (min-width: 761px) and (max-height: 1155px)";
const PLAN_PREVIEW = '.workspace-rails[data-pane="sketch"] .workspace-central-content > .measure-document-preview';
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "");

test("F12: styles.css imports the plan toolbar sheet among its imports, before any rule", () => {
  const styles = css("../styles.css");
  const at = styles.indexOf('@import "./studio/planToolbarReach.css";');
  assert.ok(at >= 0, "imported");
  const firstRule = styles.search(/^[^@\s/][^\n]*\{/m);
  assert.ok(at < firstRule, "an @import must come before the first rule or the browser ignores it");
});

test("F12: on a portrait tablet the plan preview on Design fits the room the column has left", () => {
  const sheet = css("./planToolbarReach.css");
  assert.deepEqual([...stripComments(sheet).matchAll(/@media ([^{]+) \{/g)].map((m) => "@media " + m[1]), [PLAN_FIT_MEDIA], "one media block, portrait tablets only: not phone widths (760 and under), not landscape, not tall windows");
  const rules = rulesIn(blockOf(stripComments(sheet), PLAN_FIT_MEDIA).text);
  assert.equal(rules.length, 1, "one rule");
  assert.deepEqual(rules[0].selectors, [PLAN_PREVIEW], "scoped to the sketch pane's plan preview, a direct child of the scrolling column");
  assert.match(rules[0].body, /flex:\s*1 1 0;/);
  assert.match(rules[0].body, /flex-shrink:\s*1;/);
  const floor = Number((rules[0].body.match(/min-height:\s*(\d+)px;/) ?? [])[1]);
  assert.ok(floor >= 200 && floor <= 240, `the plan keeps at least 200 px (the rule's floor is ${floor} px)`);
});

test("F12: the rule is stronger than the two rules it replaces, and both are still there", () => {
  const panels = css("./workspacePanels.css");
  assert.match(panels, /\.workspace-rails \.measure-document-preview \{ flex-shrink: 0; \}/, "the preview does not shrink on the tip");
  assert.match(css("../styles.css"), /\.measure-document-preview \{ flex: 1; min-height: clamp\(360px, 66vh, 640px\); \}/, "the preview's minimum height follows 66vh on the tip");
  assert.ok(specificity(PLAN_PREVIEW) > specificity(".workspace-rails .measure-document-preview"), "stronger than flex-shrink: 0");
  assert.ok(specificity(PLAN_PREVIEW) > specificity(".measure-document-preview"), "stronger than the minimum height");
});

test("F12: the 1155 px ground still holds: two uncalibrated banners, a 5 px toolbar offset, a 45 px strip row", () => {
  const studio = readFileSync(new URL("./Studio.tsx", import.meta.url), "utf8");
  const lines = studio.split("\n");
  const first = lines.findIndex((l) => l.includes("<strong>Calibrate this source before drawing</strong>"));
  assert.ok(first >= 0, "the calibrate banner is still there");
  assert.ok(lines[first].includes('className="integrity-notice"'), "as an integrity notice row");
  assert.ok(lines[first + 1].includes('className="integrity-notice"') && lines[first + 1].includes("<strong>Sketching paused " + String.fromCharCode(183) + " drawing lineage needs attention</strong>"), "the lineage banner is the next row");
  assert.ok(!lines[first + 2].includes('className="integrity-notice"') && !lines[first - 1].includes('className="integrity-notice"'), "exactly two banners in that run: if they are merged or one is added, re-derive 1155 with proof/growth/2026-11-10-f12-analysis/probe/toolbar-reach.mjs and change it here and in the sheet");
  assert.match(css("./workspacePanels.css"), /\.workbench \.canvas-toolbar \{[^}]*bottom: 5px;/, "the toolbar's own offset from the preview's bottom edge");
  assert.match(css("./assistantPanel.css"), /--workspace-bottom-bar-height: 45px;/, "the strip's row");
  const comments = [...css("./planToolbarReach.css").matchAll(/\/\*[\s\S]*?\*\//g)].map((m) => m[0]).join(" ");
  assert.match(comments, /1155/, "the sheet's comment names the number (the media condition has it too, so the comment is what is read)");
  assert.match(comments, /two uncalibrated banners/, "and its ground");
  assert.match(comments, /120 px/, "with the banner height");
  assert.match(comments, /45 px strip row/, "and the strip row it must clear");
});
