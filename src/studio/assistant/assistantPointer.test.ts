import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  ASSISTANT_POINTER_STORAGE_KEY,
  clampPointerPosition,
  extractToolWaypoints,
  readPointerVisibility,
  resolvePointerAction,
  useAssistantPointer,
  workflowTabForPane,
  writePointerVisibility,
} from "./assistantPointer.ts";

describe("Live Assistant on-screen mouse pointer", () => {
  beforeEach(() => {
    useAssistantPointer.getState().reset();
    useAssistantPointer.getState().setVisible(true);
  });

  it("defaults visibility to ON and persists explicit hide/show choices", () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    assert.equal(readPointerVisibility(fakeStorage), true);
    writePointerVisibility(false, fakeStorage);
    assert.equal(store.get(ASSISTANT_POINTER_STORAGE_KEY), "false");
    assert.equal(readPointerVisibility(fakeStorage), false);
    writePointerVisibility(true, fakeStorage);
    assert.equal(readPointerVisibility(fakeStorage), true);

    // Hostile/corrupted bytes or throwing storage never throw and default cleanly to true
    const hostile = { getItem: () => "{bad-json\0\uFFFD", setItem: () => { throw new Error("QuotaExceeded"); } };
    assert.equal(readPointerVisibility(hostile), true);
    assert.doesNotThrow(() => writePointerVisibility(false, hostile));
  });

  it("maps workspace navigation, 2D design, 3D viewer, takeoff, and web search to real targets", () => {
    const nav = resolvePointerAction("navigate_workspace", { pane: "sketch" });
    assert.equal(nav.target, "nav-tab");
    assert.equal(nav.targetPane, "sketch");
    assert.equal(nav.label, "Opening Design");
    assert.equal(workflowTabForPane("sketch"), "Design");
    assert.equal(workflowTabForPane("model"), "Visualise");

    const draw = resolvePointerAction("draw_architect_elements", {
      operations: [
        { kind: "wall", x1Mm: 0, y1Mm: 0, x2Mm: 10000, y2Mm: 0 },
        { kind: "wall", x1Mm: 10000, y1Mm: 0, x2Mm: 10000, y2Mm: 8000 },
      ],
    });
    assert.equal(draw.target, "design-2d");
    assert.equal(draw.label, "Drawing 2 elements");
    assert.ok(draw.waypoints.length >= 2);
    for (const pt of draw.waypoints) {
      assert.ok(pt.x >= 0.16 && pt.x <= 0.84, `normalized x out of bounds: ${pt.x}`);
      assert.ok(pt.y >= 0.16 && pt.y <= 0.84, `normalized y out of bounds: ${pt.y}`);
    }

    const view3d = resolvePointerAction("show_design_in_model");
    assert.equal(view3d.target, "viewer-3d");
    assert.equal(view3d.label, "Showing design in 3D");

    const search = resolvePointerAction("web_search", { query: "Gold Coast apartment amenities" });
    assert.equal(search.target, "workspace");
    assert.match(search.label, /^Searching: Gold Coast/);
    assert.ok(!search.label.includes("web_search"));
  });

  it("extracts normalized waypoints from PDF regions and ignores malformed args safely", () => {
    const pts = extractToolWaypoints({ region: [0.1, 0.2, 0.8, 0.7] });
    assert.equal(pts.length, 4);
    assert.deepEqual(pts[0], { x: 0.1, y: 0.2 });
    assert.deepEqual(pts[3], { x: 0.45, y: 0.45 });
    assert.deepEqual(extractToolWaypoints({ operations: [null, "bad", { x1: NaN }] }), []);
  });

  it("clamps cursor inside viewport and flips tag near right/bottom edges", () => {
    const normal = clampPointerPosition(320, 240, 1440, 900);
    assert.deepEqual(normal, { x: 320, y: 240, flipX: false, flipY: false });

    const edge = clampPointerPosition(1600, 980, 1440, 900);
    assert.equal(edge.x, 1418);
    assert.equal(edge.y, 878);
    assert.equal(edge.flipX, true);
    assert.equal(edge.flipY, true);

    const phone = clampPointerPosition(-40, -10, 390, 844);
    assert.equal(phone.x, 16);
    assert.equal(phone.y, 16);
    assert.equal(phone.flipX, false);
  });

  it("tracks live turn start, tool start/end, hide toggle, and immediate stop", () => {
    const api = useAssistantPointer.getState();
    assert.equal(useAssistantPointer.getState().active, false);

    api.startTurn("ChatGPT");
    let s = useAssistantPointer.getState();
    assert.equal(s.active, true);
    assert.equal(s.phase, "thinking");
    assert.equal(s.providerLabel, "ChatGPT");

    const clicksBefore = s.clickNonce;
    api.notifyToolStart("draw_architect_elements", {
      operations: [{ kind: "wall", x1Mm: 0, y1Mm: 0, x2Mm: 6000, y2Mm: 0 }],
    });
    s = useAssistantPointer.getState();
    assert.equal(s.phase, "tool");
    assert.equal(s.target, "design-2d");
    assert.equal(s.label, "Drawing 1 element");
    assert.ok(s.clickNonce > clicksBefore);

    // User hides the mouse mid-turn without interrupting assistant state
    api.toggleVisible();
    assert.equal(useAssistantPointer.getState().visible, false);
    assert.equal(useAssistantPointer.getState().active, true);

    // User shows the mouse again
    api.toggleVisible();
    assert.equal(useAssistantPointer.getState().visible, true);

    api.notifyToolEnd("draw_architect_elements", false);
    assert.equal(useAssistantPointer.getState().phase, "thinking");

    // Stopping hides immediately without waiting for settle delay
    api.finishTurn(true);
    s = useAssistantPointer.getState();
    assert.equal(s.active, false);
    assert.equal(s.phase, "idle");
  });
});
