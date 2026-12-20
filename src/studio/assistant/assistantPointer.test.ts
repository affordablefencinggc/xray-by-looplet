import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { emptyProject, newWall } from "../architect/model.ts";
import {
  ASSISTANT_POINTER_STORAGE_KEY,
  buildDraftingScript,
  buildFormPreMountPlan,
  buildFormStepsForTool,
  clampPointerPosition,
  extractToolWaypoints,
  filterProjectForDrafting,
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

  it("builds an ordered, exact-world-coordinate drafting script for walls, slab, door, window, and room", () => {
    const proj = emptyProject("job-draft-script");
    const lvl = proj.levels[0]!.id;
    const w1 = { ...newWall(proj, lvl, [0, 0], [6000, 0]), id: "w-north" };
    const w2 = { ...newWall(proj, lvl, [6000, 0], [6000, 4000]), id: "w-east" };
    const w3 = { ...newWall(proj, lvl, [0, 4000], [0, 0]), id: "w-west" };
    const w4 = { ...newWall(proj, lvl, [6000, 4000], [0, 4000]), id: "w-south" };
    // Intentionally push out of perimeter order to verify chaining.
    proj.walls.push(w1, w3, w4, w2);
    proj.slabs.push({
      id: "slab-1",
      revision: 1,
      levelId: lvl,
      name: "Ground slab",
      points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]],
      thickness: 150,
      offset: 0,
      material: "Concrete",
    });
    proj.openings.push(
      {
        id: "win-1",
        revision: 1,
        wallId: "w-north",
        tag: "W01",
        kind: "window",
        offset: 2000,
        width: 1800,
        height: 1200,
        sill: 900,
        hinge: "left",
        swing: "in",
      },
      {
        id: "door-1",
        revision: 1,
        wallId: "w-south",
        tag: "D01",
        kind: "door",
        offset: 1000,
        width: 900,
        height: 2100,
        sill: 0,
        hinge: "left",
        swing: "in",
      },
    );
    proj.roomTags.push({
      id: "room-1",
      revision: 1,
      levelId: lvl,
      name: "Studio",
      point: [3000, 2000],
    });

    const script = buildDraftingScript(
      proj,
      ["w-north", "w-east", "w-south", "w-west", "slab-1", "win-1", "door-1", "room-1"],
      lvl,
    );
    assert.equal(script.levelId, lvl);
    assert.equal(script.steps.length, 8);
    assert.equal(script.tailIds.length, 0);

    // Order: 4 chained walls -> slab -> door -> window -> room
    assert.deepEqual(
      script.steps.map((s) => s.tool),
      ["wall", "wall", "wall", "wall", "slab", "door", "window", "room"],
    );

    // Wall chaining starts at w-north (0,0)->(6000,0), then w-east (6000,0)->(6000,4000), then w-south (6000,4000)->(0,4000), then w-west (0,4000)->(0,0)
    assert.equal(script.steps[0]!.entityId, "w-north");
    assert.equal(script.steps[1]!.entityId, "w-east");
    assert.equal(script.steps[2]!.entityId, "w-south");
    assert.equal(script.steps[3]!.entityId, "w-west");

    // Door exact midpoint along w-south (from [6000,4000] to [0,4000], offset 1000 + width/2 450 = 1450 mm from a => x = 6000 - 1450 = 4550, y = 4000)
    const doorStep = script.steps[5]!;
    assert.equal(doorStep.kind, "point");
    if (doorStep.kind === "point") {
      assert.equal(Math.round(doorStep.at[0]), 4550);
      assert.equal(Math.round(doorStep.at[1]), 4000);
    }

    // Window exact midpoint along w-north (from [0,0] to [6000,0], offset 2000 + width/2 900 = 2900 mm => x = 2900, y = 0)
    const winStep = script.steps[6]!;
    assert.equal(winStep.kind, "point");
    if (winStep.kind === "point") {
      assert.equal(Math.round(winStep.at[0]), 2900);
      assert.equal(Math.round(winStep.at[1]), 0);
    }

    const roomStep = script.steps[7]!;
    assert.equal(roomStep.kind, "point");
    if (roomStep.kind === "point") {
      assert.deepEqual(roomStep.at, [3000, 2000]);
    }
  });

  it("caps animated steps for huge builds and puts overflow IDs into tailIds so playback never stalls", () => {
    const proj = emptyProject("job-large-script");
    const lvl = proj.levels[0]!.id;
    const ids: string[] = [];
    for (let i = 0; i < 45; i += 1) {
      const id = `w-${i}`;
      proj.walls.push({ ...newWall(proj, lvl, [i * 500, 0], [i * 500, 3000]), id });
      ids.push(id);
    }
    const script = buildDraftingScript(proj, ids, lvl);
    assert.equal(script.steps.length, 32);
    assert.equal(script.tailIds.length, 13);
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
    assert.equal(s.drafting, null);
  });

  it("infers real toolbar button pre-click targets and rich finish labels for edits, and resolves async choreography instantly in Node", async () => {
    const api = useAssistantPointer.getState();
    api.startTurn("ChatGPT");
    await api.choreographToolPreAction("edit_architect_elements", {
      operations: [{ kind: "set-opening", id: "win-1", glassStyle: "coastal-smoked", frameFinish: "monument-black" }],
    });
    assert.equal(useAssistantPointer.getState().phase, "tool");
    assert.equal(useAssistantPointer.getState().preClickTool, "window");

    await api.choreographToolPostAction("edit_architect_elements", false);
    assert.equal(useAssistantPointer.getState().phase, "thinking");
    assert.equal(useAssistantPointer.getState().preClickTool, null);

    const proj = emptyProject("job-edit-label");
    const lvl = proj.levels[0]!.id;
    proj.walls.push({ ...newWall(proj, lvl, [0, 0], [6000, 0]), id: "w-1", bulgeMm: 850 });
    proj.openings.push({
      id: "win-1",
      revision: 1,
      wallId: "w-1",
      tag: "W-LA",
      kind: "window",
      offset: 1200,
      width: 2400,
      height: 1800,
      sill: 600,
      hinge: "left",
      swing: "in",
      glassStyle: "coastal-smoked",
      frameFinish: "monument-black",
      privacyScreen: "vertical-black-battens",
    });

    const editScript = buildDraftingScript(proj, ["w-1", "win-1"], lvl, "edit");
    assert.equal(editScript.mode, "edit");
    assert.equal(editScript.steps.length, 2);
    assert.match(editScript.steps[0]!.label, /Edit Wall · Arc 850 mm/);
    assert.match(editScript.steps[1]!.label, /Window W-LA · Coastal Smoked Low-E · Monument Black/);
  });

  it("avoids 60fps setState-inside-useEffect loops in AssistantPointerOverlay", () => {
    const src = readFileSync(resolve(import.meta.dirname, "AssistantPointerOverlay.tsx"), "utf8");
    assert.doesNotMatch(src, /setCoords\(/);
    assert.doesNotMatch(src, /setViewportWidth\(/);
    assert.match(src, /samePointerHalo/);
    assert.match(src, /samePointerCoords/);
  });

  it("orders multi-storey drafting scripts by elevation and filters 3D project geometry progressively", () => {
    const proj = emptyProject("job-multi-storey");
    const groundId = proj.levels[0]!.id;
    const upperId = "lvl-upper";
    proj.levels.push({ id: upperId, name: "Level 1", elevation: 3000, height: 2700 });
    proj.walls.push(
      { ...newWall(proj, upperId, [0, 0], [5000, 0]), id: "w-upper" },
      { ...newWall(proj, groundId, [0, 0], [5000, 0]), id: "w-ground" },
    );
    proj.openings.push({
      id: "d-ground",
      revision: 1,
      wallId: "w-ground",
      tag: "D1",
      kind: "door",
      offset: 2000,
      width: 900,
      height: 2100,
      sill: 0,
      hinge: "left",
      swing: "in",
    });

    const script = buildDraftingScript(proj, ["w-upper", "w-ground", "d-ground"], upperId, "draw");
    assert.equal(script.levelId, groundId);
    assert.deepEqual(
      script.steps.map((s) => `${s.levelId}:${s.entityId}`),
      [`${groundId}:w-ground`, `${groundId}:d-ground`, `${upperId}:w-upper`],
    );

    const hiddenAll = new Set(["w-ground", "d-ground", "w-upper"]);
    const filtered0 = filterProjectForDrafting(proj, hiddenAll);
    assert.equal(filtered0.walls.length, 0);
    assert.equal(filtered0.openings.length, 0);
    // Original committed project is never mutated
    assert.equal(proj.walls.length, 2);

    const filtered1 = filterProjectForDrafting(proj, new Set(["d-ground", "w-upper"]));
    assert.deepEqual(filtered1.walls.map((w) => w.id), ["w-ground"]);
    assert.equal(filtered1.openings.length, 0);

    // Empty hidden set returns exact reference unchanged
    assert.equal(filterProjectForDrafting(proj, new Set()), proj);
  });

  it("choreographs field-by-field AI mouse form filling across calibration, pricing, checks, renders and backups", () => {
    const calSteps = buildFormStepsForTool("calibrate_source_sheet", { knownDistance: 20.3, unit: "m" });
    assert.equal(calSteps.length, 3);
    assert.deepEqual(
      calSteps.map((s) => s.kind),
      ["type", "select", "submit"],
    );
    assert.match(calSteps[0]!.label, /20\.3/);

    const priceSteps = buildFormStepsForTool("import_price_book", { supplier: "Bunnings Trade GC" });
    assert.equal(priceSteps.length, 3);
    assert.equal(priceSteps[0]!.kind, "type");
    assert.equal(priceSteps[2]!.kind, "submit");

    const backupSteps = buildFormStepsForTool("capture_project_backup", { label: "Lot 412 Rev 1" });
    assert.equal(backupSteps.length, 2);
    assert.equal(backupSteps[0]!.kind, "type");
    assert.equal(backupSteps[1]!.kind, "submit");

    // Non-form tools return empty list
    assert.deepEqual(buildFormStepsForTool("read_project_context"), []);

    // Imperative focusFormField + clearFormAction + cleanup on hide/finish
    const api = useAssistantPointer.getState();
    api.startTurn("ChatGPT");
    api.focusFormField({
      selector: 'input[aria-label="Quote from"]',
      kind: "type",
      label: "Typing business: Coastal Build QLD",
      valuePreview: "Coastal Build QLD",
    }, 0, 4);

    let st = useAssistantPointer.getState();
    assert.equal(st.active, true);
    assert.equal(st.phase, "tool");
    assert.equal(st.formAction?.kind, "type");
    assert.equal(st.formAction?.typing, true);
    assert.equal(st.formAction?.selector, 'input[aria-label="Quote from"]');
    assert.equal(st.formAction?.totalSteps, 4);

    api.clearFormAction();
    assert.equal(useAssistantPointer.getState().formAction, null);

    // Hiding the pointer clears active form focus cleanly
    api.focusFormField({ selector: 'button.primary', kind: "submit", label: "Saving quote" });
    assert.ok(useAssistantPointer.getState().formAction);
    api.setVisible(false);
    assert.equal(useAssistantPointer.getState().formAction, null);

    // Overlay contract: renders form-field halo and data attributes without setCoords loops
    const overlaySrc = readFileSync(resolve(import.meta.dirname, "AssistantPointerOverlay.tsx"), "utf8");
    assert.match(overlaySrc, /is-form-field/);
    assert.match(overlaySrc, /is-typing/);
    assert.match(overlaySrc, /data-form-kind/);
    assert.match(overlaySrc, /data-form-typing/);
    assert.doesNotMatch(overlaySrc, /setCoords\(/);
  });

  it("pre-mount plans guarantee the AI mouse opens target pane, sub-tabs and disclosures before form filling from any screen", () => {
    const survey = buildFormPreMountPlan("update_site_survey");
    assert.deepEqual(survey?.pane, "sketch");
    assert.deepEqual(survey?.subTabLabels, ["Architectural workspace", "Site & survey"]);

    const bcf = buildFormPreMountPlan("create_bcf_issue");
    assert.deepEqual(bcf?.pane, "sketch");
    assert.deepEqual(bcf?.subTabLabels, ["Architectural workspace", "BCF issues"]);

    const price = buildFormPreMountPlan("add_priced_line");
    assert.deepEqual(price?.pane, "cost");
    assert.deepEqual(price?.subTabLabels, ["Priced worksheet"]);
    assert.equal(price?.openDetailsSelector, "details.price-typed-details");

    const scope = buildFormPreMountPlan("update_scope_checklist");
    assert.deepEqual(scope?.pane, "review");

    const mem = buildFormPreMountPlan("add_project_memory_note");
    assert.equal(mem?.openDetailsSelector, "details.memory-card");

    assert.equal(buildFormPreMountPlan("read_project_context"), null);

    // Verify translucent CAD scope reticle, NO floating cursor pill, NO floating black dock,
    // and chrome-pulsing active step + mini GPT running-legs mascot in ConversationView.tsx
    const overlaySrc = readFileSync(resolve(import.meta.dirname, "AssistantPointerOverlay.tsx"), "utf8");
    const convoSrc = readFileSync(resolve(import.meta.dirname, "ConversationView.tsx"), "utf8");
    assert.match(overlaySrc, /assistant-pointer-crosshair/);
    assert.match(overlaySrc, /is-active-scope/);
    assert.doesNotMatch(overlaySrc, /assistant-pointer-dock/);
    assert.doesNotMatch(overlaySrc, /assistant-pointer-feed-list/);
    assert.doesNotMatch(overlaySrc, /assistant-pointer-tag/);
    assert.match(convoSrc, /GptRunnerIcon/);
    assert.match(convoSrc, /ModelRunnerIcon/);
    assert.match(convoSrc, /is-provider-\$\{family\}/);
    assert.match(convoSrc, /data-runner-provider=\{provider\}/);
    assert.match(convoSrc, /family === 'claude'/);
    assert.match(convoSrc, /family === 'gemini'/);
    assert.match(convoSrc, /family === 'minimax'/);
    assert.match(convoSrc, /family === 'chatgpt'/);
    assert.match(convoSrc, /is-chrome-active/);

    const api = useAssistantPointer.getState();
    api.startTurn("ChatGPT");
    for (let i = 0; i < 10; i++) {
      api.notifyToolStart(i % 2 === 0 ? "update_site_survey" : "draw_architect_elements", { lotPlan: `Step ${i}` });
    }
    const feed = useAssistantPointer.getState().actionFeed;
    assert.equal(feed.length, 10, "Unified dock grows taller up to 12 items when multiple actions happen");
    assert.equal(feed[0]?.status, "done");
    assert.equal(feed[9]?.status, "active");
  });
});
