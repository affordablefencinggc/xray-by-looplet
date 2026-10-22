import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const sourceDir = dirname(fileURLToPath(import.meta.url));
const panelCss = readFileSync(join(sourceDir, "assistantPanel.css"), "utf8");
const railCss = readFileSync(join(sourceDir, "assistantRail.css"), "utf8");
const workspaceRails = readFileSync(join(sourceDir, "WorkspaceRails.tsx"), "utf8");

function fenced(source: string, name: string, file: string): string {
  const start = source.indexOf(`[SC-19 ${name}] begin`);
  const end = source.indexOf(`[SC-19 ${name}] end`, start);
  assert.notEqual(start, -1, `${name} start fence is missing from ${file}`);
  assert.notEqual(end, -1, `${name} end fence is missing from ${file}`);
  return source.slice(start, end);
}

describe("SC-19 assistant rail containment", () => {
  it("keeps a closed launcher as a bounded bottom strip in the measured right column", () => {
    const launcher = fenced(panelCss, "launcher bounds", "assistantPanel.css");
    assert.match(launcher, /@media\s*\(min-width:\s*941px\)/);
    assert.match(launcher, /left:\s*var\(--assistant-seam-left,\s*0px\)\s*!important/);
    assert.match(launcher, /right:\s*0\s*!important/);
    assert.match(launcher, /top:\s*auto\s*!important/);
    assert.match(launcher, /bottom:\s*var\(--assistant-column-bottom,\s*0px\)\s*!important/);
    assert.match(launcher, /height:\s*var\(--workspace-bottom-bar-height,\s*45px\)\s*!important/);
    assert.match(launcher, /max-height:\s*var\(--workspace-bottom-bar-height,\s*45px\)/);
    assert.match(launcher, /overflow:\s*hidden/);
    assert.equal(launcher.includes(".live-assistant.is-open"), false, "the closed-launcher rule must not style an open chat");
  });

  it("has one authoritative desktop docking rule for the open assistant", () => {
    assert.equal(
      panelCss.includes(':root[data-assistant-rail="true"] .live-assistant.is-open'),
      false,
      "assistantPanel.css must not compete with assistantRail.css for dock geometry",
    );
    const docked = fenced(railCss, "docked panel", "assistantRail.css");
    assert.match(docked, /:root\[data-assistant-rail="true"\]\s+\.live-assistant\.is-open/);
    assert.match(docked, /left:\s*var\(--assistant-rail-left,\s*auto\)\s*!important/);
    assert.match(docked, /width:\s*var\(--assistant-rail-width,\s*var\(--right-menu-width,\s*400px\)\)\s*!important/);
    // The measured rail top (the nested Sketch inspector can sit at 590px of an 800px viewport) may never leave the docked panel
    // shorter than 520px: at 210px its composer and permission prompt were below the viewport.
    assert.match(docked, /top:\s*min\(var\(--assistant-rail-top,\s*0px\),\s*max\(8px,\s*calc\(100vh\s*-\s*520px\)\)\)\s*!important/);
    // The 44px corner resize boxes are hidden while docked: the top-right one covered the collapse button.
    assert.match(docked, /:root\[data-assistant-rail="true"\]\s+\.assistant-corner,/);
    assert.match(docked, /bottom:\s*var\(--assistant-column-bottom,\s*0px\)\s*!important/);
    assert.match(docked, /\.live-assistant\.is-open\s+\.live-assistant-launcher\s*\{\s*display:\s*none/);
    assert.match(docked, /data-right-menu-collapsed="true"\]\s+\.live-assistant\s*\{\s*display:\s*none/);
    assert.match(docked, /data-right-collapsed="true"\]\s+\.architect-body\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    assert.match(docked, /data-right-collapsed="true"\]\s+\.arch-inspector\s*\{\s*display:\s*none/);
  });

  it("measures the actual architectural inspector before it can synthesize a generic seam", () => {
    assert.match(
      workspaceRails,
      /const RIGHT_RAIL_SELECTOR = "\.studio-right-rail, \.building-inspector, \.measure-inspector, \.arch-inspector"/,
      "Design's nested inspector must be a right-rail measurement candidate",
    );
    assert.match(workspaceRails, /function rightRailNode\(root: HTMLElement \| null\): HTMLElement \| null/);
    assert.match(
      workspaceRails,
      /root\.querySelector<HTMLElement>\("\.architect-workspace \.arch-inspector"\)/,
      "Design's actual inspector must take precedence over a mounted generic rail",
    );
    assert.match(
      workspaceRails,
      /rightRailNode\(ref\.current\)/,
      "the right measurement path must choose the visual rightmost native rail",
    );
    const selector = workspaceRails.indexOf("const RIGHT_RAIL_SELECTOR");
    const fallback = workspaceRails.indexOf("if (innerWidth > 940 && needsSyntheticRightControl");
    assert.ok(selector >= 0 && fallback > selector, "the generic fallback must only run after real right-rail candidates are checked");
    assert.match(
      workspaceRails,
      /needsSyntheticRightControl\(\{ rail: railMode, rightCollapsed, assistantOpen \}\)/,
      "a closed launcher without a native inspector must not create a synthetic full-height divider",
    );
  });

  it("clears portaled dock geometry until the active pane has measured its own rail", () => {
    assert.match(
      workspaceRails,
      /const currentRects = measuredPane === pane && measuredRailScope === railScope \? rects : EMPTY_RAIL_RECTS;/,
      "a prior pane or nested workspace rail rectangle must be ignored during a transition",
    );
    assert.match(
      workspaceRails,
      /const currentDock = dock\?\.pane === pane && dock\.scope === railScope \? dock\.box : null;/,
      "a nested layout transition must also invalidate local dock controls before it re-measures",
    );
    assert.match(
      workspaceRails,
      /const docked = assistantRailDockReady\(\{ pane, measuredPane, scope: railScope, measuredScope: measuredRailScope, rail: railMode, rightCollapsed, box \}\);/,
      "the document-level dock flag must require a current measurement",
    );
    assert.match(
      workspaceRails,
      /if \(docked\) root\.setAttribute\("data-assistant-rail", "true"\);/,
      "the root dock flag must track a verified dock rather than the saved preference",
    );
    assert.doesNotMatch(
      workspaceRails,
      /if \(railMode && !rightCollapsed\) root\.setAttribute\("data-assistant-rail", "true"\);/,
      "rail mode alone cannot position a portaled panel",
    );
    assert.match(
      workspaceRails,
      /data-assistant-rail=\{Boolean\(currentDock\)\}/,
      "the local inspector is hidden only after the current pane has a dock",
    );
    assert.match(
      workspaceRails,
      /if \(railScopeChanged\(records\)\) invalidateScope\(\);/,
      "mounting or removing a nested right rail must invalidate its old root geometry before re-measurement",
    );
    assert.match(
      workspaceRails,
      /root\.style\.setProperty\(ASSISTANT_SEAM_VAR, `max\(0px, calc\(100vw - \$\{fitted\.right\}px\)\)`\);/,
      "a nested-layout transition must replace the prior seam with a safe fallback before it re-measures",
    );
  });

  it("limits the right resizer's visible focus or hover cue to a local grab handle", () => {
    const grip = fenced(railCss, "right grip", "assistantRail.css");
    assert.match(grip, /\.rail-controls-right\s+\.rail-resizer:hover::after/);
    assert.match(grip, /\.rail-controls-right\s+\.rail-resizer:focus-visible::after/);
    assert.match(grip, /top:\s*calc\(50% - 22px\)/);
    assert.match(grip, /height:\s*44px/);
    assert.equal(/height:\s*100%/.test(grip), false, "the right divider must not draw a full-height overlay line");
    assert.match(railCss, /\.rail-controls-left \.rail-resizer:hover::after/);
    assert.equal(
      /\.workspace-rails \.rail-resizer:hover::after/.test(railCss),
      false,
      "the generic full-height rule must not apply to the right seam",
    );
  });

  it("keeps mobile assistant geometry independent of desktop rail variables", () => {
    const mobile = railCss.slice(railCss.indexOf("@media (max-width: 940px)"));
    assert.match(mobile, /\.live-assistant\.is-open\s*\{[\s\S]*?left:\s*auto\s*!important/);
    assert.match(mobile, /\.live-assistant\.is-open\s*\{[\s\S]*?right:\s*0\s*!important/);
    assert.match(mobile, /width:\s*min\(100vw,\s*400px\)\s*!important/);
    assert.match(mobile, /\.rail-assistant-toggle\s*\{\s*display:\s*none/);
  });
});
