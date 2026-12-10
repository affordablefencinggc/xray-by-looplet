import { createEmptyElectricalForm, type ElectricalForm } from "../industries/electrical/electricalForm.ts";
import { type FireForm } from "../industries/fire/fireForm.ts";
import { createEmptyStructuralForm, type StructuralForm } from "../industries/structural/structuralForm.ts";
import { createEmptyPlumbingForm, type PlumbingForm } from "../industries/plumbing/plumbingForm.ts";
import { createEmptyDuctForm, type DuctForm } from "../industries/hvac/ductForm.ts";
import { type RoofForm } from "../industries/roofing/roofForm.ts";
import { type QuantityForm } from "../industries/quantity-surveying/quantityForm.ts";
import type { IndustryDraftId } from "../industries/draftStorage.ts";

const op = (value: string, sourceReference: string) => ({ value, sourceReference });

/**
 * Schema-verified, live-calculated High-Rise & Building demonstration worksheets
 * loaded ONLY in Engineer Demo Mode when no saved user draft exists.
 * Every value carries an explicit demo drawing reference so engineers can inspect
 * live formulas, edit any cell, and verify recalculation immediately.
 */
export function createDemoElectricalForm(): ElectricalForm {
  const base = createEmptyElectricalForm();
  return {
    ...base,
    boards: [
      {
        boardId: "MSB-01",
        totalWays: "12",
        sourceReference: "Demo High-Rise E-01 Main Switchboard Schedule",
        phaseBalanceThreshold: op("15", "AS/NZS 3000:2018 (AU/NZ) Design Brief §4.2"),
        feedType: "supply",
        feedFromBoardId: "",
        feedDiversityFactor: op("", ""),
        incomingSubmainDropV: op("", ""),
      },
      {
        boardId: "DB-L10",
        totalWays: "12",
        sourceReference: "Demo High-Rise E-10 Level 10 Tenancy Board",
        phaseBalanceThreshold: op("15", "AS/NZS 3000:2018 (AU/NZ) Design Brief §4.2"),
        feedType: "board",
        feedFromBoardId: "MSB-01",
        feedDiversityFactor: op("0.85", "Demo High-Rise E-10 Tenancy Diversity"),
        incomingSubmainDropV: op("3.6", "Submain SM-L10 Calc (E-02)"),
      },
      {
        boardId: "DB-L25",
        totalWays: "12",
        sourceReference: "Demo High-Rise E-25 Mechanical Plant Board",
        phaseBalanceThreshold: op("15", "AS/NZS 3000:2018 (AU/NZ) Design Brief §4.2"),
        feedType: "board",
        feedFromBoardId: "MSB-01",
        feedDiversityFactor: op("0.90", "Demo High-Rise E-25 Plant Diversity"),
        incomingSubmainDropV: op("8.2", "Submain SM-L25 Calc (E-02)"),
      },
    ],
    loads: [
      { circuitId: "C-L10-LT1", boardId: "DB-L10", phase: "L1", connectedKw: op("14.4", "E-10 Lighting Schedule"), diversityFactor: op("0.85", "E-10 Diversity") },
      { circuitId: "C-L10-PW1", boardId: "DB-L10", phase: "L2", connectedKw: op("16.2", "E-10 General Power Schedule"), diversityFactor: op("0.70", "E-10 Diversity") },
      { circuitId: "C-L10-PW2", boardId: "DB-L10", phase: "L3", connectedKw: op("15.0", "E-10 Workstation Power"), diversityFactor: op("0.70", "E-10 Diversity") },
      { circuitId: "C-L10-FCU", boardId: "DB-L10", phase: "3-phase", connectedKw: op("19.2", "M-10 Floor FCU Schedule"), diversityFactor: op("0.80", "M-10 Diversity") },
      { circuitId: "C-L25-CHL", boardId: "DB-L25", phase: "3-phase", connectedKw: op("54.0", "M-25 Rooftop Chiller CH-01"), diversityFactor: op("0.85", "M-25 Plant Duty") },
      { circuitId: "C-MSB-LFT", boardId: "MSB-01", phase: "3-phase", connectedKw: op("24.0", "E-01 Passenger Lift Bank L1-L2"), diversityFactor: op("0.75", "E-01 Lift Diversity") },
    ],
    assignments: [
      { boardId: "DB-L10", circuitId: "C-L10-LT1", wayNumber: "1", phase: "L1", deviceId: "CB-10-01", equipmentRatingA: op("32", "E-10 Board Schedule"), equipmentRevision: "Rev C", sourceReference: "E-10" },
      { boardId: "DB-L10", circuitId: "C-L10-PW1", wayNumber: "2", phase: "L2", deviceId: "CB-10-02", equipmentRatingA: op("32", "E-10 Board Schedule"), equipmentRevision: "Rev C", sourceReference: "E-10" },
      { boardId: "DB-L10", circuitId: "C-L10-PW2", wayNumber: "3", phase: "L3", deviceId: "CB-10-03", equipmentRatingA: op("32", "E-10 Board Schedule"), equipmentRevision: "Rev C", sourceReference: "E-10" },
      { boardId: "DB-L10", circuitId: "C-L10-FCU", wayNumber: "4", phase: "L1", deviceId: "CB-10-04", equipmentRatingA: op("40", "E-10 Board Schedule"), equipmentRevision: "Rev C", sourceReference: "E-10" },
      { boardId: "DB-L25", circuitId: "C-L25-CHL", wayNumber: "1", phase: "L1", deviceId: "CB-25-01", equipmentRatingA: op("125", "E-25 Board Schedule"), equipmentRevision: "Rev C", sourceReference: "E-25" },
      { boardId: "MSB-01", circuitId: "C-MSB-LFT", wayNumber: "1", phase: "L1", deviceId: "CB-MSB-01", equipmentRatingA: op("63", "E-01 MSB Schedule"), equipmentRevision: "Rev C", sourceReference: "E-01" },
    ],
    voltageRuns: [
      {
        circuitId: "C-L10-LT1",
        nominalVoltageV: op("230", "AS/NZS 3000:2018 Nominal Phase Voltage"),
        loadCurrentA: op("24.8", "E-10 Circuit Load Calc"),
        routeLengthM: op("42", "E-10 Traced Containment Run"),
        cableMvPerAmpM: op("4.43", "AS/NZS 3008.1.1:2017 Table 42 (10 mm² Cu)"),
        maxDropPercent: op("5.0", "AS/NZS 3000:2018 §3.6.2 Limit"),
        powerFactor: op("0.92", "LED Driver Spec"),
      },
      {
        circuitId: "C-L10-PW1",
        nominalVoltageV: op("230", "AS/NZS 3000:2018 Nominal Phase Voltage"),
        loadCurrentA: op("28.5", "E-10 Circuit Load Calc"),
        routeLengthM: op("38", "E-10 Traced Containment Run"),
        cableMvPerAmpM: op("4.43", "AS/NZS 3008.1.1:2017 Table 42 (10 mm² Cu)"),
        maxDropPercent: op("5.0", "AS/NZS 3000:2018 §3.6.2 Limit"),
        powerFactor: op("0.90", "Office Power Load"),
      },
      {
        circuitId: "C-L25-CHL",
        nominalVoltageV: op("400", "AS/NZS 3000:2018 Nominal 3-Phase Voltage"),
        loadCurrentA: op("88.0", "M-25 Chiller Full-Load Amps"),
        routeLengthM: op("88", "E-02 Vertical Electrical Riser"),
        cableMvPerAmpM: op("0.88", "AS/NZS 3008.1.1:2017 Table 42 (50 mm² Cu 3ph)"),
        maxDropPercent: op("5.0", "AS/NZS 3000:2018 §3.6.2 Limit"),
        powerFactor: op("0.88", "Chiller Compressor PF"),
      },
      {
        circuitId: "C-MSB-LFT",
        nominalVoltageV: op("400", "AS/NZS 3000:2018 Nominal 3-Phase Voltage"),
        loadCurrentA: op("41.0", "E-01 Lift Drive FLA"),
        routeLengthM: op("64", "E-01 Lift Shaft Feeder"),
        cableMvPerAmpM: op("1.64", "AS/NZS 3008.1.1:2017 Table 42 (25 mm² Cu 3ph)"),
        maxDropPercent: op("5.0", "AS/NZS 3000:2018 §3.6.2 Limit"),
        powerFactor: op("0.85", "VSD Drive PF"),
      },
    ],
    fixtureTypes: [
      { fixtureTypeId: "LED-TROFFER-48W", luminousFluxLm: op("4800", "Luminaire Photometric Sheet L-01") },
    ],
    fixtureTable: {
      tableId: "LT-HR-2026",
      revision: "Rev B",
      sourceReference: "Demo High-Rise E-10 Lighting Schedule",
    },
    rooms: [
      {
        roomId: "L10-OPEN-OFFICE",
        areaM2: op("262", "A-10 Floor Plan Area"),
        targetLux: op("320", "AS/NZS 1680.1:2006 Office Task Target"),
        fixtureTypeId: "LED-TROFFER-48W",
        fixtureCount: "36",
        utilisationFactor: op("0.78", "Photometric Table UF"),
        maintenanceFactor: op("0.80", "AS/NZS 1680.1:2006 Maintenance Basis (Australia/New Zealand)"),
        measuredAverageLux: op("412", "Commissioning Lux Check"),
        referenceToleranceLux: op("40", "Design Review Tolerance"),
      },
    ],
    calculated: true,
  };
}

export function createDemoFireForm(): FireForm {
  return {
    zones: [
      { zoneId: "Z-L01-LOBBY", area: op("405", "A-01 Ground Lobby Plate"), pipeLength: op("118", "F-01 Sprinkler Reticulation") },
      { zoneId: "Z-L10-OFFICE", area: op("405", "A-10 Typical Tower Plate"), pipeLength: op("126", "F-10 Sprinkler Reticulation") },
      { zoneId: "Z-L25-PLANT", area: op("320", "A-25 Roof Plant & Core"), pipeLength: op("94", "F-25 Wet-Riser Branch") },
    ],
    heads: [
      { headId: "SH-01", zoneId: "Z-L01-LOBBY", coverage: op("12", "AS 2118.1:2017 OH1 Grid") },
      { headId: "SH-02", zoneId: "Z-L01-LOBBY", coverage: op("12", "AS 2118.1:2017 OH1 Grid") },
      { headId: "SH-10", zoneId: "Z-L10-OFFICE", coverage: op("12", "AS 2118.1:2017 OH2 Grid") },
      { headId: "SH-11", zoneId: "Z-L10-OFFICE", coverage: op("12", "AS 2118.1:2017 OH2 Grid") },
      { headId: "SH-25", zoneId: "Z-L25-PLANT", coverage: op("12", "AS 2118.1:2017 OH2 Grid") },
    ],
    hydrants: [
      { hydrantId: "FH-L01", zoneId: "Z-L01-LOBBY" },
      { hydrantId: "FH-L10", zoneId: "Z-L10-OFFICE" },
      { hydrantId: "FH-L25", zoneId: "Z-L25-PLANT" },
    ],
    basis: {
      standard: "AS 2118.1:2017 / AS 2419.1:2021 (Australia)",
      edition: "2017 / 2021",
      jurisdiction: "AU",
    },
    demand: {
      density: op("5.0", "AS 2118.1:2017 OH2 Table 3.1 (mm/min)"),
      areaOfOperation: op("216", "AS 2118.1:2017 OH2 Area of Operation (m²)"),
      hoseAllowance: op("250", "AS 2118.1:2017 Internal Hose Stream (L/min)"),
      availableFlow: op("1500", "Pump Curve Test Report F-00 (L/min @ 520 kPa)"),
    },
    review: null,
    calculated: true,
  };
}

export function createDemoStructuralForm(): StructuralForm {
  const base = createEmptyStructuralForm();
  return {
    ...base,
    sections: [
      { sectionId: "310UB40.4", description: "Grade 300PLUS Universal Beam (AS/NZS 3679.1:2016, Australia/New Zealand)", massKgPerM: op("40.4", "OneSteel Section Table") },
      { sectionId: "610UB125", description: "Grade 300PLUS Tower Transfer Beam", massKgPerM: op("125.0", "OneSteel Section Table") },
      { sectionId: "310UC118", description: "Grade 300PLUS Perimeter Column", massKgPerM: op("118.0", "OneSteel Section Table") },
    ],
    members: [
      { memberId: "TB-01", sectionId: "610UB125", length: op("9.6", "S-02 Transfer Level Framing Plan") },
      { memberId: "TB-02", sectionId: "610UB125", length: op("9.6", "S-02 Transfer Level Framing Plan") },
      { memberId: "C-01", sectionId: "310UC118", length: op("4.2", "S-01 Ground Column Schedule") },
      { memberId: "C-02", sectionId: "310UC118", length: op("4.2", "S-01 Ground Column Schedule") },
      { memberId: "RF-01", sectionId: "310UB40.4", length: op("12.0", "S-10 Roof Plant Framing") },
    ],
    barLibrary: [
      { diameterMm: "16", massKgPerM: op("1.58", "AS/NZS 4671:2019 N16") },
      { diameterMm: "20", massKgPerM: op("2.47", "AS/NZS 4671:2019 N20") },
    ],
    bars: [
      { mark: "B101", diameterMm: "20", count: "48", cutLength: op("6.4", "S-05 Shear Core Starter Schedule") },
      { mark: "B102", diameterMm: "16", count: "120", cutLength: op("3.2", "S-06 Slab Edge & Retaining Ties") },
    ],
    loadCases: [
      { caseId: "G", description: "Permanent Dead Load (PT Slab + Facade)", unit: "kN", magnitude: "420", massKg: "", gravityMPerS2: "", sourceReference: "S-00 Load Schedule" },
      { caseId: "Q", description: "Imposed Office Live Load (3.0 kPa)", unit: "kN", magnitude: "185", massKg: "", gravityMPerS2: "", sourceReference: "AS/NZS 1170.1:2002" },
      { caseId: "Wu", description: "Ultimate Wind Action (Region B)", unit: "kN", magnitude: "95", massKg: "", gravityMPerS2: "", sourceReference: "AS/NZS 1170.2:2021" },
    ],
    combinations: [
      { combinationId: "ULS-1", description: "AS/NZS 1170.0:2002 (Australia/New Zealand) Gravity 1.2G + 1.5Q" },
      { combinationId: "ULS-2", description: "AS/NZS 1170.0:2002 (Australia/New Zealand) Wind 1.2G + Wu + 0.4Q" },
    ],
    combinationFactors: [
      { combinationId: "ULS-1", caseId: "G", factor: op("1.2", "AS/NZS 1170.0:2002 §4.2.2") },
      { combinationId: "ULS-1", caseId: "Q", factor: op("1.5", "AS/NZS 1170.0:2002 §4.2.2") },
      { combinationId: "ULS-2", caseId: "G", factor: op("1.2", "AS/NZS 1170.0:2002 §4.2.2") },
      { combinationId: "ULS-2", caseId: "Wu", factor: op("1.0", "AS/NZS 1170.0:2002 §4.2.2") },
      { combinationId: "ULS-2", caseId: "Q", factor: op("0.4", "AS/NZS 1170.0:2002 §4.2.2") },
    ],
    modelNodes: [
      { nodeId: "N1", x: "0", y: "0", z: "0" },
      { nodeId: "N2", x: "0", y: "6", z: "0" },
      { nodeId: "N3", x: "12", y: "6", z: "0" },
      { nodeId: "N4", x: "12", y: "0", z: "0" },
    ],
    modelMembers: [
      { memberId: "C-01", startNodeId: "N1", endNodeId: "N2" },
      { memberId: "RF-01", startNodeId: "N2", endNodeId: "N3" },
      { memberId: "C-02", startNodeId: "N4", endNodeId: "N3" },
    ],
    calculated: true,
  };
}

export function createDemoPlumbingForm(): PlumbingForm {
  const base = createEmptyPlumbingForm();
  return {
    ...base,
    pipeRuns: [
      { id: "CW-RISER-1", material: "Copper Type B", nominalDiameterMm: op("50", "H-01 Hydraulic Riser Diagram"), lengthM: op("84", "H-01 Vertical Core Riser"), fittings: op("14", "H-01 Isolation & Tees"), insulationLengthM: op("84", "H-01 Lagging Spec") },
      { id: "HW-FLOW-1", material: "Copper Type B", nominalDiameterMm: op("32", "H-02 Hot Water Reticulation"), lengthM: op("80", "H-02 Floor Branches"), fittings: op("22", "H-02 Elbows & Valves"), insulationLengthM: op("80", "NCC 2022 Sec J Insulation (Australia)") },
    ],
    fixtures: [
      { id: "WC-L10", branchId: "B-L10", riserId: "CW-RISER-1", loadingUnits: op("18", "AS/NZS 3500.1:2025 Table 3.2.1 (6 × WC)"), demandFactor: op("0.65", "H-01 Simultaneity") },
      { id: "BASIN-L10", branchId: "B-L10", riserId: "CW-RISER-1", loadingUnits: op("12", "AS/NZS 3500.1:2025 (12 × Basins)"), demandFactor: op("0.65", "H-01 Simultaneity") },
      { id: "KITCHEN-L10", branchId: "B-L10", riserId: "HW-FLOW-1", loadingUnits: op("18", "AS/NZS 3500.1:2025 Tea/Zip Sinks"), demandFactor: op("0.70", "H-01 Simultaneity") },
    ],
    flowRuns: [
      {
        id: "CW-MAIN-CHECK",
        flowLps: op("2.45", "H-01 Probable Simultaneous Demand"),
        internalDiameterMm: op("47.2", "DN50 Type B Copper Bore"),
        lengthM: op("84", "H-01 Core Riser"),
        lossPerMetreKpa: op("0.38", "Hydraulic Friction Chart"),
        maxVelocityMs: op("2.4", "AS/NZS 3500.1:2025 Velocity Cap"),
        fittingEquivalentLengthM: op("14", "Valves & Fittings Allowance"),
        maxPressureLossKpa: op("60", "Booster Pump Head Margin"),
      },
    ],
    drainageRuns: [
      {
        id: "SEW-B1-01",
        upstreamInvertM: op("10.45", "H-05 Basement Invert Level"),
        downstreamInvertM: op("9.90", "H-05 Sewer Connection Pit"),
        lengthM: op("30", "H-05 DN150 Drain Run"),
        minimumGradientOneIn: op("60", "AS/NZS 3500.2:2025 Table 3.4.1"),
        upstreamRunId: "",
      },
    ],
    catchments: [
      { id: "ROOF-TOWER", areaM2: op("405", "A-28 Roof Stormwater Plan"), outletId: "DP-01" },
    ],
    rainfallIntensityMmPerHour: op("165", "BOM 1% AEP 5-Min Intensity (AU)"),
    calculated: true,
  };
}

export function createDemoHvacForm(): DuctForm {
  const base = createEmptyDuctForm();
  return {
    ...base,
    sections: [
      {
        id: "SA-RISER-01",
        shape: "rectangular",
        lengthM: op("42", "M-01 Main Supply Riser"),
        widthM: op("0.90", "M-01 Duct Schedule"),
        heightM: op("0.50", "M-01 Duct Schedule"),
        diameterM: op("", ""),
        includeSheetMass: true,
        sheetMassKgPerM2: op("7.85", "0.95 mm Galv Steel AS 4254.2:2012 (Australia)"),
        includeWrap: true,
        insulationThicknessM: op("0.025", "NCC 2022 Sec J Thermal Wrap (Australia)"),
        longitudinalOverlapM: op("0.05", "SMACNA / AS 4254.2:2012 Seam (Australia)"),
      },
      {
        id: "SA-BRANCH-L10",
        shape: "round",
        lengthM: op("28", "M-10 Floor Spiral Branch"),
        widthM: op("", ""),
        heightM: op("", ""),
        diameterM: op("0.45", "M-10 Duct Schedule"),
        includeSheetMass: true,
        sheetMassKgPerM2: op("6.28", "0.80 mm Spiral Galv Steel"),
        includeWrap: true,
        insulationThicknessM: op("0.025", "NCC 2022 Sec J Thermal Wrap (Australia)"),
        longitudinalOverlapM: op("0.05", "Spiral Wrap Lap"),
      },
    ],
  };
}

export function createDemoRoofForm(): RoofForm {
  return {
    planes: [
      {
        id: "MAIN-NORTH-SLOPE",
        grossPlanAreaM2: "148.0",
        pitchDegrees: "22.5",
        measurementReference: "A-16 Roof Plan (Ruffles AU)",
        pitchReference: "A-17 Elevations (22.5 deg)",
        openings: [
          { id: "SKYLIGHT-01", planAreaM2: "3.2", measurementReference: "A-16 Skylight Penetration" },
        ],
      },
      {
        id: "MAIN-SOUTH-SLOPE",
        grossPlanAreaM2: "106.0",
        pitchDegrees: "22.5",
        measurementReference: "A-16 Roof Plan (Ruffles AU)",
        pitchReference: "A-17 Elevations (22.5 deg)",
        openings: [
          { id: "PLANT-PEN-01", planAreaM2: "3.3", measurementReference: "A-16 Roof Plant Frame" },
        ],
      },
    ],
    calculated: true,
    binding: null,
  };
}

export function createDemoQuantityForm(): QuantityForm {
  return {
    hierarchyId: "AIQS-ANZSMM-HIGHRISE",
    hierarchyRevision: "Rev 2026-Demo",
    nodes: [
      { key: "n-sub", code: "01", label: "Substructure & Raft Footing", parentKey: "" },
      { key: "n-sup", code: "02", label: "Superstructure (PT Slabs, Core & Columns)", parentKey: "" },
      { key: "n-fac", code: "03", label: "Unitised Curtain Wall & Roof", parentKey: "" },
      { key: "n-mep", code: "04", label: "Electrical, Fire, Hydraulic & HVAC Services", parentKey: "" },
    ],
    items: [
      { key: "i-1", reference: "HR-RAFT-CONC", quantity: "312", unit: "m3", evidence: "sample", nodeKey: "n-sub", entityBinding: null },
      { key: "i-2", reference: "HR-SLAB-PT", quantity: "980", unit: "m3", evidence: "sample", nodeKey: "n-sup", entityBinding: null },
      { key: "i-3", reference: "HR-CORE-COLS", quantity: "445", unit: "m3", evidence: "sample", nodeKey: "n-sup", entityBinding: null },
      { key: "i-4", reference: "HR-REBAR-PT", quantity: "234.5", unit: "t", evidence: "sample", nodeKey: "n-sup", entityBinding: null },
      { key: "i-5", reference: "HR-CURTAIN-WALL", quantity: "2835", unit: "m2", evidence: "sample", nodeKey: "n-fac", entityBinding: null },
      { key: "i-6", reference: "HR-ELEC-DEMAND", quantity: "263.3", unit: "kVA", evidence: "sample", nodeKey: "n-mep", entityBinding: null },
      { key: "i-7", reference: "HR-SPRINKLERS", quantity: "338", unit: "no", evidence: "sample", nodeKey: "n-mep", entityBinding: null },
    ],
    binding: null,
    pricing: null,
    calculated: true,
  };
}

export function getDemoWorksheetSeed(industry: IndustryDraftId): Record<string, unknown> | null {
  switch (industry) {
    case "electrical":
      return createDemoElectricalForm();
    case "fire":
      return createDemoFireForm();
    case "structural":
      return createDemoStructuralForm();
    case "plumbing":
      return createDemoPlumbingForm();
    case "hvac":
      return createDemoHvacForm();
    case "roofing":
      return createDemoRoofForm();
    case "quantity-surveying":
      return createDemoQuantityForm();
    default:
      return null;
  }
}
