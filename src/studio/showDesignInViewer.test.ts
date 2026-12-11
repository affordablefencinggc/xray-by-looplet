import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { savedDesignDigest, showDesignInViewer, showDesignOffered, SHOW_DESIGN_REFUSALS, type DesignRead, type ShowDesignState } from "./showDesignInViewer.ts";
import { buildDesignedScene, sha256Hex } from "./architect/designedScene.ts";
import { demonstration } from "./architect/model.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

// R-07/R-08/R-11 (2026-10-30): a plain button shows the person's design in the 3D viewer, doing what the assistant's show_design_in_model does.
const JOB = "job-design-button";
const project = () => demonstration(JOB);
const state = (over: Partial<ShowDesignState> = {}): ShowDesignState => ({ job: { id: JOB, activeDocumentId: "plan-a" }, activePlanSha256: "a".repeat(64), pending: [], calibrationCapture: null, persistenceHydrated: true, ...over });
const ports = (read: DesignRead, live: DesignRead | null = null, states: ShowDesignState[] = [state()]) => {
  const mounted: SourceBuilding[] = []; let call = 0;
  return { mounted, ports: { getState: () => states[Math.min(call++, states.length - 1)]!, readLive: async () => live, readSaved: () => read, mount: (scene: SourceBuilding) => { mounted.push(scene); } } };
};

describe("Show my design", () => {
  it("mounts the same scene the assistant's tool builds, from the saved design when Design is not open", async () => {
    const p = project(), { mounted, ports: port } = ports({ project: p });
    const { scene, revision } = await showDesignInViewer(port);
    assert.equal(mounted.length, 1);
    assert.deepEqual(scene, buildDesignedScene(p), "buildDesignedScene, as show_design_in_model uses");
    assert.equal(revision, p.revision);
    assert.equal(scene.source.sha256, sha256Hex(`xray.designed/${p.id}/${p.revision}`));
  });
  it("reads the open Design workspace first, so unsaved live state is what is shown", async () => {
    const saved = project(), live = { ...project(), revision: saved.revision + 5 };
    const { mounted, ports: port } = ports({ project: saved }, { project: live, ready: true });
    await showDesignInViewer(port);
    assert.equal(mounted[0]!.source.sha256, sha256Hex(`xray.designed/${JOB}/${live.revision}`));
  });
  it("refuses with the tool's sentences and mounts nothing", async () => {
    const p = project();
    const cases: Array<[string, ReturnType<typeof ports>]> = [
      [SHOW_DESIGN_REFUSALS.notReady, ports({ project: p }, null, [state({ persistenceHydrated: false })])],
      [SHOW_DESIGN_REFUSALS.pendingTrace, ports({ project: p }, null, [state({ pending: [{ x: 1, y: 2 }] })])],
      [SHOW_DESIGN_REFUSALS.pendingTrace, ports({ project: p }, null, [state({ calibrationCapture: { points: [{}] } })])],
      [SHOW_DESIGN_REFUSALS.recovery, ports({ project: p, blocked: true, error: null })],
      ["Saved design could not be restored.", ports({ project: p, blocked: true, error: "Saved design could not be restored." })],
      [SHOW_DESIGN_REFUSALS.pendingDraft, ports({ project: p }, { project: p, pendingDraft: true })],
      [SHOW_DESIGN_REFUSALS.otherProject, ports({ project: { ...p, id: "job-other" } })],
      [SHOW_DESIGN_REFUSALS.drawingChanged, ports({ project: p }, null, [state(), state({ activePlanSha256: "b".repeat(64) })])],
    ];
    for (const [message, { mounted, ports: port }] of cases) {
      await assert.rejects(showDesignInViewer(port), (error: Error) => error.message === message, message);
      assert.equal(mounted.length, 0, message);
    }
    const empty = { ...p, walls: [], slabs: [], roofs: [] };
    await assert.rejects(showDesignInViewer(ports({ project: empty }).ports), /no walls, slabs or roofs to show in Model yet/);
  });
  it("the button is offered only while there is a design the viewer does not already show", () => {
    const p = project(), digest = savedDesignDigest({ project: p });
    assert.equal(digest, sha256Hex(`xray.designed/${p.id}/${p.revision}`));
    assert.equal(savedDesignDigest({ project: { ...p, walls: [], slabs: [], roofs: [] } }), null, "nothing drawn");
    assert.equal(savedDesignDigest({ project: p, blocked: true }), null, "a design being recovered");
    assert.equal(showDesignOffered(digest, null), true, "no design shown yet");
    assert.equal(showDesignOffered(digest, digest), false, "that revision is already shown");
    assert.equal(showDesignOffered(digest, "f".repeat(64)), true, "an earlier revision is shown: offer the latest");
    assert.equal(showDesignOffered(null, null), false);
  });
  it("the sentences are the assistant tool's, and the viewer renders the button in its model source row", () => {
    const tool = readFileSync(new URL("./assistant/appTools.ts", import.meta.url), "utf8");
    for (const sentence of [SHOW_DESIGN_REFUSALS.pendingTrace, SHOW_DESIGN_REFUSALS.recovery, SHOW_DESIGN_REFUSALS.pendingDraft, SHOW_DESIGN_REFUSALS.otherProject, SHOW_DESIGN_REFUSALS.drawingChanged])
      assert.ok(tool.includes(sentence), sentence);
    const viewer = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
    assert.match(viewer, /\{binary && \(!canBuildFromActiveDrawing \|\| catalog \|\| boundDesign \|\| designOffered\) && <AdjustableTopRow id="model-source-selection"/);
    // #256: showing the design also clears an explicit demo choice made from the viewer's own list.
    assert.match(viewer, /<ShowDesignButton savedDigest=\{savedDesign\} boundDesignDigest=\{boundDesignDigest\} onShown=\{\(sha\) => showAuthoredDesign\(sha\)\} \/>/);
    const button = readFileSync(new URL("./ShowDesignButton.tsx", import.meta.url), "utf8");
    assert.match(button, /data-testid="show-design-in-viewer"/);
    assert.match(button, /mount: \(scene\) => useStudio\.getState\(\)\.setDesignedBuilding\(scene\)/);
  });
});
