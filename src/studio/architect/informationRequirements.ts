/**
 * Q-05: information requirement checking.
 *
 * A rule set is a versioned contract (`xray.information-requirements/v1`) that names, per element category, the properties a design must
 * carry for one purpose: a cost estimate needs a rate on every solid wall layer, an alteration record needs the existing/new status of every
 * element, and so on. Each rule set says where it comes from (its source and edition): these are X-Ray's own built-in sets, not a published
 * standard, and they say so. The person selects one rule set for a project; the design is evaluated against it and every missing property is
 * reported with the element, the property and the rule. The selection is a per-project preference (losing it costs choosing it again).
 */
import type { ArchitectProject } from "./model.ts";

export const IR_CONTRACT = "xray.information-requirements/v1" as const;
export const IR_STORAGE_PREFIX = "xray:information-requirements:v1:";
export type IrCategory = "project" | "wall" | "wall-layer" | "opening" | "slab" | "roof";
export type Requirement = { id: string; category: IrCategory; property: string; label: string };
export type RuleSet = { contract: typeof IR_CONTRACT; id: string; version: number; title: string; source: string; edition: string; purpose: string; requirements: Requirement[] };
export type Finding = { ruleSet: string; requirement: string; category: IrCategory; elementId: string; element: string; property: string; message: string };
export type Evaluation = { ruleSet: RuleSet; checkedElements: number; checkedProperties: number; findings: Finding[]; passed: boolean };

const SOURCE = "X-Ray built-in rule set (not a published standard)", EDITION = "2026-10";
const set = (id: string, title: string, purpose: string, requirements: Requirement[]): RuleSet => ({ contract: IR_CONTRACT, id, version: 1, title, source: SOURCE, edition: EDITION, purpose, requirements });

/** The built-in rule sets. A rule set's id and version are what is stored; changing a requirement means a new version. */
export const RULE_SETS: readonly RuleSet[] = [
  set("design-handover", "Design handover", "What a design needs before it is handed to the next consultant or the builder.", [
    { id: "IR-DH-01", category: "project", property: "address", label: "project address" },
    { id: "IR-DH-02", category: "project", property: "designRevision", label: "drawing revision" },
    { id: "IR-DH-03", category: "slab", property: "material", label: "slab material" },
  ]),
  set("cost-estimate", "Cost estimate", "What a design needs before its wall and slab quantities can be priced.", [
    { id: "IR-CE-01", category: "wall-layer", property: "rateM2", label: "rate per m2" },
    { id: "IR-CE-02", category: "wall-layer", property: "supplierReference", label: "supplier reference" },
    { id: "IR-CE-03", category: "wall-layer", property: "rateRevision", label: "rate revision" },
    { id: "IR-CE-04", category: "slab", property: "material", label: "slab material" },
  ]),
  set("alteration-record", "Alteration record", "What a design for work to an existing building needs: the status of every element, with its source.", [
    { id: "IR-AR-01", category: "wall", property: "status", label: "existing/new status" },
    { id: "IR-AR-02", category: "opening", property: "status", label: "existing/new status" },
    { id: "IR-AR-03", category: "slab", property: "status", label: "existing/new status" },
    { id: "IR-AR-04", category: "roof", property: "status", label: "existing/new status" },
  ]),
  set("structural-mass", "Structural mass", "What a design needs before its dead loads can be estimated.", [
    { id: "IR-SM-01", category: "wall-layer", property: "densityKgM3", label: "density (kg/m3)" },
    { id: "IR-SM-02", category: "slab", property: "material", label: "slab material" },
  ]),
];

export const ruleSetLabel = (r: RuleSet) => `${r.title} v${r.version}`;
export const findRuleSet = (id: string, version: number) => RULE_SETS.find((r) => r.id === id && r.version === version) ?? null;

type Element = { id: string; name: string; props: Record<string, unknown> };
/** The elements of one category with the properties a requirement can name. A solid wall layer is an element of its own; a void (cavity) layer is not. */
function elements(p: ArchitectProject, category: IrCategory): Element[] {
  switch (category) {
    case "project": return [{ id: p.id, name: "Project", props: { address: p.address, designRevision: p.designRevision, name: p.name } }];
    case "wall": return p.walls.map((w) => ({ id: w.id, name: w.name, props: { status: w.lifecycle?.status, height: w.height } }));
    case "wall-layer": return p.walls.flatMap((w) => w.layers.filter((l) => l.kind !== "void").map((l) => ({ id: w.id + "/" + l.id, name: `${w.name}, layer ${l.name}`, props: { ...l } })));
    case "opening": return p.openings.map((o) => ({ id: o.id, name: `${o.kind === "door" ? "Door" : o.kind === "window" ? "Window" : "Opening"} ${o.tag}`, props: { status: o.lifecycle?.status, width: o.width } }));
    case "slab": return p.slabs.map((s) => ({ id: s.id, name: s.name, props: { material: s.material, status: s.lifecycle?.status } }));
    case "roof": return p.roofs.map((r) => ({ id: r.id, name: r.name, props: { status: r.lifecycle?.status } }));
  }
}
const missing = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

export function evaluate(p: ArchitectProject, ruleSet: RuleSet): Evaluation {
  const findings: Finding[] = [], seen = new Set<string>();
  let checkedProperties = 0;
  for (const r of ruleSet.requirements)
    for (const e of elements(p, r.category)) {
      seen.add(r.category + ":" + e.id);
      checkedProperties += 1;
      if (missing(e.props[r.property]))
        findings.push({ ruleSet: `${ruleSet.id}@${ruleSet.version}`, requirement: r.id, category: r.category, elementId: e.id, element: e.name, property: r.label,
          message: `${e.name}: ${r.label} is missing (${r.id}, ${ruleSetLabel(ruleSet)}).` });
    }
  return { ruleSet, checkedElements: seen.size, checkedProperties, findings, passed: findings.length === 0 };
}

/** The selected rule set for a project, as stored. Anything unreadable, foreign or of an unknown rule set reads as no selection, never throws. */
export function readSelection(storage: Pick<Storage, "getItem">, projectId: string): RuleSet | null {
  try {
    const raw = storage.getItem(IR_STORAGE_PREFIX + projectId);
    if (!raw) return null;
    const value = JSON.parse(raw) as { contract?: unknown; projectId?: unknown; ruleSet?: unknown; version?: unknown };
    if (!value || typeof value !== "object" || value.contract !== IR_CONTRACT || value.projectId !== projectId || typeof value.ruleSet !== "string" || typeof value.version !== "number") return null;
    return findRuleSet(value.ruleSet, value.version);
  } catch { return null; }
}
/** Store (or clear, with null) the selected rule set. Returns false when the browser refused the write; the stored bytes are then as they were. */
export function writeSelection(storage: Pick<Storage, "setItem" | "removeItem">, projectId: string, ruleSet: RuleSet | null): boolean {
  try {
    if (!ruleSet) storage.removeItem(IR_STORAGE_PREFIX + projectId);
    else storage.setItem(IR_STORAGE_PREFIX + projectId, JSON.stringify({ contract: IR_CONTRACT, projectId, ruleSet: ruleSet.id, version: ruleSet.version }));
    return true;
  } catch { return false; }
}
