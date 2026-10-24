import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_LAYOUT, LIST_BOUNDS, PLAN_BOUNDS, SHEETS_LAYOUT_KEY, clampSize, getSheetsLayout, parseLayout, readLayout, setSheetsLayout, sizeForKey,
  subscribeSheetsLayout, writeLayout,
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
