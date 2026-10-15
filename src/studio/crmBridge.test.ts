import test from "node:test";
import assert from "node:assert/strict";
import { buildLoopletQuoteLines, pushToLoopletCrm } from "./crmBridge.ts";
import type { Markup, Trade } from "./store.ts";
import type { EngineQuantity } from "./takeoffResult.ts";

test("CRM Bridge — quote lines are per sheet, unpriced, and honest about scale", () => {
  const markups: Markup[] = [
    { id: "m1", kind: "length", sheet: 0, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }], value: 10.0, unit: "m", label: "Front wall" },
    { id: "m2", kind: "area", sheet: 0, points: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], value: 20.0, unit: "m²", label: "Slab" },
    { id: "m3", kind: "count", sheet: 0, points: [{ x: 2, y: 2 }], value: 1, unit: "ea", label: "Pylons" },
    { id: "m4", kind: "count", sheet: 0, points: [{ x: 3, y: 2 }], value: 1, unit: "ea", label: "Pylons" },
    // A second sheet with its own scale must never be folded into sheet 1.
    { id: "m5", kind: "length", sheet: 2, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }], value: 8.0, unit: "m", label: "Fence" },
  ];
  const trades: Trade[] = [{ id: "t1", name: "Carpentry", note: "Studs" }];

  const staged = buildLoopletQuoteLines(markups, trades, "warehouse.pdf", 0, { 0: 1 });
  assert.equal(staged.sheet, 1);
  assert.equal(staged.scaleM, 1);
  assert.equal(staged.lines.length, 4);

  const sheet1Length = staged.lines.find((l) => l.sheet === 1 && l.unit === "lm");
  assert.ok(sheet1Length);
  assert.equal(sheet1Length.quantity, 10.0);
  assert.equal(sheet1Length.scale_confirmed, true);

  const sheet1Count = staged.lines.find((l) => l.sheet === 1 && l.unit === "ea");
  assert.ok(sheet1Count);
  assert.equal(sheet1Count.quantity, 2);

  // Sheet 3 has no scale: its length is flagged, not silently reported as metres.
  const sheet3 = staged.lines.find((l) => l.sheet === 3);
  assert.ok(sheet3);
  assert.equal(sheet3.quantity, 8.0);
  assert.equal(sheet3.scale_confirmed, false);
  assert.match(sheet3.description, /scale not set/);

  // X-Ray measures; it never prices.
  for (const line of staged.lines) {
    assert.equal(line.unit_price, 0);
    assert.equal(line.total_price, 0);
    assert.equal(line.needs_price, true);
    assert.ok(line.source.startsWith("xray_manual_"));
    assert.equal(line.trade, undefined);
  }
  assert.equal(staged.subtotal, 0);
  assert.equal(staged.total, 0);

  const pushRes = pushToLoopletCrm(staged);
  assert.equal(pushRes.success, true);
  assert.ok(pushRes.url.includes("/quotes/composer"));
});

test("CRM Bridge — staged scale is null when the open sheet has none", () => {
  const staged = buildLoopletQuoteLines([], [], "plan.pdf", 4, { 0: 0.05 });
  assert.equal(staged.sheet, 5);
  assert.equal(staged.scaleM, null);
  assert.deepEqual(staged.lines, []);
});

test("CRM Bridge — engine quantities are staged unpriced with their tier", () => {
  const engine: EngineQuantity[] = [
    { id: "qty-steel", trade: "structural steel", item: "portal frame steel", qty: 87.7, unit: "lm", formula: "5 x 17.5", tier: "reconciled", notes: "", evidence: ["e0-7"], orderQty: 92.1, allowances: [], purchase: [] },
    { id: "qty-clad", trade: "cladding", item: "wall cladding", qty: 183.46, unit: "m2", formula: "area", tier: "needs-human", notes: "confirm openings", evidence: [], orderQty: null, allowances: [], purchase: [] },
  ];
  const staged = buildLoopletQuoteLines([], [], "shed.pdf", 0, {}, engine);
  assert.equal(staged.lines.length, 2);
  const steel = staged.lines.find((l) => l.id === "engine-qty-steel");
  assert.ok(steel);
  assert.equal(steel.sheet, null);
  assert.equal(steel.source, "xray_engine");
  assert.equal(steel.tier, "reconciled");
  assert.equal(steel.review_required, false);
  assert.equal(steel.order_quantity, 92.1);
  assert.equal(steel.scale_confirmed, undefined);
  const clad = staged.lines.find((l) => l.id === "engine-qty-clad");
  assert.ok(clad);
  assert.equal(clad.unit, "m²");
  assert.equal(clad.quantity, 183.46);
  assert.equal(clad.review_required, true);
  assert.equal(clad.description, "confirm openings");
  assert.equal("order_quantity" in clad, false);
  for (const line of staged.lines) {
    assert.equal(line.unit_price, 0);
    assert.equal(line.needs_price, true);
  }
});

test("CRM Bridge — pushToLoopletCrm with window on localhost", () => {
  const staged = {
    planName: "localhost-test.pdf",
    sheet: 1,
    scaleM: 1.0,
    timestamp: new Date().toISOString(),
    lines: [],
    subtotal: 0,
    tax: 0,
    total: 0,
  };

  // Mock global window and localStorage
  const mockLocalStorage: Record<string, string> = {};
  const originalLocalStorage = (globalThis as any).localStorage;
  const originalWindow = (globalThis as any).window;

  (globalThis as any).localStorage = {
    setItem(key: string, value: string) {
      mockLocalStorage[key] = value;
    },
    getItem(key: string) {
      return mockLocalStorage[key] || null;
    }
  };
  (globalThis as any).window = {
    location: {
      hostname: "localhost"
    }
  };

  try {
    const res = pushToLoopletCrm(staged);
    assert.equal(res.success, true);
    assert.ok(res.url.startsWith("http://localhost:5173/quotes/composer"));
    assert.ok(res.url.includes("ref=localhost-test.pdf"));
    assert.ok(mockLocalStorage["looplet_staged_quote"]);
    assert.ok(mockLocalStorage["looplet_quote_lines"]);
  } finally {
    if (originalLocalStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = originalLocalStorage;
    }
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
  }
});

test("CRM Bridge — pushToLoopletCrm with window on production", () => {
  const staged = {
    planName: "production-test.pdf",
    sheet: 2,
    scaleM: 1.0,
    timestamp: new Date().toISOString(),
    lines: [],
    subtotal: 0,
    tax: 0,
    total: 0,
  };

  const originalWindow = (globalThis as any).window;
  (globalThis as any).window = {
    location: {
      hostname: "connect.looplet.com.au"
    }
  };

  try {
    const res = pushToLoopletCrm(staged);
    assert.equal(res.success, true);
    assert.ok(res.url.startsWith("https://connect.looplet.com.au/quotes/composer"));
    assert.ok(res.url.includes("ref=production-test.pdf"));
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
  }
});
