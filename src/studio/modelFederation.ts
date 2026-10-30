import { z } from "zod";

export type FederationPoint = readonly [number, number, number];
export type FederationBounds = Readonly<{ min: FederationPoint; max: FederationPoint }>;
export type FederationMember = Readonly<{
  id: string;
  name: string;
  version: string;
  discipline: string;
  units: "m" | "mm" | "ft";
  /** Shared-coordinate location of the model's local origin, in metres. */
  origin: FederationPoint;
  /** Euler rotation in degrees, applied X then Y then Z around the local origin. */
  rotationDeg: FederationPoint;
  bounds: FederationBounds;
}>;
export type FederationAlignment = Readonly<{
  members: readonly [FederationMember & { bounds: FederationBounds }, FederationMember & { bounds: FederationBounds }];
  originDelta: FederationPoint;
  rotationDeltaDeg: FederationPoint;
}>;

const coordinate = z.number().finite().min(-1e9).max(1e9);
const vector3 = z.tuple([coordinate, coordinate, coordinate]);
const memberSchema = z.object({
  id: z.string().trim().min(1).max(200), name: z.string().trim().min(1).max(300),
  version: z.string().trim().min(1).max(100), discipline: z.string().trim().min(1).max(100),
  units: z.enum(["m", "mm", "ft"]), origin: vector3, rotationDeg: vector3,
  bounds: z.object({ min: vector3, max: vector3 }).strict(),
}).strict().superRefine((member, context) => {
  for (let axis = 0; axis < 3; axis++) if (member.bounds.min[axis]! > member.bounds.max[axis]!)
    context.addIssue({ code: "custom", path: ["bounds", axis], message: "Model bounds are reversed." });
});

const toMetres = (units: FederationMember["units"]) => units === "mm" ? 0.001 : units === "ft" ? 0.3048 : 1;
const radians = (degrees: number) => degrees * Math.PI / 180;
const normaliseAngle = (degrees: number) => {
  const normalised = ((degrees + 180) % 360 + 360) % 360 - 180;
  return Object.is(normalised, -0) ? 0 : normalised;
};

export function validateFederationMembers(input: readonly FederationMember[]): [FederationMember, FederationMember] {
  if (input.length !== 2) throw Error("A federation alignment needs exactly two models.");
  const members: [FederationMember, FederationMember] = [memberSchema.parse(input[0]), memberSchema.parse(input[1])];
  if (members[0].id === members[1].id) throw Error("Federated models need different identities.");
  return members;
}

/** Places a local model point in shared coordinates (metres) using its explicit origin and XYZ rotation. */
export function transformFederatedPoint(point: FederationPoint, memberInput: FederationMember): [number, number, number] {
  const member = memberSchema.parse(memberInput), scale = toMetres(member.units);
  let [x, y, z] = vector3.parse(point).map(value => value * scale) as [number, number, number];
  const [rx, ry, rz] = member.rotationDeg.map(radians) as [number, number, number];
  let nextY = Math.cos(rx) * y - Math.sin(rx) * z;
  let nextZ = Math.sin(rx) * y + Math.cos(rx) * z;
  y = nextY; z = nextZ;
  const nextX = Math.cos(ry) * x + Math.sin(ry) * z;
  nextZ = -Math.sin(ry) * x + Math.cos(ry) * z;
  x = nextX; z = nextZ;
  nextY = Math.sin(rz) * x + Math.cos(rz) * y;
  const finalX = Math.cos(rz) * x - Math.sin(rz) * y;
  return [finalX + member.origin[0], nextY + member.origin[1], z + member.origin[2]];
}

export function transformFederatedBounds(boundsInput: FederationBounds, member: FederationMember): FederationBounds {
  const bounds = memberSchema.shape.bounds.parse(boundsInput);
  const points: [number, number, number][] = [];
  for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]])
    points.push(transformFederatedPoint([x, y, z], member));
  return { min: [0, 1, 2].map(axis => Math.min(...points.map(point => point[axis]!))) as [number, number, number],
    max: [0, 1, 2].map(axis => Math.max(...points.map(point => point[axis]!))) as [number, number, number] };
}

/** Places a whole vertex array (x, y, z, x, y, z, ...) in shared coordinates: the same rotation then origin as transformFederatedPoint. */
export function placeFederatedPositions(positions: ArrayLike<number>, memberInput: FederationMember): Float32Array {
  const member = memberSchema.parse(memberInput), scale = toMetres(member.units);
  const [rx, ry, rz] = member.rotationDeg.map(radians) as [number, number, number];
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  if (positions.length % 3) throw Error("A vertex array must hold whole x, y, z triples.");
  const out = new Float32Array(positions.length);
  for (let index = 0; index < positions.length; index += 3) {
    const x0 = positions[index]! * scale, y0 = positions[index + 1]! * scale, z0 = positions[index + 2]! * scale;
    if (![x0, y0, z0].every(Number.isFinite)) throw Error("A vertex is not a finite number.");
    const y1 = cx * y0 - sx * z0, z1 = sx * y0 + cx * z0;
    const x2 = cy * x0 + sy * z1, z2 = -sy * x0 + cy * z1;
    out[index] = cz * x2 - sz * y1 + member.origin[0];
    out[index + 1] = sz * x2 + cz * y1 + member.origin[1];
    out[index + 2] = z2 + member.origin[2];
  }
  return out;
}

/** How two placed extents relate, axis by axis: the overlap where they share a range, or the gap between them where they do not. */
export function federationExtentRelation(firstInput: FederationBounds, secondInput: FederationBounds): { overlaps: boolean; overlap: FederationPoint; gap: FederationPoint } {
  const first = memberSchema.shape.bounds.parse(firstInput), second = memberSchema.shape.bounds.parse(secondInput);
  const shared = [0, 1, 2].map(axis => Math.min(first.max[axis]!, second.max[axis]!) - Math.max(first.min[axis]!, second.min[axis]!));
  return {
    overlaps: shared.every(value => value >= 0),
    overlap: shared.map(value => Math.max(0, value)) as unknown as FederationPoint,
    gap: shared.map(value => Math.max(0, -value)) as unknown as FederationPoint,
  };
}

// R-12: a saved alignment. Each member keeps the identity of the model it was aligned with (its source SHA-256 and the SHA-256 of the
// scene the viewer drew, the same "model revision" issues and comparisons cite), the typed version label and discipline, the units and the
// stated origin and rotation. When a loaded model's identity differs, the alignment is reported as out of date for that model.
export const FEDERATION_DISCIPLINES = ["Architecture", "Structure", "Mechanical", "Electrical", "Plumbing", "Fire", "Civil", "Landscape"] as const;
export const MODEL_FEDERATION_STORAGE_PREFIX = "xray:model-federation:v1:";
const MAX_RECORD_CHARS = 64 * 1024;
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const recordMemberSchema = z.object({
  modelId: z.string().trim().min(1).max(200), title: z.string().trim().min(1).max(300), sourceSha256: sha256, sceneSha256: sha256,
  version: z.string().trim().min(1).max(100), discipline: z.string().trim().min(1).max(100), units: z.enum(["m", "mm", "ft"]),
  origin: vector3, rotationDeg: vector3,
}).strict();
const recordSchema = z.object({
  schema: z.literal("xray.model-federation/1"), projectId: z.string().trim().min(1).max(200), savedAt: z.string().datetime({ offset: true }),
  members: z.tuple([recordMemberSchema, recordMemberSchema]),
}).strict().superRefine((record, context) => {
  if (record.members[0].modelId === record.members[1].modelId) context.addIssue({ code: "custom", path: ["members"], message: "Federated models need different identities." });
});
export type FederationRecordMember = z.infer<typeof recordMemberSchema>;
export type FederationRecord = z.infer<typeof recordSchema>;
export type FederationStorage = Pick<Storage, "getItem" | "setItem">;
export type FederationMemberState = "matches" | "model-changed" | "different-model";

export function federationStorageKey(projectId: string): string {
  return `${MODEL_FEDERATION_STORAGE_PREFIX}${encodeURIComponent(z.string().trim().min(1).max(200).parse(projectId))}`;
}

export function createFederationRecord(projectId: string, members: readonly [FederationRecordMember, FederationRecordMember], now: string): FederationRecord {
  return recordSchema.parse({ schema: "xray.model-federation/1", projectId, savedAt: now, members });
}

function parseFederationRecord(raw: string): FederationRecord {
  if (raw.length > MAX_RECORD_CHARS) throw Error("The saved model alignment is larger than its 64 KB limit.");
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw Error("The saved model alignment is not valid JSON."); }
  return recordSchema.parse(value);
}

/** The project's saved alignment, or null when none is saved. Unreadable or another project's bytes throw, so a caller never mistakes them for "none". */
export function readFederationRecord(storage: FederationStorage | null, projectId: string): FederationRecord | null {
  if (!storage) return null;
  const raw = storage.getItem(federationStorageKey(projectId));
  if (raw === null) return null;
  const record = parseFederationRecord(raw);
  if (record.projectId !== projectId) throw Error("The saved model alignment belongs to a different project.");
  return record;
}

/** Saves the alignment. Refuses (false) to replace stored bytes it cannot read or that belong to another project, and never throws. */
export function writeFederationRecord(storage: FederationStorage | null, recordInput: FederationRecord): boolean {
  try {
    if (!storage) return false;
    const record = recordSchema.parse(recordInput), key = federationStorageKey(record.projectId);
    const existing = storage.getItem(key);
    if (existing !== null && parseFederationRecord(existing).projectId !== record.projectId) return false;
    const raw = JSON.stringify(record);
    if (raw.length > MAX_RECORD_CHARS) return false;
    storage.setItem(key, raw);
    return storage.getItem(key) === raw;
  } catch { return false; }
}

/**
 * The project's saved alignment exactly as stored, for the project backup; null when none is saved. It holds hashes, names, versions, disciplines,
 * origins and rotations, never a model's bytes: a model is supplied again on restore. Unreadable or another project's bytes throw, so a backup
 * is never taken that silently leaves an alignment out.
 */
export function storedFederationForBackup(projectId: string, storage: FederationStorage | null): string | null {
  if (!storage) return null;
  const raw = storage.getItem(federationStorageKey(projectId));
  if (raw === null) return null;
  validateBackedUpFederation(raw, projectId);
  return raw;
}

/** Checks a backed-up alignment against the project it is restored into, with the same checks a saved one passes. Null or absent means none. */
export function validateBackedUpFederation(raw: string | null | undefined, projectId: string): FederationRecord | null {
  if (raw == null) return null;
  const record = parseFederationRecord(raw);
  if (record.projectId !== projectId) throw Error("The saved model alignment belongs to a different project.");
  return record;
}

/** Whether a saved member still describes the model loaded in its place. */
export function federationMemberState(saved: FederationRecordMember, live: { modelId: string; sceneSha256: string }): FederationMemberState {
  if (saved.modelId !== live.modelId) return "different-model";
  return saved.sceneSha256 === live.sceneSha256 ? "matches" : "model-changed";
}

export function federationAlignmentSummary(firstInput: FederationMember, secondInput: FederationMember): FederationAlignment {
  const [first, second] = validateFederationMembers([firstInput, secondInput]);
  const placed: FederationAlignment["members"] = [
    { ...first, bounds: transformFederatedBounds(first.bounds, first) },
    { ...second, bounds: transformFederatedBounds(second.bounds, second) },
  ];
  return {
    members: placed,
    originDelta: [0, 1, 2].map(axis => second.origin[axis]! - first.origin[axis]!) as [number, number, number],
    rotationDeltaDeg: [0, 1, 2].map(axis => normaliseAngle(second.rotationDeg[axis]! - first.rotationDeg[axis]!)) as [number, number, number],
  };
}
