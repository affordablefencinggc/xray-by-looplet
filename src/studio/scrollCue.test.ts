import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCROLL_CUE_TOLERANCE_PX, moreColumnsToTheRight } from "./scrollCue.ts";

// T-03 re-walk 5: on tablet the items table was 780 px in a 778 px box, so nothing was hidden, yet the cue showed.
const box = (scrollWidth: number, clientWidth: number, scrollLeft = 0) => ({ scrollWidth, clientWidth, scrollLeft });

test("a table that fits, or overflows by a couple of pixels, shows no cue", () => {
  assert.equal(moreColumnsToTheRight(box(778, 778)), false, "fits exactly");
  assert.equal(moreColumnsToTheRight(box(700, 778)), false, "narrower than its box");
  assert.equal(moreColumnsToTheRight(box(780, 778)), false, "the tablet case: 2 px wider than its box");
  assert.equal(moreColumnsToTheRight(box(778 + SCROLL_CUE_TOLERANCE_PX, 778)), false, "exactly the tolerance is still rounding");
});

test("a table with a column hidden to the right shows the cue, until the last column is scrolled into view", () => {
  assert.equal(moreColumnsToTheRight(box(780, 564)), true, "the desktop case: 216 px hidden");
  assert.equal(moreColumnsToTheRight(box(778 + SCROLL_CUE_TOLERANCE_PX + 1, 778)), true, "one pixel past the tolerance is hidden content");
  assert.equal(moreColumnsToTheRight(box(780, 564, 100)), true, "part-way along");
  assert.equal(moreColumnsToTheRight(box(780, 564, 216)), false, "scrolled to the end");
  assert.equal(moreColumnsToTheRight(box(780, 564, 212)), false, "within the tolerance of the end");
  assert.equal(moreColumnsToTheRight(box(780, 564, 206)), true, "10 px short of the end still has something to see");
});

test("the shared scroll component measures through the helper, so every table that scrolls sideways gets the tolerance", () => {
  const source = readFileSync(new URL("./ScrollableTable.tsx", import.meta.url), "utf8");
  assert.match(source, /moreColumnsToTheRight\(el\)/);
  assert.doesNotMatch(source, /scrollWidth > el\.clientWidth \+ 1/, "the old one-pixel test is gone");
});
