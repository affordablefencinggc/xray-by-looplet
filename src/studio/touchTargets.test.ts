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

// U-06 fixes (2026-11-08): the analysis found two failures the three pins above could not see. A measurement row's Choose box was 18 px (the T-14 rule of 2026-10-29, after the row's own 24 px line),
// and on a phone the header's action row ran past the screen edge, where the page's own overflow-x: hidden cuts it, so "Log in" was only partly on screen below about 400 px.
const styles = css("../styles.css");
const px = (block: string, property: string) => {
  const found = new RegExp("(^|[\\s;{])" + property + ":\\s*([0-9.]+)px").exec(block);
  return found ? Number(found[2]) : 0;
};
/** Every `<query> { ... }` block of a stylesheet, with its braces matched. */
const mediaBlocks = (source: string, query: string) => {
  const blocks: string[] = [];
  for (let from = source.indexOf(query + " {"); from >= 0; from = source.indexOf(query + " {", from + 1)) {
    let depth = 0;
    for (let i = source.indexOf("{", from); i < source.length; i++) {
      if (source[i] === "{") depth += 1;
      if (source[i] === "}" && --depth === 0) { blocks.push(source.slice(from, i + 1)); break; }
    }
  }
  return blocks;
};
const narrowHeaderBlock = () => {
  const block = mediaBlocks(styles, "@media (max-width: 760px)").find((b) => b.includes(".studio-header-actions {"));
  assert.ok(block, "the narrow-screen block that styles the header actions exists");
  return block;
};

test("the Choose box of a measurement row is at least 24 px on both sides, whatever width and height the T-14 rule gives it", () => {
  const t14 = rule(css("./takeoffClassification.css"), ".takeoff-measurements-table .takeoff-choose");
  const at = styles.indexOf(".takeoff-measurements-table .takeoff-choose {");
  const override = at < 0 ? "" : styles.slice(at, styles.indexOf("}", at)); // no override is fine if the T-14 rule itself is 24 px or more: the outcome is what counts
  for (const [side, minimum] of [["width", "min-width"], ["height", "min-height"]] as const) {
    const effective = Math.max(px(t14, side), px(override, minimum));
    assert.ok(effective >= 24, `the Choose box is ${effective} px ${side === "width" ? "wide" : "tall"}, under the 24 px minimum`);
  }
});

test("on a narrow screen the header actions wrap inside the header instead of running off the edge", () => {
  const actions = rule(narrowHeaderBlock(), ".studio-header-actions");
  assert.match(actions, /flex-wrap: wrap;/, "the row of four actions wraps");
  assert.match(actions, /max-width: 100%;/, "the row cannot be wider than the header");
  assert.doesNotMatch(actions, /flex: 0 0 auto;/, "a row that cannot shrink is cut off by the page's hidden horizontal overflow");
});

// (e) 2026-11-09: on Checks > Review issues the readiness list was printed over the next section's heading at phone width (20.5 px at 390 px on the old header, more under the wrapped one). The two panels carry min-height: 100%
// (the two-column layout uses it to make the columns equal), and in the single-column layouts that percentage plus the clipping workspace made the first panel's box shorter than its content (traced: browser/checks-overlap-trace.mjs).
const SINGLE_COLUMN_REVIEW = [["761 to 940 px", "@media (min-width: 761px) and (max-width: 940px)"], ["760 px and under", "@media (max-width: 760px)"]] as const;

test("in both single-column layouts the review panels take the height of their content, not 100% of their grid area", () => {
  for (const [name, query] of SINGLE_COLUMN_REVIEW) {
    const block = mediaBlocks(styles, query).find((b) => /\.review-workspace \{ grid-template-columns: minmax\(0, 1fr\); \}/.test(b));
    assert.ok(block, name + ": the single-column review layout exists");
    assert.match(block, /\.review-workspace \.review-blockers,\s*\.review-workspace \.review-decisions \{\s*min-height: auto;/, name + ": the two panels reset their minimum height, or the readiness list is printed over the next heading");
  }
});

test("the two-column review layout keeps equal-height panels", () => {
  const at = styles.indexOf(".review-workspace .review-decisions {");
  assert.ok(at >= 0, "the two-column rule exists");
  assert.match(styles.slice(at, styles.indexOf("}", at)), /min-height: 100%;/, "the panels still fill the row height side by side");
});

test("the narrow block does not hide header actions that the workspace sheet shows again", () => {
  assert.doesNotMatch(narrowHeaderBlock(), /studio-header-actions > :not\(:last-child\)/, "all four actions show on a phone, so no rule here hides the first three");
});

test("#34: owned studio CSS files enforce font-size >= 12px and >= 44px touch targets on tablet/phone/coarse inputs", () => {
  const ownedCss = [
    "./gettingStarted.css",
    "./workspace-shell.css",
    "./architect/architect.css",
    "./presentDock.css",
    "./collaborationPins.css",
    "./architect/officeCoordination.css",
    "./architect/officeNight.css",
    "./architect/officeViewport.css",
    "./assistant/assistantPointer.css",
  ];
  for (const path of ownedCss) {
    const src = css(path);
    for (const [index, line] of src.split(/\r?\n/).entries()) {
      for (const decl of line.matchAll(/(?:font-size\s*:|font\s*:[^;]*\b(?:clamp\([^)]*\)|\d+(?:\.\d+)?px))[^;]*/gi)) {
        for (const match of decl[0].matchAll(/\b(\d+(?:\.\d+)?)px\b/g)) {
          const size = Number(match[1]);
          assert.ok(size >= 12, `${path}:${index + 1} has sub-12px font rule: ${line.trim()}`);
        }
      }
    }
  }
  for (const path of [
    "./gettingStarted.css",
    "./workspace-shell.css",
    "./architect/architect.css",
    "./presentDock.css",
    "./collaborationPins.css",
    "./assistant/assistantPointer.css",
  ]) {
    const src = css(path);
    assert.match(src, /@media \(max-width: 900px\), \(pointer: coarse\)[\s\S]*min-height:\s*44px/, `${path} enforces 44px touch targets on tablet/phone/coarse`);
  }
});

test("M3: styles.css, liveAssistant.css, and assistantPanel.css enforce 44px touch targets under (max-width: 900px), (pointer: coarse) and unclipped phone banners", () => {
  for (const path of ["../styles.css", "./liveAssistant.css", "./assistantPanel.css"]) {
    const src = css(path);
    assert.match(
      src,
      /@media \(max-width: 900px\), \(pointer: coarse\)[\s\S]*min-height:\s*44px[\s\S]*min-width:\s*44px/,
      `${path} enforces 44px touch targets on tablet/phone/coarse`,
    );
  }
  const liveCss = css("./liveAssistant.css");
  for (const bannerClass of [".assistant-context-banner", ".assistant-resume-banner", ".assistant-server-banner"]) {
    assert.ok(liveCss.includes(bannerClass), `${bannerClass} exists in liveAssistant.css`);
  }
  assert.match(liveCss, /\.assistant-context-banner[\s\S]*flex-wrap:\s*wrap/);
  assert.match(liveCss, /\.assistant-context-banner[\s\S]*overflow-wrap:\s*anywhere/);
  assert.match(liveCss, /\.assistant-resume-banner,\s*\.assistant-server-banner[\s\S]*flex-wrap:\s*wrap[\s\S]*overflow-wrap:\s*anywhere/);
  for (const path of ["./liveAssistant.css", "./assistantPanel.css"]) {
    const src = css(path);
    for (const [index, line] of src.split(/\r?\n/).entries()) {
      for (const decl of line.matchAll(/(?:font-size\s*:|font\s*:[^;]*\b(?:clamp\([^)]*\)|\d+(?:\.\d+)?px))[^;]*/gi)) {
        for (const match of decl[0].matchAll(/\b(\d+(?:\.\d+)?)px\b/g)) {
          const size = Number(match[1]);
          assert.ok(size >= 12, `${path}:${index + 1} has sub-12px font rule: ${line.trim()}`);
        }
      }
    }
  }
});
