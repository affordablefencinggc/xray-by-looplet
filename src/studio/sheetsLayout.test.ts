import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_LAYOUT, LIST_BOUNDS, PLAN_BOUNDS, SHEETS_LAYOUT_KEY, clampSize, effectivePlanHeight, getSheetsLayout, parseLayout, planBarBounds, readLayout, setSheetsLayout,
  limitHint, sizeForKey, subscribeSheetsLayout, usablePlanBoxHeight, writeLayout,
} from "./sheetsLayout.ts";

// Drawings > Sheets & files: the sheet list and the plan can be dragged to any size, and the plan was a 330 px thumbnail under a 934 px list.
const memory = (initial: Record<string, string> = {}, fail: { get?: boolean; set?: boolean } = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => { if (fail.get) throw new Error("read failed"); return map.get(key) ?? null; },
    setItem: (key: string, value: string) => { if (fail.set) throw Object.assign(new Error("full"), { name: "QuotaExceededError" }); map.set(key, value); },
    dump: () => Object.fromEntries(map),
  };
};

test("the plan starts larger than the old 420 px box and the list starts shorter than the old 480 px", () => {
  assert.ok(PLAN_BOUNDS.fallback > 420 && LIST_BOUNDS.fallback < 480);
  assert.deepEqual(DEFAULT_LAYOUT, { listHeight: LIST_BOUNDS.fallback, planHeight: PLAN_BOUNDS.fallback });
});

test("a size is whole pixels inside its bounds, and anything that is not a finite number is the default", () => {
  assert.equal(clampSize(500, PLAN_BOUNDS), 500);
  assert.equal(clampSize(500.6, PLAN_BOUNDS), 501);
  assert.equal(clampSize(10, PLAN_BOUNDS), PLAN_BOUNDS.min);
  assert.equal(clampSize(99999, PLAN_BOUNDS), PLAN_BOUNDS.max);
  assert.equal(clampSize(-5, LIST_BOUNDS), LIST_BOUNDS.min);
  for (const bad of [Number.NaN, Infinity, -Infinity, "300", null, undefined, {}, [], true]) assert.equal(clampSize(bad, LIST_BOUNDS), LIST_BOUNDS.fallback, String(bad));
});

test("keyboard: down grows, up shrinks, shift takes bigger steps, Home and End go to the ends, other keys do nothing", () => {
  assert.equal(sizeForKey(300, "ArrowDown", false, LIST_BOUNDS), 324);
  assert.equal(sizeForKey(300, "ArrowUp", false, LIST_BOUNDS), 276);
  assert.equal(sizeForKey(300, "ArrowDown", true, LIST_BOUNDS), 396);
  assert.equal(sizeForKey(300, "ArrowUp", true, LIST_BOUNDS), 204);
  assert.equal(sizeForKey(100, "ArrowUp", true, LIST_BOUNDS), LIST_BOUNDS.min, "never below the minimum");
  assert.equal(sizeForKey(1190, "ArrowDown", true, LIST_BOUNDS), LIST_BOUNDS.max, "never above the maximum");
  assert.equal(sizeForKey(300, "Home", false, LIST_BOUNDS), LIST_BOUNDS.min);
  assert.equal(sizeForKey(300, "End", false, LIST_BOUNDS), LIST_BOUNDS.max);
  for (const key of ["Enter", "a", "ArrowLeft", "Tab", " "]) assert.equal(sizeForKey(300, key, false, LIST_BOUNDS), null, key);
});

test("stored bytes are untrusted: hostile or damaged values give the defaults and nothing is adopted", () => {
  assert.deepEqual(parseLayout(JSON.stringify({ listHeight: 200, planHeight: 900 })), { listHeight: 200, planHeight: 900 });
  assert.deepEqual(parseLayout(JSON.stringify({ listHeight: 200 })), { listHeight: 200, planHeight: PLAN_BOUNDS.fallback }, "a missing field is the default for that field");
  assert.deepEqual(parseLayout(JSON.stringify({ listHeight: 1, planHeight: 1e9 })), { listHeight: LIST_BOUNDS.min, planHeight: PLAN_BOUNDS.max }, "out of range is pulled in");
  for (const bytes of [null, "", "not json {", "[]", "null", "7", '"x"', JSON.stringify({ listHeight: "300", planHeight: null }), "x".repeat(2 * 1024 * 1024),
    '{"__proto__":{"planHeight":999},"constructor":{"prototype":{"listHeight":999}}}']) {
    assert.deepEqual(parseLayout(bytes), DEFAULT_LAYOUT, String(bytes).slice(0, 40));
  }
  assert.equal(({} as Record<string, unknown>).planHeight, undefined, "no prototype pollution");
});

test("a store that cannot be read or written never throws and changes nothing", () => {
  assert.deepEqual(readLayout(null), DEFAULT_LAYOUT);
  assert.deepEqual(readLayout(memory({}, { get: true })), DEFAULT_LAYOUT);
  const full = memory({ [SHEETS_LAYOUT_KEY]: "earlier" }, { set: true });
  assert.equal(writeLayout(full, { listHeight: 200, planHeight: 700 }), false);
  assert.equal(full.dump()[SHEETS_LAYOUT_KEY], "earlier", "a failing write leaves what was stored");
  assert.equal(writeLayout(null, DEFAULT_LAYOUT), false);
  const ok = memory();
  assert.equal(writeLayout(ok, { listHeight: 200, planHeight: 700 }), true);
  assert.deepEqual(readLayout(ok), { listHeight: 200, planHeight: 700 });
});

test("the shared layout saves a clamped size, tells listeners once per change and stays usable when the browser cannot save", () => {
  const storage = memory();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try {
    assert.deepEqual(getSheetsLayout(), DEFAULT_LAYOUT);
    let calls = 0;
    const stop = subscribeSheetsLayout(() => { calls++; });
    setSheetsLayout({ planHeight: 900 });
    assert.deepEqual(getSheetsLayout(), { listHeight: LIST_BOUNDS.fallback, planHeight: 900 });
    assert.deepEqual(JSON.parse(storage.dump()[SHEETS_LAYOUT_KEY]), { listHeight: LIST_BOUNDS.fallback, planHeight: 900 });
    assert.equal(calls, 1);
    setSheetsLayout({ planHeight: 900 });
    assert.equal(calls, 1, "no change, no notice");
    setSheetsLayout({ listHeight: 5 });
    assert.equal(getSheetsLayout().listHeight, LIST_BOUNDS.min, "a drag past the edge stops at the minimum");
    const before = getSheetsLayout();
    stop();
    setSheetsLayout({ planHeight: 700 });
    assert.equal(calls, 2, "a stopped listener hears nothing");
    assert.equal(getSheetsLayout().planHeight, 700);
    assert.notEqual(getSheetsLayout(), before);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memory({}, { set: true }) });
    assert.doesNotThrow(() => setSheetsLayout({ planHeight: 800 }));
    assert.equal(getSheetsLayout().planHeight, 800, "the size still holds for this visit when it cannot be saved");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor); else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("the Sheets & files pane puts the plan and the sheet list behind drag handles", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("./Studio.tsx"), /<ResizablePlan><DocumentPreview binary=\{source\} pageIndex=\{s\.sheet\} className="sheets-document-preview" \/><\/ResizablePlan>/);
  assert.match(read("./SheetManager.tsx"), /<ol className="sheet-manager-list" style=\{\{ maxHeight: listHeight \}\}>/);
  assert.match(read("./SheetManager.tsx"), /<SheetListHandle \/>/);
  const handle = read("./SheetsResize.tsx");
  assert.match(handle, /role="separator"/);
  assert.match(handle, /onPointerDown/);
  assert.match(handle, /onKeyDown/);
  assert.match(handle, /onDoubleClick/);
});

// Re-walk 10: End on the plan bar gave a 2400 px box that was mostly blank, and on tablet a taller box did nothing because the plan is
// fitted to the width first. The bar now stops at what the plan can use at its width.
const A3 = 1190.55 / 841.89;

test("the tallest useful plan box follows the plan's width and shape", () => {
  assert.equal(usablePlanBoxHeight({ viewportWidth: 810, aspect: A3, captionHeight: 67 }), 654, "tablet column: the plan fills the width in a box this tall");
  assert.equal(usablePlanBoxHeight({ viewportWidth: 996, aspect: A3, captionHeight: 59 }), 777, "desktop column");
  assert.equal(usablePlanBoxHeight({ viewportWidth: 1980, aspect: A3, captionHeight: 50 }), 1464, "a very wide pane can use a much taller box");
  assert.equal(usablePlanBoxHeight({ viewportWidth: 810, aspect: 1 / A3, captionHeight: 67 }), 1204, "a portrait plan needs more height at the same width");
  assert.equal(usablePlanBoxHeight({ viewportWidth: 810, aspect: 0.05, captionHeight: 67 }), PLAN_BOUNDS.max, "never above the largest allowed box");
  assert.equal(usablePlanBoxHeight({ viewportWidth: 100, aspect: A3, captionHeight: 10 }), PLAN_BOUNDS.min, "never below the floor");
  assert.ok(usablePlanBoxHeight({ viewportWidth: 810, aspect: A3, captionHeight: 100 }) > usablePlanBoxHeight({ viewportWidth: 810, aspect: A3, captionHeight: 50 }), "a taller caption needs a taller box");
});

test("unusable measurements (the plan has not loaded) allow the largest box rather than guessing", () => {
  const bad = [null, { viewportWidth: Number.NaN, aspect: A3, captionHeight: 60 }, { viewportWidth: 0, aspect: A3, captionHeight: 60 }, { viewportWidth: -5, aspect: A3, captionHeight: 60 },
    { viewportWidth: 810, aspect: 0, captionHeight: 60 }, { viewportWidth: 810, aspect: -1, captionHeight: 60 }, { viewportWidth: 810, aspect: Infinity, captionHeight: 60 }, { viewportWidth: 810, aspect: A3, captionHeight: -1 }];
  for (const fit of bad) assert.equal(usablePlanBoxHeight(fit), PLAN_BOUNDS.max, JSON.stringify(fit));
});

test("a saved size larger than the plan can use is kept but not applied, and the floor stays", () => {
  assert.equal(effectivePlanHeight(2400, 654), 654, "a stored 99999 (clamped to 2400) is shown at what the plan can use");
  assert.equal(effectivePlanHeight(640, 654), 640);
  assert.equal(effectivePlanHeight(640, 500), 500);
  assert.equal(effectivePlanHeight(100, 654), PLAN_BOUNDS.min, "a person can always make the box smaller than the plan, down to the floor");
  assert.equal(effectivePlanHeight(240, 654), 240);
  assert.equal(parseLayout(JSON.stringify({ planHeight: 99999 })).planHeight, 2400, "the stored value itself is still only clamped to the largest box");
});

test("the plan bar's range ends at what the plan can use, keeps the floor, and resets to the default or the most that is useful", () => {
  assert.deepEqual(planBarBounds(654), { ...PLAN_BOUNDS, max: 654, fallback: 640 });
  assert.deepEqual(planBarBounds(500), { ...PLAN_BOUNDS, max: 500, fallback: 500 }, "a narrow column: the default cannot exceed what is useful");
  assert.deepEqual(planBarBounds(100), { ...PLAN_BOUNDS, max: PLAN_BOUNDS.min, fallback: PLAN_BOUNDS.min });
  assert.deepEqual(planBarBounds(5000), PLAN_BOUNDS);
  const bar = planBarBounds(654);
  assert.equal(sizeForKey(640, "End", false, bar), 654, "End goes to what the plan can use, not 2400");
  assert.equal(sizeForKey(650, "ArrowDown", false, bar), 654, "arrow keys stop there too");
  assert.equal(sizeForKey(640, "Home", false, bar), PLAN_BOUNDS.min, "Home still goes to the floor");
  assert.equal(clampSize(9999, bar), 654, "a drag past the end stops there");
});

test("the Sheets & files pane shows the plan first and keeps the register right under it", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  const studio = read("./Studio.tsx");
  const pane = studio.slice(studio.indexOf("function SheetsPane"));
  const heading = pane.indexOf('className="pane-heading-row"'), plan = pane.indexOf("<ResizablePlan>"), register = pane.indexOf('<details className="drawing-sheet-manager"');
  assert.ok(heading > 0 && plan > heading && register > plan, "heading, then the plan, then Manage sheets: " + [heading, plan, register].join(" < "));
  assert.match(pane, />Sheet controls</, "a Sheet controls button in the heading row is the one-tap way to the register");
  assert.match(pane, /register\.open = true;/, "and it opens the register");
  assert.match(pane, /<details className="drawing-sheet-manager" open=\{\(activeDocument\?\.pageCount \?\? 1\) > 1\}>/, "the register is still open for a multi-page drawing");
  const resize = read("./SheetsResize.tsx");
  for (const name of ["usablePlanBoxHeight", "effectivePlanHeight", "planBarBounds"]) assert.match(resize, new RegExp(name));
});

test("the bar names the end of its range, and says nothing in between", () => {
  assert.equal(limitHint(240, PLAN_BOUNDS, "largest the plan can use"), "smallest size");
  assert.equal(limitHint(PLAN_BOUNDS.min - 50, PLAN_BOUNDS, "x"), "smallest size");
  assert.equal(limitHint(654, planBarBounds(654), "largest the plan can use"), "largest the plan can use");
  assert.equal(limitHint(640, planBarBounds(777), "largest the plan can use"), null);
  assert.equal(limitHint(1200, LIST_BOUNDS, "largest size"), "largest size");
});
