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
