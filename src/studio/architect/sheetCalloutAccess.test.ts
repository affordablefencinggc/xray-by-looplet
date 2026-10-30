import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { activatesCallout, calloutAriaLabel } from "./sheetCalloutAccess.ts";
import type { Callout } from "./sheetCallouts.ts";

const here = dirname(fileURLToPath(import.meta.url));
const callout = (over: Partial<Callout> = {}): Callout => ({ referenceId: "r1", label: "Detail 3", x: 50, y: 50, tag: "Detail 3", sheetNumber: "A-102", revision: null, state: "ok", caption: [], toSheetId: "s2", toIssueId: null, ...over });

test("Enter and Space open a callout, and no other key does", () => {
  assert.equal(activatesCallout("Enter"), true);
  assert.equal(activatesCallout(" "), true);
  for (const key of ["Tab", "Escape", "a", "ArrowRight", "Shift", "Backspace"]) assert.equal(activatesCallout(key), false, key);
});

test("a callout's spoken name says what it opens, at which revision, and why it cannot be opened when it cannot", () => {
  assert.equal(calloutAriaLabel(callout()), "Detail 3: opens A-102");
  assert.equal(calloutAriaLabel(callout({ revision: "B", caption: ["Rev B"] })), "Detail 3: opens A-102 at Rev B");
  assert.equal(calloutAriaLabel(callout({ state: "superseded", revision: "A", caption: ["Rev A", "SUPERSEDED"] })), "Detail 3: opens A-102 at Rev A (superseded; this revision has been replaced)");
  assert.equal(calloutAriaLabel(callout({ state: "unavailable", sheetNumber: "?", caption: ["TARGET MISSING"] })), "Detail 3: cannot be opened (target missing)");
  assert.equal(calloutAriaLabel(callout({ state: "unavailable", caption: ["TARGET ARCHIVED"] })), "Detail 3: cannot be opened (target archived)");
});

test("the sheet panel makes each bubble a focusable link that Enter and Space open, with a visible focus ring", () => {
  const sheets = readFileSync(join(here, "ArchitectSheets.tsx"), "utf8"), css = readFileSync(join(here, "sheetCallouts.css"), "utf8");
  assert.match(sheets, /import \{ activatesCallout, calloutAriaLabel \} from "\.\/sheetCalloutAccess";/);
  assert.match(sheets, /import "\.\/sheetCallouts\.css";/);
  const block = sheets.slice(sheets.indexOf("data-callout={c.referenceId}"), sheets.indexOf("data-callout={c.referenceId}") + 1600);
  assert.match(block, /tabIndex=\{0\}/, "reachable with Tab");
  assert.match(block, /role="link"/);
  assert.match(block, /aria-label=\{calloutAriaLabel\(c\)\}/);
  assert.match(block, /onKeyDown=\{\(e\) => \{\s*if \(!activatesCallout\(e\.key\)\) return;/);
  assert.match(block, /if \(placing\) return;[^]*openCallout\(c\)/, "armed for placing, a key does not open one either");
  assert.match(css, /g\[data-callout\]:focus-visible circle \{[^}]*stroke-width/);
});
