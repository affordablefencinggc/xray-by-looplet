import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { demonstration, validateProject, type ArchitectProject } from "./model.ts";
import { createDefaultJob } from "../domain.ts";
import { inspectPlanBytes } from "../documents.ts";
import {
  BACKUP_FORMAT,
  BACKUP_LEGACY_FORMAT,
  BACKUP_PREVIOUS_FORMAT,
  BACKUP_PREVIOUS_V2_FORMAT,
  backupContents,
  captureProjectBackup,
  emptyBackupRecords,
  parseProjectBackup,
  validateProjectBackup,
  type BackupCapturePort,
} from "../projectBackup.ts";
import { createProjectArchive, parseProjectArchive } from "../persistence/projectArchive.ts";
import { assessBackupRestore, type BackupRestoreReadPorts } from "../backupRestorePreflight.ts";
import { planRestoreMutations, validateRestorePlan } from "../workspaceRestorePlan.ts";
import { executeWorkspaceRestore, type RestoreOperation, type RestorePorts } from "../workspaceRestore.ts";
import { FENCING_JOB_STORAGE_KEY } from "../persistence.ts";
import { architectKey } from "./persistence.ts";
import {
  PRESENT_SCENES_SCHEMA,
  createPresentScene,
  validateBackedUpPresentScenes,
} from "../presentMode.ts";
import {
  COLLAB_PINS_SCHEMA,
  addPinComment,
  createCollaborationPin,
  decideCollaborationPin,
  validateBackedUpCollaborationPins,
} from "../collaborationPins.ts";
import { emptyPriceBookLibrary, priceBookKey } from "../pricing/priceBooks.ts";

/**
 * Builds a rich multi-element ArchitectProject exercising EVERY element family required by
 * Fabel's Architect Track Phase 1 VERIFY gate:
 * - straight walls + curved wall (`bulgeMm`)
 * - doors & windows
 * - concrete slab + `timber-deck` slab
 * - pitched roof + skylight
 * - stair, columns, beams, balustrades
 * - servicePoints (downpipe, meter-box, nbn)
 * - footings (`pier-footing`, `edge-beam`) & roof trusses
 */
function buildFullElementDesign(projectId: string): ArchitectProject {
  const base = demonstration(projectId);
  const levelId = base.levels[0]!.id;
  const wall0 = base.walls[0]!;
  const roof0 = base.roofs[0]!;

  const enriched: ArchitectProject = {
    ...base,
    name: "Coastal Modern Parity Residence",
    revision: base.revision + 3,
    walls: [
      { ...wall0, bulgeMm: -1800 },
      ...base.walls.slice(1),
    ],
    slabs: [
      ...base.slabs,
      {
        id: "slab-deck-1",
        revision: 1,
        levelId,
        name: "North merbau timber deck",
        points: [
          [0, -3200],
          [6400, -3200],
          [6400, 0],
          [0, 0],
        ],
        thickness: 140,
        offset: -40,
        material: "Merbau 90x19 hardwood decking",
        slabType: "timber-deck",
        deckBoardWidthMm: 90,
        deckBoardThicknessMm: 19,
        deckBoardGapMm: 4,
        joistDirectionDeg: 0,
      },
    ],
    skylights: [
      {
        id: "sky-1",
        revision: 1,
        levelId,
        roofId: roof0.id,
        tag: "SK01",
        kind: "skylight-pitched",
        center: [4200, 3100],
        width: 1140,
        length: 1400,
        angleDeg: 0,
        operable: true,
      },
    ],
    stairs: [
      {
        id: "stair-1",
        revision: 1,
        levelId,
        name: "Main timber stair",
        layout: "L",
        stairKind: "fire-isolated",
        fireRating: "120/120/120",
        enclosureWallThicknessMm: 200,
        doorSide: "south",
        origin: [1800, 2400],
        width: 1050,
        length: 3400,
        riseMm: 3000,
        goingMm: 250,
        riserCount: 17,
        angleDeg: 0,
        cutUpperSlab: true,
      },
    ],
    elevators: [
      {
        id: "elevator-1",
        revision: 1,
        levelId,
        tag: "FL1",
        name: "Firefighter Emergency Lift",
        kind: "fire-fighter",
        center: [4500, 3200],
        shaftWidthMm: 2200,
        shaftDepthMm: 2600,
        angleDeg: 0,
        wallThicknessMm: 200,
        doorSide: "south",
        doorWidthMm: 1100,
        doorHeightMm: 2100,
        pitDepthMm: 1500,
        overrunMm: 3800,
        fireRating: "120/120/120",
        cutSlabs: true,
      },
    ],
    columns: [
      {
        id: "col-1",
        revision: 1,
        levelId,
        name: "Deck SHS post C01",
        center: [6200, -3000],
        shape: "steel-shs",
        widthMm: 100,
        depthMm: 100,
        heightMm: 2700,
        material: "Galvanised steel 100x100x5 SHS",
      },
      {
        id: "col-2",
        revision: 1,
        levelId,
        name: "Entry round pier column C02",
        center: [200, -3000],
        shape: "round",
        widthMm: 250,
        depthMm: 250,
        heightMm: 2700,
        material: "Concrete 32 MPa",
      },
    ],
    beams: [
      {
        id: "beam-1",
        revision: 1,
        levelId,
        name: "Deck bearer B01",
        a: [200, -3000],
        b: [6200, -3000],
        elevationMm: 2450,
        widthMm: 90,
        depthMm: 240,
        material: "LVL 240x90 F17",
      },
    ],
    balustrades: [
      {
        id: "bal-1",
        revision: 1,
        levelId,
        name: "North deck frameless glass balustrade",
        a: [0, -3200],
        b: [6400, -3200],
        heightMm: 1050,
        style: "glass",
        offsetMm: 0,
      },
    ],
    servicePoints: [
      {
        id: "srv-dp-1",
        revision: 1,
        levelId,
        type: "downpipe",
        tag: "DP01",
        name: "NW 100x50 Colorbond downpipe",
        hostKind: "roof-edge",
        hostId: roof0.id,
        edgeIndex: 0,
        offsetMm: 400,
        heightMm: 2700,
        sizeSpec: "100x50 Colorbond Monument",
      },
      {
        id: "srv-mb-1",
        revision: 1,
        levelId,
        type: "meter-box",
        tag: "MB01",
        name: "Main electrical meter box",
        hostKind: "wall",
        hostId: wall0.id,
        offsetMm: 900,
        heightMm: 1450,
        side: "outside",
        sizeSpec: "3-phase recessed",
      },
      {
        id: "srv-nbn-1",
        revision: 1,
        levelId,
        type: "nbn",
        tag: "NBN01",
        name: "NBN lead-in & NTD",
        hostKind: "wall",
        hostId: wall0.id,
        offsetMm: 1500,
        heightMm: 1350,
        side: "inside",
      },
    ],
    footings: [
      {
        id: "ftg-pier-1",
        revision: 1,
        levelId,
        tag: "PF01",
        name: "Deck bored pier footing 450 dia",
        kind: "pier-footing",
        center: [6200, -3000],
        shape: "round",
        widthMm: 450,
        depthMm: 450,
        heightMm: 1200,
        concreteGrade: "N25",
      },
      {
        id: "ftg-eb-1",
        revision: 1,
        levelId,
        tag: "EB01",
        name: "Perimeter slab edge beam",
        kind: "edge-beam",
        a: [0, 0],
        b: [6400, 0],
        widthMm: 300,
        depthMm: 400,
        heightMm: 400,
        concreteGrade: "N25",
        reinforcement: "3-L12TM",
      },
    ],
    trusses: [
      {
        id: "truss-1",
        revision: 1,
        levelId,
        tag: "T01",
        name: "Roof fink truss @ 600 cts",
        kind: "fink",
        a: [0, 1200],
        b: [6400, 1200],
        pitchDeg: 22.5,
        overhangMm: 600,
        spacingMm: 600,
        elevationMm: 2700,
        material: "MGP10 90x35 Pine",
      },
    ],
  };

  return validateProject(enriched);
}

describe("Slice 8: Architect Phase 1 element parity & clean-device full backup/restore", () => {
  it("round-trips every architectural, curved-wall, structural, deck, and services family losslessly through JSON & .xray archive", async () => {
    const plan = await inspectPlanBytes({
      name: "Parity-Plan.svg",
      bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><rect width="120" height="80"/></svg>'),
      source: "web",
    });
    const job = {
      ...createDefaultJob(),
      name: "Coastal Parity House",
      documents: [plan.revision],
      activeDocumentId: plan.revision.id,
    };

    const design = buildFullElementDesign(job.id);
    const designJson = JSON.stringify(design);
    const fixedNow = new Date("2026-12-14T01:30:00.000Z");

    const presentRecord = JSON.stringify({
      schema: PRESENT_SCENES_SCHEMA,
      projectId: job.id,
      scenes: [
        createPresentScene("Hero Coastal Morning", "morning", { position: [14, 7.5, 16], target: [4, 2.2, 2], fov: 36 }, fixedNow),
        createPresentScene("Pool Deck Dusk", "dusk", { position: [-8, 3.2, 12], target: [3, 1.8, 1], fov: 38 }, fixedNow),
      ],
      updatedAt: fixedNow.toISOString(),
    });

    const pin2d = decideCollaborationPin(
      addPinComment(
        createCollaborationPin([], {
          projectId: job.id,
          surface: "2d-plan",
          position: [3200, -1400],
          title: "Confirm merbau deck board direction",
          note: "Check joist span at 450 cts.",
          category: "client-approval",
          author: "Daniel",
          assignee: "Client",
          shareWithClient: true,
          levelId: design.levels[0]!.id,
        }, fixedNow),
        { author: "Client", role: "client", text: "Looks great, run boards north-south." },
        fixedNow,
      ),
      { status: "approved", by: "Client", note: "Approved for tender issue." },
      fixedNow,
    );
    const pin3d = createCollaborationPin([pin2d], {
      projectId: job.id,
      surface: "3d-model",
      position: [6.2, 2.4, -3.0],
      title: "Verify SHS corner post cap detail",
      category: "rfi",
      author: "Eric",
      assignee: "Structural Eng",
      partId: "col-1",
    }, fixedNow);
    const pinsRecord = JSON.stringify({
      schema: COLLAB_PINS_SCHEMA,
      projectId: job.id,
      pins: [pin2d, pin3d],
      updatedAt: fixedNow.toISOString(),
    });

    const records = {
      ...emptyBackupRecords(),
      architecture: designJson,
      priceBooks: JSON.stringify(emptyPriceBookLibrary(job.id)),
      presentScenes: presentRecord,
      collaborationPins: pinsRecord,
    };

    const port: BackupCapturePort = {
      records: async () => structuredClone(records),
      currentJob: () => job,
      plan: async (projectId, revision) =>
        projectId === job.id && revision.id === plan.revision.id
          ? { ...plan.binary, projectId, bytes: new Uint8Array(plan.binary.bytes).buffer }
          : null,
      photo: async () => null,
    };

    // 1. Capture verified v4 backup
    const backup = await captureProjectBackup(job, "Full Parity Milestone", port);
    const contents = backupContents(backup);
    assert.ok(contents.records.includes("architecture"));
    assert.ok(contents.records.includes("presentScenes"));
    assert.ok(contents.records.includes("collaborationPins"));

    // 2. Pack into portable .xray ZIP archive & unpack as a clean device would
    const archive = await createProjectArchive(backup, "Coastal Client");
    const unpacked = await parseProjectArchive(archive.bytes);
    assert.deepEqual(unpacked.backup, backup);

    // 3. Re-validate restored ArchitectProject bit-for-bit across EVERY element family
    const restoredDesign = validateProject(JSON.parse(unpacked.backup.records.architecture!));
    assert.deepEqual(restoredDesign, design);
    assert.equal(restoredDesign.walls[0]!.bulgeMm, -1800, "curved wall bulgeMm survives round-trip");
    assert.equal(restoredDesign.slabs.some((s) => s.slabType === "timber-deck"), true, "timber deck survives round-trip");
    assert.equal(restoredDesign.skylights?.length, 1, "skylights survive round-trip");
    assert.equal(restoredDesign.stairs?.length, 1, "stairs survive round-trip");
    assert.equal(restoredDesign.elevators?.length, 1, "elevators survive round-trip");
    assert.equal(restoredDesign.columns?.length, 2, "columns survive round-trip");
    assert.equal(restoredDesign.beams?.length, 1, "beams survive round-trip");
    assert.equal(restoredDesign.balustrades?.length, 1, "balustrades survive round-trip");
    assert.equal(restoredDesign.servicePoints?.length, 3, "servicePoints survive round-trip");
    assert.equal(restoredDesign.footings?.length, 2, "footings survive round-trip");
    assert.equal(restoredDesign.trusses?.length, 1, "trusses survive round-trip");

    // 4. Clean-device Preflight + Durable Restore execution across local + IndexedDB stores
    const blankCurrent = createDefaultJob();
    const localStore = new Map<string, string>([[FENCING_JOB_STORAGE_KEY, JSON.stringify(blankCurrent)]]);
    const materialsStore = new Map<string, string>();
    const scenesStore = new Map<string, string>();
    const pinsStore = new Map<string, string>();

    const preflightPorts: BackupRestoreReadPorts = {
      currentJob: () => structuredClone(blankCurrent),
      readLocal: (key) => localStore.get(key) ?? null,
      readMaterials: async (id) => materialsStore.get(id) ?? null,
      readPresentScenes: async (id) => scenesStore.get(id) ?? null,
      readCollaborationPins: async (id) => pinsStore.get(id) ?? null,
      plan: async () => null,
      photo: async () => null,
    };

    const review = await assessBackupRestore(unpacked.backup, preflightPorts);
    assert.deepEqual(review.blockingIssues, []);
    assert.equal(review.rows.find((r) => r.key === architectKey(job.id))?.action, "add");
    assert.equal(review.rows.find((r) => r.id === `presentScenes:${job.id}`)?.action, "add");
    assert.equal(review.rows.find((r) => r.id === `collaborationPins:${job.id}`)?.action, "add");

    const memoryStore = new Map<string, string>();
    const storeByType = (storage: "local" | "materials" | "presentScenes" | "collaborationPins" | "projectMemory") =>
      storage === "local" ? localStore
        : storage === "materials" ? materialsStore
          : storage === "presentScenes" ? scenesStore
            : storage === "collaborationPins" ? pinsStore
              : memoryStore;

    const read = async (storage: "local" | "materials" | "presentScenes" | "collaborationPins" | "projectMemory", key: string) =>
      storeByType(storage).get(key) ?? null;

    const mutations = await planRestoreMutations(unpacked.backup, false, read);
    let op: RestoreOperation = {
      schema: "xray.restore/v1",
      id: crypto.randomUUID(),
      revision: 1,
      createdAt: fixedNow.toISOString(),
      phase: "requested",
      backup: JSON.stringify(unpacked.backup),
      expectedFingerprint: review.fingerprint,
      restoreReferenceRates: false,
      progress: 0,
      message: "",
    };
    const restorePorts: RestorePorts = {
      prepare: async () => ({
        mutations,
        recoveryBackupId: crypto.randomUUID(),
        targetId: job.id,
        targetName: job.name,
      }),
      read: async (m) => read(m.storage, m.key),
      compareWrite: async (m, expected, next) => {
        const map = storeByType(m.storage);
        assert.equal(map.get(m.key) ?? null, expected);
        if (next === null) map.delete(m.key);
        else map.set(m.key, next);
      },
      ensureAssets: async () => {},
      verifyAssets: async () => {},
      journal: async (next, expectedRev) => {
        assert.equal(op.revision, expectedRev);
        op = structuredClone(next);
      },
    };

    const finished = await executeWorkspaceRestore(op, restorePorts);
    assert.equal(finished.phase, "verified");
    assert.equal(localStore.get(architectKey(job.id)), designJson);
    assert.equal(scenesStore.get(job.id), presentRecord);
    assert.equal(pinsStore.get(job.id), pinsRecord);
    assert.equal(localStore.get(priceBookKey(job.id)), records.priceBooks);

    // Confirm restored Present Mode scenes & Approval Tags validate cleanly
    const restoredScenes = validateBackedUpPresentScenes(scenesStore.get(job.id), job.id);
    assert.equal(restoredScenes?.scenes.length, 2);
    assert.equal(restoredScenes?.scenes[0]?.timePreset, "morning");
    const restoredPins = validateBackedUpCollaborationPins(pinsStore.get(job.id), job.id);
    assert.equal(restoredPins?.pins.length, 2);
    assert.equal(restoredPins?.pins[0]?.status, "approved");
    assert.equal(restoredPins?.pins[0]?.comments.length, 3);
    assert.equal(restoredPins?.pins[1]?.surface, "3d-model");

    // Validate restore plan integrity check accepts the new storage types
    await validateRestorePlan(
      { ...finished, phase: "prepared", plan: { mutations, recoveryBackupId: crypto.randomUUID(), targetId: job.id, targetName: job.name } },
      unpacked.backup,
    );
  });

  it("rejects cross-project, corrupt, and pre-v4 presentScenes and collaborationPins while preserving omitted earlier-v4 stores", async () => {
    const job = createDefaultJob();
    const fixedNow = new Date("2026-12-14T01:30:00.000Z");
    const validScenes = JSON.stringify({
      schema: PRESENT_SCENES_SCHEMA,
      projectId: job.id,
      scenes: [createPresentScene("Entry", "midday", { position: [8, 4, 10], target: [0, 1, 0], fov: 36 }, fixedNow)],
      updatedAt: fixedNow.toISOString(),
    });
    const validPins = JSON.stringify({
      schema: COLLAB_PINS_SCHEMA,
      projectId: job.id,
      pins: [createCollaborationPin([], { projectId: job.id, surface: "2d-plan", position: [1000, 1000], title: "Check pier" }, fixedNow)],
      updatedAt: fixedNow.toISOString(),
    });

    const baseBackup = await parseProjectBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        createdAt: fixedNow.toISOString(),
        name: "Validation suite",
        job,
        records: { ...emptyBackupRecords(), presentScenes: validScenes, collaborationPins: validPins },
        assets: [],
      }),
    );

    // Cross-project rejection
    const foreignScenes = structuredClone(baseBackup);
    foreignScenes.records.presentScenes = validScenes.replace(job.id, "other-project");
    await assert.rejects(validateProjectBackup(foreignScenes), /different project/);

    const foreignPins = structuredClone(baseBackup);
    foreignPins.records.collaborationPins = validPins.replaceAll(job.id, "other-project");
    await assert.rejects(validateProjectBackup(foreignPins), /different project/);

    // Corrupt JSON rejection
    const corruptScenes = structuredClone(baseBackup);
    corruptScenes.records.presentScenes = "{not-json";
    await assert.rejects(validateProjectBackup(corruptScenes), /not valid JSON/);

    const corruptPins = structuredClone(baseBackup);
    corruptPins.records.collaborationPins = "{not-json";
    await assert.rejects(validateProjectBackup(corruptPins), /not valid JSON/);

    // Pre-v4 rejection
    for (const oldFormat of [BACKUP_PREVIOUS_FORMAT, BACKUP_PREVIOUS_V2_FORMAT, BACKUP_LEGACY_FORMAT] as const) {
      const legacy = structuredClone(baseBackup);
      legacy.format = oldFormat;
      delete legacy.records.modelIssues;
      delete legacy.records.modelFederation;
      if (oldFormat !== BACKUP_PREVIOUS_FORMAT) delete legacy.records.modelViews;
      if (oldFormat === BACKUP_LEGACY_FORMAT) {
        delete legacy.records.sheetMetadata;
        delete legacy.records.priceBooks;
        delete legacy.records.industryDrafts;
      }
      await assert.rejects(validateProjectBackup(legacy), /require backup format v4/);
    }

    // Earlier v4 without presentScenes / collaborationPins preserves existing device records (no mutation planned)
    const earlierV4 = structuredClone(baseBackup);
    delete earlierV4.records.presentScenes;
    delete earlierV4.records.collaborationPins;
    assert.deepEqual(await parseProjectBackup(JSON.stringify(earlierV4)), earlierV4);

    const mutations = await planRestoreMutations(earlierV4, false, async (storage, key) =>
      storage === "local" && key === FENCING_JOB_STORAGE_KEY ? JSON.stringify(job)
        : storage === "presentScenes" ? validScenes
          : storage === "collaborationPins" ? validPins
            : null,
    );
    assert.equal(mutations.some((m) => m.storage === "presentScenes"), false);
    assert.equal(mutations.some((m) => m.storage === "collaborationPins"), false);
  });
});
