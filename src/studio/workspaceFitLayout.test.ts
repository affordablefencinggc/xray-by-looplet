import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Two layout fixes found in the C1 Monday run (16 Dec 2026), kept here so a later CSS tidy-up does not undo them.
//
// 1. Checks with the Live assistant docked: the central area is about 600-760 px wide, but the two-column Checks grid
//    only switched to one column on narrow windows (a viewport media query), so "Design model check" was squeezed into
//    a 445 px column. A container query on the central area now switches on the space the grid really has.
// 2. Read-only second window: the workbench is a full-screen column (h-dvh). Under the read-only banner it ran past the
//    bottom of the window, so the Diagnostics bar and the last rows of every screen were cut off and the closed Live
//    assistant launcher sat over content. The rule that fitted it lived only in sourceBuilding.css, which loads with
//    the 3D viewer, so every other screen was cut.
const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const startupCss = readFileSync(new URL("./workspaceStartup.css", import.meta.url), "utf8");
const startup = readFileSync(new URL("./WorkspaceStartup.tsx", import.meta.url), "utf8");
const rails = readFileSync(new URL("./WorkspaceRails.tsx", import.meta.url), "utf8");

/** Brace depth at an index: 0 means a top-level rule, not one nested in an @media or another block. */
function depthAt(css: string, index: number) {
  let depth = 0;
  for (let i = 0; i < index; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") depth -= 1;
  }
  return depth;
}

test("the Checks grid switches to one column on the width the central area really has", () => {
  const container = ".workspace-central-content:has(> .review-workspace) { container: review-checks / inline-size; }";
  const at = styles.indexOf(container);
  assert.ok(at >= 0, "the central area holding Checks is a size container");
  assert.equal(depthAt(styles, at), 0, "the container rule is top level, so it applies at every window width");

  const query = styles.indexOf("@container review-checks (max-width: 900px) {");
  assert.ok(query >= 0, "a container query on that area");
  assert.equal(depthAt(styles, query), 0, "the container query is top level");
  const body = styles.slice(query, styles.indexOf("\n}", query));
  assert.match(body, /\.review-workspace \{ grid-template-columns: minmax\(0, 1fr\); \}/, "one column when the area is narrow");
});

test("the read-only window fits the workbench under its banner on every screen", () => {
  assert.match(startup, /import "\.\/workspaceStartup\.css";/, "the read-only styles load with the startup shell, not with one screen");
  assert.match(startup, /className="workspace-readonly-body"/);
  assert.match(rails, /className="workspace-rails"/, "the workbench sits inside the rails");
  assert.match(startupCss, /\.workspace-readonly-body > \.workspace-rails \{ flex: 1 1 0; min-height: 0; \}/,
    "the rails take only the height left under the banner");
  assert.match(startupCss, /\.workspace-readonly-body \.workbench \{ max-height: 100%; min-height: 0; \}/,
    "the full-screen workbench is capped to the rails");
});
