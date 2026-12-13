import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { withFakeIndexedDb } from "./persistence/indexedDbFake.ts";
import {
  COLLAB_PINS_DB,
  COLLAB_PINS_STORE,
  addPinComment,
  buildClientDemoSummary,
  createCollaborationPin,
  decideCollaborationPin,
  exportPinsBundleJson,
  filterCollaborationPins,
  loadProjectPins,
  parsePinsBundleJson,
  pinCounts,
  reopenCollaborationPin,
  saveProjectPins,
} from "./collaborationPins.ts";

describe("Mid-drawing 2D/3D pin-drop & staff/client approval tags", () => {
  it("drops numbered 2D & 3D pins, threads staff/client comments, and audits Approve/Deny/Reopen decisions", () => {
    const p1 = createCollaborationPin([], {
      projectId: "job-pins-1",
      surface: "2d-plan",
      position: [4200, 1800],
      levelId: "lvl-ground",
      designRevision: 3,
      title: "Confirm 920 mm front entry door swing",
      note: "Architect to confirm clear landing width",
      category: "client-approval",
      author: "Daniel",
      assignee: "Eric",
      shareWithClient: true,
    });
    assert.equal(p1.number, 1);
    assert.equal(p1.status, "pending");
    assert.equal(p1.comments.length, 1);

    const p2 = createCollaborationPin([p1], {
      projectId: "job-pins-1",
      surface: "3d-model",
      position: [6.4, 2.8, 3.1],
      partId: "roof-main",
      title: "Check eave soffit timber lining finish",
      category: "review",
      author: "Eric",
      assignee: "Sarah",
    });
    assert.equal(p2.number, 2);

    const commented = addPinComment(p1, {
      author: "Sarah (Client)",
      role: "client",
      text: "Looks great — let's keep the 920 mm clear opening.",
    });
    assert.equal(commented.comments.length, 2);

    assert.throws(() => decideCollaborationPin(commented, { status: "approved", by: "   " }));

    const approved = decideCollaborationPin(commented, {
      status: "approved",
      by: "Sarah (Client)",
      note: "Signed off for construction",
    });
    assert.equal(approved.status, "approved");
    assert.equal(approved.decision?.by, "Sarah (Client)");
    assert.equal(approved.comments.length, 3);

    const denied = decideCollaborationPin(p2, {
      status: "denied",
      by: "Daniel",
      note: "Switch to spotted gum soffit boards",
    });
    assert.equal(denied.status, "denied");

    const counts = pinCounts([approved, denied]);
    assert.deepEqual(counts, { total: 2, pending: 0, approved: 1, denied: 1, clientDemo: 1 });
    assert.equal(filterCollaborationPins([approved, denied], "approved").length, 1);
    assert.equal(filterCollaborationPins([approved, denied], "all", true).length, 1);

    const reopened = reopenCollaborationPin(denied, "Eric");
    assert.equal(reopened.status, "pending");
    assert.equal(reopened.decision, null);

    const summary = buildClientDemoSummary("Coastal House", [approved, reopened]);
    assert.match(summary, /#1 \[APPROVED\] Confirm 920 mm front entry door swing/);
    assert.match(summary, /#2 \[PENDING\] Check eave soffit timber lining finish/);
  });

  it("exports/imports valid review bundles and rejects oversized or hostile JSON", () => {
    const p1 = createCollaborationPin([], {
      projectId: "job-a",
      surface: "2d-plan",
      position: [1200, 3400],
      title: "Move gate 400 mm north",
      category: "variation",
      author: "Daniel",
    });
    const raw = exportPinsBundleJson("job-a", "Trees Rd Fence", [p1]);
    const imported = parsePinsBundleJson(raw, "job-b");
    assert.equal(imported.length, 1);
    assert.equal(imported[0]!.projectId, "job-b");
    assert.equal(imported[0]!.title, "Move gate 400 mm north");

    assert.throws(() => parsePinsBundleJson("{not json", "job-b"));
    assert.throws(() => parsePinsBundleJson(JSON.stringify({ schema: "evil/v1", pins: [] }), "job-b"));
    assert.throws(() => parsePinsBundleJson("x".repeat(2.1 * 1024 * 1024), "job-b"));
  });

  it("persists pins in IndexedDB and guards against hostile/corrupted rows without data loss", async () => {
    await withFakeIndexedDb(async (fake) => {
      const p1 = createCollaborationPin([], {
        projectId: "job-idb-pins",
        surface: "3d-model",
        position: [1.5, 2.2, -3.1],
        title: "Verify pier footing depth",
      });
      const res = await saveProjectPins("job-idb-pins", [p1]);
      assert.equal(res.ok, true);

      const loaded = await loadProjectPins("job-idb-pins");
      assert.equal(loaded.error, null);
      assert.equal(loaded.pins.length, 1);
      assert.equal(loaded.pins[0]!.title, "Verify pier footing depth");

      fake.put(COLLAB_PINS_DB, COLLAB_PINS_STORE, "{corrupted", "job-corrupt");
      const bad = await loadProjectPins("job-corrupt");
      assert.equal(bad.pins.length, 0);
      assert.ok(bad.error);
      assert.equal(
        fake.rows(COLLAB_PINS_DB, COLLAB_PINS_STORE).find((r) => r.key === "job-corrupt")?.value,
        "{corrupted",
      );
    });
  });
});
