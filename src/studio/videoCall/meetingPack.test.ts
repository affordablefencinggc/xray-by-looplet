import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import {
  DEFAULT_LOOPLT_VIDEO_ORIGINS,
  LOOPLT_VIDEO_HANDOFF_SCHEMA,
  MAX_ATTACHMENT_BYTES,
  MAX_PACK_ITEMS,
  MEETING_PACK_SCHEMA,
  buildLoopletVideoLaunchUrl,
  buildMeetingInviteMessage,
  buildMeetingPackZip,
  createDefaultMeetingPack,
  isAllowedLoopletVideoEndpoint,
  normalizeLoopletEndpoint,
  parseInviteeList,
  sanitizePackFileName,
  toLoopletVideoCallPayload,
} from "./meetingPackContract.ts";
import {
  __resetMeetingPackStoreForTests,
  addMeetingPackItem,
  clearMeetingPackItems,
  getMeetingPack,
  getMeetingPackBinary,
  moveMeetingPackItem,
  publishLoopletVideoHandoff,
  removeMeetingPackItem,
  updateMeetingPackItem,
  updateMeetingPackMeta,
} from "./meetingPackStore.ts";

describe("X-Ray Video Call & Meeting Pack contract", () => {
  beforeEach(() => {
    __resetMeetingPackStoreForTests();
  });

  it("parses, deduplicates, and flags invalid invitee emails cleanly", () => {
    const parsed = parseInviteeList(
      "Sarah <Sarah@Example.com>, daniel@looplet.com.au; sarah@example.com\nnot-an-email\nClient <client@site.com.au>",
    );
    assert.deepEqual(parsed.valid, [
      "sarah@example.com",
      "daniel@looplet.com.au",
      "client@site.com.au",
    ]);
    assert.deepEqual(parsed.invalid, ["not-an-email"]);
    assert.equal(parsed.duplicatesDropped, 1);
  });

  it("validates allowed Looplet Video Studio endpoints and rejects unsafe protocols", () => {
    assert.equal(isAllowedLoopletVideoEndpoint("https://app.looplet.com.au/video"), true);
    assert.equal(isAllowedLoopletVideoEndpoint("http://localhost:17834/video"), true);
    assert.equal(isAllowedLoopletVideoEndpoint("http://127.0.0.1:5173/video"), true);
    assert.equal(isAllowedLoopletVideoEndpoint("http://evil.example.com/video"), false);
    assert.equal(isAllowedLoopletVideoEndpoint("javascript:alert(1)"), false);
    assert.equal(isAllowedLoopletVideoEndpoint("file:///C:/Windows/win.ini"), false);
    assert.equal(
      normalizeLoopletEndpoint("javascript:alert(1)"),
      DEFAULT_LOOPLT_VIDEO_ORIGINS[0].url,
    );
  });

  it("sanitizes pack attachment filenames against path traversal and odd characters", () => {
    assert.equal(sanitizePackFileName("../../secret plan (v2).pdf"), "secret-plan-v2-.pdf");
    assert.equal(sanitizePackFileName(".hidden"), "file.hidden");
    assert.equal(sanitizePackFileName("   ", ".png"), "attachment.png");
  });

  it("manages per-project pack items, ordering, visibility, and enforces attachment size & count caps", () => {
    const projectId = "proj-video-test-1";
    const initial = getMeetingPack(projectId, "11 Nangana St");
    assert.equal(initial.schema, MEETING_PACK_SCHEMA);
    assert.match(initial.title, /11 Nangana St/);

    const pdfBytes = new TextEncoder().encode("%PDF-1.4 mock plan");
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 9, 8, 7]);

    const r1 = addMeetingPackItem(projectId, "11 Nangana St", {
      kind: "document",
      source: "source-plan",
      title: "Ground Floor Plan",
      fileName: "DD200-ground.pdf",
      mimeType: "application/pdf",
      bytes: pdfBytes,
      visibility: "everyone",
      talkingPoint: "Check kitchen island clearances",
    });
    assert.equal(r1.ok, true);

    const r2 = addMeetingPackItem(projectId, "11 Nangana St", {
      kind: "render",
      source: "lighting-batch",
      title: "Golden Hour Hero",
      fileName: "golden.png",
      mimeType: "image/png",
      bytes: pngBytes,
      visibility: "everyone",
      preset: "golden",
    });
    assert.equal(r2.ok, true);

    const r3 = addMeetingPackItem(projectId, "11 Nangana St", {
      kind: "walkthrough",
      source: "walkthrough-recording",
      title: "5s Orbit Demo",
      fileName: "orbit.webm",
      mimeType: "video/webm",
      bytes: webmBytes,
      durationSec: 5,
      visibility: "host",
    });
    assert.equal(r3.ok, true);

    if (!r1.ok || !r2.ok || !r3.ok) throw new Error("unexpected failure");

    // Reorder: move item 3 up twice -> index 0
    moveMeetingPackItem(projectId, "11 Nangana St", r3.item.id, "up");
    const reordered = moveMeetingPackItem(projectId, "11 Nangana St", r3.item.id, "up");
    assert.equal(reordered.items[0]!.id, r3.item.id);
    assert.equal(reordered.items[0]!.order, 0);
    assert.equal(reordered.items[1]!.order, 1);

    // Toggle visibility
    const updated = updateMeetingPackItem(projectId, "11 Nangana St", r3.item.id, {
      visibility: "everyone",
      talkingPoint: "Smooth pre-rendered orbit",
    });
    assert.equal(updated.items[0]!.visibility, "everyone");
    assert.equal(updated.items[0]!.talkingPoint, "Smooth pre-rendered orbit");

    // Oversize check
    const tooBig = addMeetingPackItem(projectId, "11 Nangana St", {
      kind: "document",
      source: "uploaded-file",
      title: "Huge File",
      fileName: "huge.pdf",
      mimeType: "application/pdf",
      bytes: new Uint8Array(MAX_ATTACHMENT_BYTES + 1),
    });
    assert.equal(tooBig.ok, false);

    // Remove item cleans binary store
    removeMeetingPackItem(projectId, "11 Nangana St", r2.item.id);
    assert.equal(getMeetingPackBinary(r2.item.id), null);
    assert.ok(getMeetingPackBinary(r1.item.id));

    // Max items cap
    for (let i = 0; i < MAX_PACK_ITEMS; i += 1) {
      addMeetingPackItem(projectId, "11 Nangana St", {
        kind: "link",
        source: "external-link",
        title: `Link ${i}`,
        fileName: "link.url",
        mimeType: "text/uri-list",
        externalUrl: `https://example.com/${i}`,
      });
    }
    const overflow = addMeetingPackItem(projectId, "11 Nangana St", {
      kind: "link",
      source: "external-link",
      title: "Overflow",
      fileName: "overflow.url",
      mimeType: "text/uri-list",
      externalUrl: "https://example.com/overflow",
    });
    assert.equal(overflow.ok, false);

    clearMeetingPackItems(projectId, "11 Nangana St");
    assert.equal(getMeetingPack(projectId, "11 Nangana St").items.length, 0);
  });

  it("maps cleanly to Looplet video_call_items contract, builds launch URL, invite text, and verifiable ZIP archive", () => {
    const projectId = "proj-zip-verify";
    updateMeetingPackMeta(projectId, "Tugun Residence", {
      mode: "schedule",
      scheduledAt: "2026-12-23T10:00",
      durationMinutes: 45,
      inviteesRaw: "client@tugun.com.au, architect@studio.com.au",
      loopletEndpoint: "http://localhost:17834/video",
      rules: { waitForHost: true, mutedOnEntry: true, museEnabled: true },
    });

    const docBytes = new TextEncoder().encode("Type,Label,Value\narea,Floor,142.5");
    const renderBytes = new Uint8Array([137, 80, 78, 71, 42, 43, 44]);

    const docRes = addMeetingPackItem(projectId, "Tugun Residence", {
      kind: "document",
      source: "takeoff-summary",
      title: "Takeoff Summary",
      fileName: "takeoff.csv",
      mimeType: "text/csv",
      bytes: docBytes,
      visibility: "everyone",
      talkingPoint: "Confirm 142.5 m2 floor area",
    });
    const renderRes = addMeetingPackItem(projectId, "Tugun Residence", {
      kind: "render",
      source: "live-3d-capture",
      title: "North Elevation 3D",
      fileName: "north-elevation.png",
      mimeType: "image/png",
      bytes: renderBytes,
      visibility: "host",
    });
    assert.equal(docRes.ok, true);
    assert.equal(renderRes.ok, true);

    const pack = getMeetingPack(projectId, "Tugun Residence");
    const payload = publishLoopletVideoHandoff(pack);
    assert.equal(payload.schema, LOOPLT_VIDEO_HANDOFF_SCHEMA);
    assert.equal(payload.session.mode, "schedule");
    assert.equal(payload.session.scheduled_at, "2026-12-23T10:00");
    assert.equal(payload.session.duration_minutes, 45);
    assert.deepEqual(payload.session.invitees, ["client@tugun.com.au", "architect@studio.com.au"]);
    assert.equal(payload.video_call_items.length, 2);
    assert.equal(payload.video_call_items[0]!.kind, "file");
    assert.equal(payload.video_call_items[0]!.visibility, "everyone");
    assert.equal(payload.video_call_items[1]!.kind, "image");
    assert.equal(payload.video_call_items[1]!.visibility, "host");

    const launchUrl = new URL(buildLoopletVideoLaunchUrl(pack));
    assert.equal(launchUrl.origin, "http://localhost:17834");
    assert.equal(launchUrl.pathname, "/video");
    assert.equal(launchUrl.searchParams.get("source"), "xray");
    assert.equal(launchUrl.searchParams.get("mode"), "schedule");
    assert.equal(launchUrl.searchParams.get("items"), "2");

    const inviteText = buildMeetingInviteMessage(pack);
    assert.match(inviteText, /Takeoff Summary/);
    // Host-only items must NOT leak into client invite message
    assert.doesNotMatch(inviteText, /North Elevation 3D/);

    // Verify real ZIP round-trip via fflate unzipSync
    const { bytes, fileName, includedFiles } = buildMeetingPackZip(pack, getMeetingPackBinary);
    assert.match(fileName, /Tugun-Residence-video-meeting-pack\.zip$/);
    assert.equal(includedFiles.length, 5);
    const unzipped = unzipSync(bytes);
    assert.ok(unzipped["manifest.json"]);
    assert.ok(unzipped["looplet-video-call.json"]);
    assert.ok(unzipped["agenda.txt"]);
    assert.ok(unzipped["assets/01-takeoff.csv"]);
    assert.ok(unzipped["assets/02-north-elevation.png"]);

    const parsedHandoff = JSON.parse(strFromU8(unzipped["looplet-video-call.json"]!));
    assert.equal(parsedHandoff.packId, pack.packId);
    assert.equal(strFromU8(unzipped["assets/01-takeoff.csv"]!), "Type,Label,Value\narea,Floor,142.5");
  });

  it("creates clean default pack for blank project names", () => {
    const pack = createDefaultMeetingPack("p1", "   ");
    assert.equal(pack.projectName, "Untitled X-Ray Project");
    assert.equal(pack.topics.length, 3);
  });
});
