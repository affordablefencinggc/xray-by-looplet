import { calculateVoltageDropDraft } from "./industries/electrical/voltageDrop.ts";
import { checkLightingDraft } from "./industries/electrical/lightingCheck.ts";
import { combineLoadsDraft } from "./industries/structural/loadCombinations.ts";
import { calculateBarScheduleDraft } from "./industries/structural/barSchedule.ts";
import { detectClashes } from "./architect/clashCheck.ts";

export interface BenchmarkCaseResult {
  readonly id: string;
  readonly discipline: "electrical" | "structural" | "coordination";
  readonly title: string;
  readonly expectedSummary: string;
  readonly actualSummary: string;
  readonly supportedRange: string;
  readonly passed: boolean;
}

export interface BenchmarkSuiteReport {
  readonly total: number;
  readonly passed: number;
  readonly failed: number;
  readonly cases: readonly BenchmarkCaseResult[];
}

/**
 * Q-08: Independent known reference cases verifying X-Ray's calculation engines
 * and their supported numeric ranges.
 */
export function runEngineeringBenchmarks(): BenchmarkSuiteReport {
  const cases: BenchmarkCaseResult[] = [];

  // 1. Electrical voltage drop: 4 mV/A·m * 20 A * 50 m = 4.000 V (1.739% of 230 V <= 3%)
  const vd = calculateVoltageDropDraft({
    runs: [
      {
        circuitId: "BM-VD-1",
        nominalVoltageV: { value: 230, sourceReference: "IEC 60038:2009 edition nominal (Australia)" },
        loadCurrentA: { value: 20, sourceReference: "Benchmark load" },
        routeLengthM: { value: 50, sourceReference: "Benchmark route" },
        cableMvPerAmpM: { value: 4, sourceReference: "Benchmark cable mV/A·m" },
        maxDropPercent: { value: 3, sourceReference: "Benchmark limit" },
      },
    ],
  });
  const vdRow = vd.runs[0];
  const vdPass =
    Math.abs(vdRow.dropV - 4) < 1e-6 &&
    Math.abs(vdRow.dropPercent - (4 / 230) * 100) < 1e-4 &&
    vdRow.withinSuppliedLimit === true;
  cases.push({
    id: "BM-ELEC-01",
    discipline: "electrical",
    title: "Voltage drop (4 mV/A·m, 20 A, 50 m @ 230 V)",
    expectedSummary: "4.000 V (1.739%), within 3% limit",
    actualSummary: `${vdRow.dropV.toFixed(3)} V (${vdRow.dropPercent.toFixed(3)}%), withinLimit=${vdRow.withinSuppliedLimit}`,
    supportedRange: "Positive finite V, A, m, mV/A·m; limit in (0, 100]%",
    passed: vdPass,
  });

  // 2. Electrical average illuminance: (4 * 4000 lm * 0.6 * 0.8) / 20 m² = 384 lux >= 300 lux
  const light = checkLightingDraft({
    fixtureTypes: [{ fixtureTypeId: "BM-LED", luminousFluxLm: { value: 4000, sourceReference: "Benchmark photometry" } }],
    rooms: [
      {
        roomId: "BM-ROOM",
        areaM2: { value: 20, sourceReference: "Benchmark room" },
        targetLux: { value: 300, sourceReference: "Benchmark target" },
        fixtureTypeId: "BM-LED",
        fixtureCount: 4,
        utilisationFactor: { value: 0.6, sourceReference: "Benchmark UF" },
        maintenanceFactor: { value: 0.8, sourceReference: "Benchmark MF" },
      },
    ],
  });
  const room = light.rooms[0];
  const lightPass = room.averageLux !== null && Math.abs(room.averageLux - 384) < 1e-6 && room.meetsTarget === true;
  cases.push({
    id: "BM-ELEC-02",
    discipline: "electrical",
    title: "Lumen method illuminance (4×4000 lm, UF 0.6, MF 0.8, 20 m²)",
    expectedSummary: "384.0 lux, meets 300 lux target",
    actualSummary: `${room.averageLux?.toFixed(1) ?? "null"} lux, meetsTarget=${room.meetsTarget}`,
    supportedRange: "Positive area/flux/count; UF & MF in (0, 1]",
    passed: lightPass,
  });

  // 3. Structural ULS load combination: 1.2 * 10 kN + 1.5 * 5 kN = 19.5 kN
  const loads = combineLoadsDraft({
    cases: [
      { caseId: "G", description: "Dead", unit: "kN", magnitude: 10, sourceReference: "Benchmark dead" },
      { caseId: "Q", description: "Live", unit: "kN", magnitude: 5, sourceReference: "Benchmark live" },
    ],
    combinations: [
      {
        combinationId: "ULS-1",
        description: "1.2G + 1.5Q",
        factors: [
          { caseId: "G", factor: 1.2, sourceReference: "AS/NZS 1170.0:2002 (Australia/New Zealand)" },
          { caseId: "Q", factor: 1.5, sourceReference: "AS/NZS 1170.0:2002 (Australia/New Zealand)" },
        ],
      },
    ],
  });
  const combo = loads.combinations[0];
  const loadPass = combo.value !== null && Math.abs(combo.value - 19.5) < 1e-6 && combo.unit === "kN";
  cases.push({
    id: "BM-STR-01",
    discipline: "structural",
    title: "ULS load combination (1.2G + 1.5Q; G=10 kN, Q=5 kN)",
    expectedSummary: "19.500 kN",
    actualSummary: `${combo.value?.toFixed(3) ?? "null"} ${combo.unit ?? ""}`.trim(),
    supportedRange: "Matching units per combination; signed finite magnitudes",
    passed: loadPass,
  });

  // 4. Structural bar schedule: 20 × 2.4 m of N12 @ 0.888 kg/m = 48 m, 42.624 kg
  const bars = calculateBarScheduleDraft({
    library: [{ diameterMm: 12, massKgPerM: { value: 0.888, sourceReference: "AS/NZS 4671:2019 N12 (Australia/New Zealand)" } }],
    bars: [{ mark: "BM-N12", diameterMm: 12, count: 20, cutLength: { value: 2.4, sourceReference: "Benchmark detail" } }],
  });
  const barRow = bars.byDiameter[0];
  const barPass =
    barRow.totalLengthM === 48 &&
    barRow.orderLengthM === 48 &&
    barRow.massKg !== null &&
    Math.abs(barRow.massKg - 42.624) < 1e-6;
  cases.push({
    id: "BM-STR-02",
    discipline: "structural",
    title: "Bar schedule mass & exact millimetre length (20 × 2.4 m N12)",
    expectedSummary: "48 m order length, 42.624 kg",
    actualSummary: `${barRow.orderLengthM} m order length, ${barRow.massKg?.toFixed(3) ?? "null"} kg`,
    supportedRange: "Whole-number diameter & count; cut lengths up to 3 decimals",
    passed: barPass,
  });

  // 5. Coordination clash & clearance benchmark: 100 mm penetration + 40 mm clearance gap
  const clash = detectClashes(
    [
      { id: "B1", label: "Beam", category: "structural", minX: 0, maxX: 4000, minY: 0, maxY: 200, minZ: 2400, maxZ: 2700 },
      { id: "D1", label: "Duct", category: "hvac", minX: 1900, maxX: 2000, minY: -50, maxY: 250, minZ: 2550, maxZ: 2800 },
      { id: "P1", label: "Pipe", category: "plumbing", minX: 500, maxX: 600, minY: 50, maxY: 150, minZ: 2260, maxZ: 2360 },
    ],
    { hardToleranceMm: 1, clearanceMm: 100 },
  );
  const clashPass =
    clash.hardCount === 1 &&
    clash.clearanceCount === 1 &&
    clash.findings[0].penetrationMm === 100 &&
    clash.findings[1].clearanceGapMm === 40;
  cases.push({
    id: "BM-COORD-01",
    discipline: "coordination",
    title: "3D hard-clash & clearance benchmark (100 mm overlap, 40 mm gap)",
    expectedSummary: "1 hard (100 mm), 1 clearance (40 mm)",
    actualSummary: `${clash.hardCount} hard (${clash.findings[0]?.penetrationMm ?? 0} mm), ${clash.clearanceCount} clearance (${clash.findings[1]?.clearanceGapMm ?? 0} mm)`,
    supportedRange: "Finite mm coordinates; non-negative tolerances",
    passed: clashPass,
  });

  const passed = cases.filter((c) => c.passed).length;
  return {
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
  };
}
