import { composeEstimate, type ComposedGroup } from "./estimateComposition.ts";
import { priceBookLibrarySchema, scenarioSchema, type PriceBookLibrary } from "./priceBooks.ts";

/**
 * E-11: tender alternates and options. A scenario is a named set of changes to the base estimate (extra priced lines and
 * omitted base lines). It is NEVER applied to the saved worksheet: a scenario is evaluated by deriving a copy of the library in
 * memory and running the SAME composeEstimate on it (escalation, conversion, discount, contingency, margin, tax once), so a
 * scenario total can never differ from what the estimate would be if its lines were really in the worksheet. The base is the
 * live worksheet, untouched. "Accepted" is a recorded decision; the accepted total is composeEstimate over the base with all
 * accepted scenarios applied together (not a sum of separate deltas), so rounding never forks.
 */
export type Scenario = NonNullable<PriceBookLibrary["scenarios"]>[number];
export type ScenarioInput = { name: string; kind: "alternate" | "option"; reason: string; source: string; adds: Scenario["adds"]; omits: string[] };
export type ScenarioDecision = { decision: "accepted" | "rejected"; decidedBy: string; source: string };
export type GroupTotal = { key: string; currency: string; taxBasis: string; taxPercent: number | null; decimals: number; totalMinor: number; total: string };
export type ScenarioRow = { key: string; currency: string; decimals: number; baseMinor: number; scenarioMinor: number; deltaMinor: number; base: string; scenario: string; delta: string };

export function addScenario(library: PriceBookLibrary, input: ScenarioInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  const scenario = scenarioSchema.parse({ id: makeId(), ...input, createdAt: now });
  if (!scenario.adds.length && !scenario.omits.length) throw Error("A scenario needs at least one added or omitted line.");
  for (const id of scenario.omits) if (!current.worksheet.some(line => line.id === id)) throw Error("An omitted line is not in the base worksheet.");
  if ((current.scenarios ?? []).some(s => s.name.trim().toLowerCase() === scenario.name.trim().toLowerCase())) throw Error(`A scenario named "${scenario.name}" already exists.`);
  deriveLibrary(current, [scenario]);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, scenarios: [...(current.scenarios ?? []), scenario] });
}

export function decideScenario(library: PriceBookLibrary, id: string, input: ScenarioDecision, now = new Date().toISOString()): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), scenario = current.scenarios?.find(s => s.id === id);
  if (!scenario) throw Error("That scenario no longer exists.");
  if (scenario.decision) throw Error("This scenario has already been decided. A decision is not changed; add a new scenario.");
  const decision = { ...input, at: now };
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, scenarios: current.scenarios!.map(s => s.id === id ? { ...s, decision } : s) });
}

export function removeScenario(library: PriceBookLibrary, id: string): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library), scenario = current.scenarios?.find(s => s.id === id);
  if (!scenario) throw Error("That scenario no longer exists.");
  if (scenario.decision) throw Error("A decided scenario is kept as a record and cannot be removed.");
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, scenarios: current.scenarios!.filter(s => s.id !== id) });
}

const lineId = (scenario: Scenario, index: number) => `${scenario.id.slice(0, 24)}${scenario.id.slice(30)}${index.toString(16).padStart(6, "0")}`;

/** The base library with the given scenarios applied IN MEMORY. The input is never changed and the result is never saved. */
export function deriveLibrary(library: PriceBookLibrary, scenarios: Scenario[]): PriceBookLibrary {
  const omitted = new Set(scenarios.flatMap(s => s.omits));
  const added = scenarios.flatMap(s => s.adds.map((add, index) => ({ id: lineId(s, index), ...add, addedAt: s.createdAt })));
  return priceBookLibrarySchema.parse({ ...library, scenarios: undefined, worksheet: [...library.worksheet.filter(line => !omitted.has(line.id)), ...added] });
}

const keyOf = (g: ComposedGroup) => JSON.stringify([g.currency, g.taxBasis, g.taxPercent]);
const toTotals = (groups: ComposedGroup[]): Map<string, ComposedGroup> => new Map(groups.map(g => [keyOf(g), g]));
const format = (minor: number, decimals: number) => {
  const negative = minor < 0, digits = Math.abs(minor).toString().padStart(decimals + 1, "0");
  return (negative ? "-" : "") + (decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits);
};
function rows(base: ComposedGroup[], other: ComposedGroup[]): ScenarioRow[] {
  const a = toTotals(base), b = toTotals(other), out: ScenarioRow[] = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(key), y = b.get(key), g = (x ?? y)!;
    // A scenario can add a line kept to more decimals than the base's, and its group is then composed at those (Codex A finding 12): both
    // totals are compared at the finer precision, carried up exactly.
    const decimals = Math.max(x?.decimals ?? 0, y?.decimals ?? 0), up = (t: ComposedGroup | undefined) => t ? t.totalMinor * 10 ** (decimals - t.decimals) : 0;
    const baseMinor = up(x), scenarioMinor = up(y);
    out.push({ key, currency: g.currency, decimals, baseMinor, scenarioMinor, deltaMinor: scenarioMinor - baseMinor, base: format(baseMinor, decimals), scenario: format(scenarioMinor, decimals), delta: format(scenarioMinor - baseMinor, decimals) });
  }
  return out;
}

export type ScenarioComparison = {
  base: ComposedGroup[];
  scenarios: { scenario: Scenario; status: "proposed" | "accepted" | "rejected"; rows: ScenarioRow[]; groups: ComposedGroup[]; problem: string | null }[];
  accepted: { rows: ScenarioRow[]; groups: ComposedGroup[]; count: number };
};

/** Every scenario, and the accepted set together, each through the one composeEstimate. The base and its saved bytes are not touched. */
export function compareScenarios(library: PriceBookLibrary, targetCurrency: string | null = null): ScenarioComparison {
  const current = priceBookLibrarySchema.parse(library);
  const base = composeEstimate(current, targetCurrency).groups;
  const all = current.scenarios ?? [];
  const scenarios = all.map(scenario => {
    try {
      if (scenario.omits.some(id => !current.worksheet.some(line => line.id === id))) throw Error("An omitted base line is no longer in the worksheet, so this scenario no longer applies as recorded.");
      const groups = composeEstimate(deriveLibrary(current, [scenario]), targetCurrency).groups;
      return { scenario, status: scenario.decision?.decision ?? "proposed" as const, rows: rows(base, groups), groups, problem: null };
    } catch (error) {
      return { scenario, status: scenario.decision?.decision ?? "proposed" as const, rows: [], groups: [], problem: error instanceof Error ? error.message : String(error) };
    }
  });
  const accepted = all.filter(s => s.decision?.decision === "accepted");
  const acceptedGroups = accepted.length ? composeEstimate(deriveLibrary(current, accepted), targetCurrency).groups : base;
  return { base, scenarios, accepted: { rows: rows(base, acceptedGroups), groups: acceptedGroups, count: accepted.length } };
}
