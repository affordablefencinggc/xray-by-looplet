import { z } from "zod";

/**
 * Says in words why the design model refused an edit. The model validates with a schema, and a ZodError's own message is a JSON dump
 * ([ { "origin": "number", "code": "too_small", ... } ]), which is what the drafting banner used to show. This names the object as the
 * inspector names it ("Wall 1", "Opening D01"), the field as its label reads, and the limit, and says the design was not changed.
 * Anything that is not a schema refusal keeps its own message.
 */

type Entity = { tag?: unknown; name?: unknown; id?: unknown };
type DesignLike = Record<string, unknown>;

const FIELD: Record<string, string> = {
  "levels.elevation": "floor level (FFL)", "levels.height": "default ceiling height",
  "walls.height": "height", "walls.a.0": "start X", "walls.a.1": "start Y", "walls.b.0": "end X", "walls.b.1": "end Y",
  "openings.offset": "centre along the wall", "openings.width": "width", "openings.height": "height", "openings.sill": "sill height",
  "slabs.thickness": "thickness", "slabs.offset": "step / level offset",
  "roofs.offset": "bearing above the level", "roofs.eaves": "eave overhang", "roofs.fasciaHeight": "fascia height", "roofs.fasciaThickness": "fascia thickness",
  "roofs.gutterWidth": "gutter width", "roofs.gutterDepth": "gutter depth", "roofs.edges.pitch": "pitch",
  "dimensions.offset": "offset",
};
const DEGREES = new Set(["roofs.edges.pitch"]);

const group = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 6 });

function subjectOf(path: readonly PropertyKey[], design: DesignLike | undefined): string {
  const [collection, index] = path;
  if (typeof collection !== "string" || typeof index !== "number") return "";
  const entity = (design?.[collection] as Entity[] | undefined)?.[index];
  const named = entity?.tag ?? entity?.name;
  switch (collection) {
    case "levels": return `Level ${typeof named === "string" ? named : index + 1}`;
    case "walls": return typeof named === "string" ? named : `Wall ${index + 1}`;
    case "openings": return `Opening ${typeof named === "string" ? named : index + 1}`;
    case "slabs": return typeof named === "string" ? named : `Slab ${index + 1}`;
    case "roofs": return typeof named === "string" ? named : `Roof ${index + 1}`;
    case "dimensions": return `Dimension ${typeof entity?.id === "string" ? entity.id.slice(0, 6) : index + 1}`;
    default: return `${collection} ${index + 1}`;
  }
}

/** "walls.0.a.1" and "roofs.0.edges.2.pitch" to the keys the table above uses, and the position the person would count from one. */
function fieldKey(path: readonly PropertyKey[]): { key: string; edge: number | null } {
  const names: string[] = [], edge = path.indexOf("edges") >= 0 && typeof path[path.indexOf("edges") + 1] === "number" ? (path[path.indexOf("edges") + 1] as number) + 1 : null;
  path.forEach((part, i) => { if (i === 1 && typeof part === "number") return; if (path[i - 1] === "edges" && typeof part === "number") return; names.push(String(part)); });
  return { key: names.join("."), edge };
}

type Issue = z.core.$ZodIssue & { origin?: string; minimum?: number | bigint; maximum?: number | bigint; inclusive?: boolean; expected?: string };

function ruleOf(issue: Issue, unit: string): string {
  const u = unit ? ` ${unit}` : "";
  const min = typeof issue.minimum === "bigint" ? Number(issue.minimum) : issue.minimum, max = typeof issue.maximum === "bigint" ? Number(issue.maximum) : issue.maximum;
  if (issue.code === "too_small" && issue.origin === "number" && min !== undefined)
    return issue.inclusive ? (min === 0 ? `cannot be below 0${u}` : `must be ${group(min)}${u} or more`) : (min === 0 ? `must be greater than 0${u}` : `must be more than ${group(min)}${u}`);
  if (issue.code === "too_big" && issue.origin === "number" && max !== undefined)
    return issue.inclusive ? `must be ${group(max)}${u} or less` : `must be less than ${group(max)}${u}`;
  if (issue.code === "invalid_type" && issue.expected === "number") return "must be a number";
  if (issue.code === "too_small" && min !== undefined) return `needs at least ${group(min)} ${issue.origin === "string" ? "characters" : "items"}`;
  if (issue.code === "too_big" && max !== undefined) return `allows at most ${group(max)} ${issue.origin === "string" ? "characters" : "items"}`;
  return issue.message ? issue.message.replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/\.$/, "") : "is not valid";
}

/**
 * The words for a refused design edit. design is the draft that was refused, so objects can be named the way the inspector names them.
 * A ZodError becomes one sentence about the first problem ("... and 2 more problems" when there are others) and says the design was not
 * changed; any other error keeps its message.
 */
export function describeDesignError(error: unknown, design?: DesignLike): string {
  if (!(error instanceof z.ZodError)) return error instanceof Error ? error.message : String(error);
  const issues = error.issues as Issue[], first = issues[0];
  if (!first) return "The design was not changed.";
  const { key, edge } = fieldKey(first.path);
  const label = FIELD[key];
  const subject = subjectOf(first.path, design);
  const unit = DEGREES.has(key) ? "degrees" : label ? "mm" : "";
  const what = label ? `${subject} ${edge !== null ? `edge ${edge} ` : ""}${label}`.trim() : (subject ? `${subject} ${first.path.slice(2).join(" ")}` : first.path.join(" ")).trim();
  const more = issues.length > 1 ? ` (${issues.length - 1} more ${issues.length === 2 ? "problem" : "problems"} after this)` : "";
  return `${what || "A design value"} ${ruleOf(first, unit)}${more}. The design was not changed.`;
}
