import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseStudyModel, readStudyFile } from "./studyModel.ts";

function makeValidStudy() {
  return {
    schema: "xray.source-building/v1",
    units: "m",
    coordinateSystem: "X right, Y up, Z toward street",
    source: {
      name: "Authored elevation (synthetic geometry digest)",
      sha256: "a".repeat(64),
      pageCount: 1,
    },
    sourceSheets: [
      { page: 1, title: "Inferred street elevation", width: 1191, height: 842, role: "concept" },
    ],
    diagnostics: {
      kind: "xray.facade-study/v1",
      parameters: { depth: 9, corner_radius: 1.32, fin_pitch: 0.145, slope: 0.168, seed: 42, backdrop: "garden" },
    },
    bounds: { min: [-10, -2, -9], max: [10, 6, 8] },
    floorElevations: { ground: 0, upper: 2.56 },
    presentation: { cameraDirection: [0, 0.01, 1], edgeOpacity: 0 },
    materials: { lime: { color: "#eee5da", roughness: 0.84 } },
    objects: [
      {
        id: "planter",
        label: "Planter",
        category: "wall",
        level: "ground",
        material: "lime",
        positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
        indices: [0, 1, 2, 0, 2, 3],
        evidenceState: "inferred",
        note: "Authored exterior study. Inferred, uncalibrated, display only.",
        sourceRefs: [
          {
            page: 1,
            region: [100, 100, 200, 200],
            evidenceState: "inferred",
            note: "Authored exterior study. Inferred, uncalibrated, display only.",
          },
        ],
      },
    ],
    assumptions: ["Authored exterior study. Inferred, uncalibrated, display only."],
    summary: {
      floors: 2,
      wallRuns: 1,
      openings: 0,
      windows: 0,
      doors: 0,
      roofFaces: 0,
      objects: 1,
      visibleNamedRooms: 0,
      method: "xray.facade-study/v1",
      status: "Authored exterior study. Inferred, uncalibrated, display only.",
    },
  };
}

describe("studyModel hostile-JSON & inferred-provenance guards (#6)", () => {
  it("accepts a valid inferred facade study and computes its SHA-256 via readStudyFile", async () => {
    const raw = JSON.stringify(makeValidStudy());
    const parsed = parseStudyModel(JSON.parse(raw));
    assert.equal(parsed.objects.length, 1);
    assert.equal(parsed.diagnostics?.kind, "xray.facade-study/v1");

    const file = new File([raw], "Hillside-Study.json", { type: "application/json" });
    const loaded = await readStudyFile(file);
    assert.equal(loaded.model.objects[0]!.id, "planter");
    assert.match(loaded.sha256, /^[0-9a-f]{64}$/);
  });

  it("rejects wrong diagnostics kind, >5000 objects, >=300k triangles, non-integer indices, and NaN/Inf coords", () => {
    const wrongKind = makeValidStudy();
    wrongKind.diagnostics.kind = "xray.measured/v1";
    assert.throws(() => parseStudyModel(wrongKind), /valid X-Ray facade study/);

    const tooManyObjects = makeValidStudy();
    tooManyObjects.objects = new Array(5001).fill(tooManyObjects.objects[0]);
    assert.throws(() => parseStudyModel(tooManyObjects), /valid X-Ray facade study/);

    const tooManyTris = makeValidStudy();
    tooManyTris.objects[0]!.indices = new Array(300_000 * 3).fill(0);
    assert.throws(() => parseStudyModel(tooManyTris), /fewer than 300,000 triangles/);

    const nonIntIndex = makeValidStudy();
    nonIntIndex.objects[0]!.indices = [0, 1.5, 2];
    assert.throws(() => parseStudyModel(nonIntIndex), /valid X-Ray facade study/);

    const nanCoord = makeValidStudy();
    nanCoord.objects[0]!.positions[0] = Number.NaN;
    assert.throws(() => parseStudyModel(nanCoord), /valid X-Ray facade study/);

    const infCoord = makeValidStudy();
    infCoord.objects[0]!.positions[1] = Number.POSITIVE_INFINITY;
    assert.throws(() => parseStudyModel(infCoord), /valid X-Ray facade study/);
  });

  it("rejects spoofed calibrated, dimensioned, image-backed, or opening-linked studies", () => {
    const withDim = makeValidStudy() as Record<string, unknown>;
    (withDim.summary as Record<string, unknown>).roofFormEvidence = "dimensioned";
    assert.throws(() => parseStudyModel(withDim), /inferred studies only/);

    const withSheetImg = makeValidStudy() as Record<string, unknown>;
    ((withSheetImg.sourceSheets as Record<string, unknown>[])[0]!).image = "/models/ruffles/source-page-1.png";
    assert.throws(() => parseStudyModel(withSheetImg), /inferred studies only/);

    const withMeasuredPart = makeValidStudy();
    withMeasuredPart.objects[0]!.evidenceState = "traced";
    assert.throws(() => parseStudyModel(withMeasuredPart), /inferred studies only/);

    const withRefDim = makeValidStudy() as Record<string, unknown>;
    (((withRefDim.objects as Record<string, unknown>[])[0]!.sourceRefs as Record<string, unknown>[])[0]!).dimension = {
      value: 1200,
      unit: "mm",
      text: "1200 mm",
    };
    assert.throws(() => parseStudyModel(withRefDim), /inferred studies only/);

    const withCalibration = makeValidStudy() as Record<string, unknown>;
    (withCalibration.summary as Record<string, unknown>).calibration = {
      method: "two-point",
      page: 1,
      mmPerUnit: 35.277,
    };
    assert.throws(() => parseStudyModel(withCalibration), /valid X-Ray facade study|inferred studies only/);
  });

  it("rejects degenerate star-burst meshes exceeding 512 coincident faces at one vertex", () => {
    const hostile = makeValidStudy();
    // 513 triangles all meeting at origin (0,0,0)
    const positions: number[] = [0, 0, 0];
    const indices: number[] = [];
    for (let i = 0; i < 513; i++) {
      const angle = (i / 513) * Math.PI * 2;
      const next = ((i + 1) / 513) * Math.PI * 2;
      const base = positions.length / 3;
      positions.push(Math.cos(angle), Math.sin(angle), 0, Math.cos(next), Math.sin(next), 0);
      indices.push(0, base, base + 1);
    }
    hostile.objects[0]!.positions = positions;
    hostile.objects[0]!.indices = indices;
    assert.throws(() => parseStudyModel(hostile), /Too many study faces meet at a single point/);
  });

  it("rejects non-JSON extension, empty files, oversized files, and invalid UTF-8 in readStudyFile", async () => {
    await assert.rejects(
      readStudyFile(new File(["{}"], "study.txt", { type: "text/plain" })),
      /valid X-Ray facade study/,
    );
    await assert.rejects(
      readStudyFile(new File([], "empty.json", { type: "application/json" })),
      /valid X-Ray facade study/,
    );
    await assert.rejects(
      readStudyFile(new File([new Uint8Array([0xff, 0xfe, 0xfd])], "bad-utf8.json", { type: "application/json" })),
      /valid X-Ray facade study/,
    );
    const fakeOversized = {
      name: "huge.json",
      size: 25 * 1024 * 1024,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;
    await assert.rejects(readStudyFile(fakeOversized), /24 MB or less/);
  });
});
