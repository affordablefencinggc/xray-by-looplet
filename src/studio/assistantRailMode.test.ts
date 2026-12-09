import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ASSISTANT_RAIL_KEY,
  assistantRailAllowed,
  assistantRailBox,
  assistantRailDockReady,
  assistantRailVars,
  assistantReservesColumn,
  needsSyntheticRightControl,
  nextRailState,
  readAssistantRail,
  serializeAssistantRail,
} from "./assistantRailMode.ts";

describe("assistant rail persistence", () => {
  it("round-trips and ignores junk", () => {
    assert.equal(ASSISTANT_RAIL_KEY, "xray:assistant-rail:v3");
    assert.equal(readAssistantRail(serializeAssistantRail(true)), true);
    assert.equal(readAssistantRail(serializeAssistantRail(false)), false);
    assert.equal(readAssistantRail(null), true);
    assert.equal(readAssistantRail(""), true);
    assert.equal(readAssistantRail("{}"), true);
    assert.equal(readAssistantRail("true"), true);
  });
});

describe("assistantRailBox", () => {
  it("fills from the measured seam to the viewport edge on tablet and desktop", () => {
    assert.deepEqual(assistantRailBox({ left: 1480, top: 56, height: 1024 }, 1920, 1080), { left: 1480, top: 56, width: 440, height: 1024 });
    assert.deepEqual(assistantRailBox({ left: 704, top: 0, height: 768 }, 1024, 768), { left: 704, top: 0, width: 320, height: 768 });
  });
  it("honours a narrow measured inspector and never overflows the viewport height", () => {
    assert.deepEqual(assistantRailBox({ left: 1665, top: 40, height: 5000 }, 1920, 1080), { left: 1665, top: 40, width: 255, height: 1040 });
    assert.deepEqual(assistantRailBox({ left: 1900, top: 40, height: 5000 }, 1920, 1080), { left: 1900, top: 40, width: 20, height: 1040 });
  });
  it("is unavailable on narrow viewports or without a measured rail", () => {
    assert.equal(assistantRailBox({ left: 500, top: 0, height: 700 }, 900, 700), null);
    assert.equal(assistantRailBox(null, 1920, 1080), null);
    assert.equal(assistantRailAllowed(940), false);
    assert.equal(assistantRailAllowed(941), true);
  });
  it("publishes rounded pixel custom properties", () => {
    assert.deepEqual(assistantRailVars({ left: 1480.4, top: 56, width: 439.6, height: 1024 }), {
      "--assistant-rail-left": "1480px",
      "--assistant-rail-top": "56px",
      "--assistant-rail-width": "440px",
      "--assistant-rail-height": "1024px",
    });
    assert.deepEqual(assistantRailVars(null), {});
  });
});

describe("assistantRailDockReady", () => {
  const box = { left: 1120, top: 90, width: 320, height: 810 };
  const current = { pane: "sketch", measuredPane: "sketch", scope: 4, measuredScope: 4, rail: true, rightCollapsed: false, box };

  it("only enables a dock from the active pane's measured right rail", () => {
    assert.equal(
      assistantRailDockReady(current),
      true,
    );
    assert.equal(
      assistantRailDockReady({ ...current, measuredPane: "measure" }),
      false,
      "a previous pane's box must never position the portaled assistant",
    );
    assert.equal(
      assistantRailDockReady({ ...current, measuredPane: null, box: null }),
      false,
      "a pane must wait for a real rail measurement",
    );
  });

  it("invalidates an earlier nested layout inside the same pane", () => {
    assert.equal(
      assistantRailDockReady({ ...current, scope: 5 }),
      false,
      "switching Source annotations to Architectural workspace must clear the old dock before it renders",
    );
  });

  it("does not dock while the assistant rail is disabled or collapsed", () => {
    assert.equal(
      assistantRailDockReady({ ...current, rail: false }),
      false,
    );
    assert.equal(
      assistantRailDockReady({ ...current, rightCollapsed: true }),
      false,
    );
  });
});

describe("nextRailState", () => {
  it("entering rail mode expands a collapsed menu; leaving keeps the menu as it was", () => {
    assert.deepEqual(nextRailState({ rail: false, rightCollapsed: true }, "toggle-rail"), { rail: true, rightCollapsed: false });
    assert.deepEqual(nextRailState({ rail: true, rightCollapsed: false }, "toggle-rail"), { rail: false, rightCollapsed: false });
  });
  it("collapsing the menu preserves docking, and closing the chat keeps the column", () => {
    assert.deepEqual(nextRailState({ rail: true, rightCollapsed: false }, "collapse-right"), { rail: true, rightCollapsed: true });
    assert.deepEqual(nextRailState({ rail: true, rightCollapsed: false }, "assistant-closed"), { rail: true, rightCollapsed: false });
    assert.deepEqual(nextRailState({ rail: false, rightCollapsed: true }, "expand-right"), { rail: false, rightCollapsed: false });
    assert.deepEqual(nextRailState({ rail: true, rightCollapsed: false }, "expand-right"), { rail: true, rightCollapsed: false });
  });
});

describe("needsSyntheticRightControl", () => {
  it("does not create a full-height divider for a closed docked assistant without a native inspector", () => {
    assert.equal(needsSyntheticRightControl({ rail: true, rightCollapsed: false, assistantOpen: false }), false);
    assert.equal(needsSyntheticRightControl({ rail: false, rightCollapsed: false, assistantOpen: false }), false);
  });

  it("keeps the fallback for an open docked assistant or an explicitly collapsed rail", () => {
    assert.equal(needsSyntheticRightControl({ rail: true, rightCollapsed: false, assistantOpen: true }), true);
    assert.equal(needsSyntheticRightControl({ rail: false, rightCollapsed: true, assistantOpen: false }), true);
  });
});

describe("assistantReservesColumn", () => {
  const open = { rail: true, rightCollapsed: false, assistantOpen: true };
  it("makes room when the open docked assistant has no inspector column to dock into", () => {
    assert.equal(assistantReservesColumn({ ...open, nativeRight: false }), true);
  });

  it("does not shrink a pane whose own inspector column the assistant docks over", () => {
    assert.equal(assistantReservesColumn({ ...open, nativeRight: true }), false);
  });

  it("does nothing while the assistant is closed, floating, or the right menu is collapsed", () => {
    assert.equal(assistantReservesColumn({ ...open, assistantOpen: false, nativeRight: false }), false);
    assert.equal(assistantReservesColumn({ ...open, rail: false, nativeRight: false }), false);
    assert.equal(assistantReservesColumn({ ...open, rightCollapsed: true, nativeRight: false }), false);
  });

  it("reserves the 400px docked column beside nested inspectors while docking over standalone RightRail", () => {
    assert.deepEqual(assistantRailBox({ left: 1040, top: 90, height: 810 }, 1440, 900), { left: 1040, top: 90, width: 400, height: 810 });
    assert.equal(assistantReservesColumn({ ...open, nativeRight: false }), true);
    assert.equal(assistantReservesColumn({ ...open, nativeRight: true }), false);
  });
});
