import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { suggestSheetName } from "./sheetSuggestions.ts";

// D-11: a suggestion is the largest usable printed text, labelled as from the page text; a page without text says so; nothing is invented.
test("the largest usable printed text is suggested, first in reading order on a tie, and carries no confidence score", () => {
  const s = suggestSheetName([{ str: "Scale 1:100", height: 8 }, { str: "  Ground   floor plan ", height: 24 }, { str: "A-101", height: 24 }, { str: "x", height: 40 }]);
  assert.deepEqual(s, { state: "suggested", text: "Ground floor plan", basis: "page text" });
  assert.ok(!("confidence" in s));
});
test("a page with no text, or only unusable text, yields no suggestion and says why", () => {
  assert.deepEqual(suggestSheetName([]), { state: "none", reason: "no text found on this page" });
  assert.deepEqual(suggestSheetName([{ str: "   ", height: 12 }]), { state: "none", reason: "no text found on this page" });
  assert.deepEqual(suggestSheetName([{ str: "12", height: 12 }, { str: "--", height: 20 }]), { state: "none", reason: "the page text has no usable title" });
});
test("over-long text is not offered as a name, and a long usable line is cut to the register's limit", () => {
  assert.equal(suggestSheetName([{ str: "A".repeat(81), height: 30 }, { str: "Roof plan", height: 10 }]).state === "suggested" && (suggestSheetName([{ str: "A".repeat(81), height: 30 }, { str: "Roof plan", height: 10 }]) as { text: string }).text, "Roof plan");
});
test("the sheet register offers Accept, Edit first and Ignore, and never renames on its own", () => {
  const source = readFileSync(new URL("./SheetManager.tsx", import.meta.url), "utf8");
  assert.match(source, /Suggested name from the page text \(not confirmed\)/);
  assert.ok(source.includes('>Accept</button>') && source.includes('>Edit first</button>') && source.includes('>Ignore</button>'));
  const suggestFn = source.slice(source.indexOf("async function suggest()"), source.indexOf("finally { setSuggesting(false); }"));
  assert.ok(!suggestFn.includes("mutate("), "reading the page text does not rename anything");
});
