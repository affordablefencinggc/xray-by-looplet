import {
  addAssemblyRule,
  addComponentType,
  addEvidenceBinding,
  addPhysicalInstance,
  createEmptyInventory,
  instantiateAssembly,
  type AssemblyRule,
  type ComponentType,
  type EvidenceBinding,
  type PhysicalInstance,
} from "./inventory.ts";

/** Synthetic test data only. This fixture is never used to initialize an app project. */
export function createSyntheticStructuralInventory(projectId = "synthetic-test-project") {
  const timestamp = "2000-01-01T00:00:00.000Z";
  const syntheticDigest = "0".repeat(64);
  let inventory = createEmptyInventory(projectId);
  inventory.spatial = {
    buildings: [{ id: "synthetic-building", name: "Synthetic test structure", datum: { x: 0, y: 0, z: 0 } }],
    storeys: [{ id: "synthetic-storey", buildingId: "synthetic-building", name: "Test level", elevationM: 0,
      floorToFloorM: 3, datumMark: null }],
    spaces: [],
    grids: [{ id: "synthetic-grid-b", name: "B", axis: "Y", positionM: 15 }],
  };

  const evidence: EvidenceBinding[] = [
    { id: "ev-synthetic-plan", documentId: "doc-synthetic-plan", pageIndex: 0, sha256: syntheticDigest,
      viewKind: "plan", detailTag: null, boundingBox: { xMin: 0, yMin: 0, xMax: 100, yMax: 100 },
      verifiedAt: timestamp, notes: "Synthetic test evidence only; no real drawing is represented." },
    { id: "ev-synthetic-section", documentId: "doc-synthetic-plan", pageIndex: 1, sha256: syntheticDigest,
      viewKind: "section", detailTag: null, boundingBox: { xMin: 0, yMin: 0, xMax: 100, yMax: 100 },
      verifiedAt: timestamp, notes: "Synthetic test evidence only; no real drawing is represented." },
    { id: "ev-synthetic-detail", documentId: "doc-synthetic-plan", pageIndex: 2, sha256: syntheticDigest,
      viewKind: "detail", detailTag: null, boundingBox: { xMin: 0, yMin: 0, xMax: 100, yMax: 100 },
      verifiedAt: timestamp, notes: "Synthetic test evidence only; no real drawing is represented." },
  ];
  for (const binding of evidence) inventory = addEvidenceBinding(inventory, binding);

  const connectionType: ComponentType = {
    id: "conn-typ-c1", discipline: "structural", category: "connection",
    standardName: "Synthetic connection assembly", materialGrade: null,
    nominalDimensions: { length: { value: 450, unit: "mm" }, width: { value: 450, unit: "mm" }, thickness: { value: 32, unit: "mm" } },
    scheduleTag: "C1",
  };
  const fastenerType: ComponentType = {
    id: "fastener/m20-hex-bolt", discipline: "structural", category: "fastener",
    standardName: "Synthetic M20 fastener", materialGrade: null,
    nominalDimensions: { diameter: { value: 20, unit: "mm" }, length: { value: 100, unit: "mm" } },
    scheduleTag: "B1",
  };
  inventory = addComponentType(inventory, connectionType);
  inventory = addComponentType(inventory, fastenerType);

  const assemblyRule: AssemblyRule = {
    id: "rule/synthetic-connection", name: "Synthetic 4-fastener connection", revision: 1,
    parentCategory: "connection", detailEvidenceId: "ev-synthetic-detail",
    childQuotas: [{ typeId: fastenerType.id, count: 4, role: "anchor-bolt",
      relativeOffset: { x: 0, y: 0, z: -0.15 }, unresolvedFields: [] }],
    notes: "Synthetic test rule only; not a construction detail or code requirement.",
  };
  inventory = addAssemblyRule(inventory, assemblyRule);

  for (let index = 1; index <= 12; index += 1) {
    const number = String(index).padStart(2, "0");
    const instance: PhysicalInstance = {
      id: `conn-c1-${number}`, stableIdentifier: `synthetic-connection-${number}`,
      displayMark: `C1.${number}`, revision: 1, typeId: connectionType.id, parentAssemblyInstanceId: null,
      spatial: { buildingId: "synthetic-building", storeyId: "synthetic-storey", spaceId: null,
        nearestGrid: `B-${index}`, position: { x: (index - 1) * 9, y: 15, z: 0 }, rotationDeg: 0 },
      phase: "new", quantityBasis: { method: "direct-count" }, unresolvedProperties: [],
      evidenceIds: ["ev-synthetic-plan", "ev-synthetic-section"],
      review: { status: "draft", reviewedBy: null, reviewedAt: null, note: "Synthetic test item; not reviewed." },
    };
    inventory = addPhysicalInstance(inventory, instance);
  }

  for (let index = 1; index <= 12; index += 1) {
    inventory = instantiateAssembly(inventory, `conn-c1-${String(index).padStart(2, "0")}`, assemblyRule.id).inventory;
  }
  return inventory;
}
