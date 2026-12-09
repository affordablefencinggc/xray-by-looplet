import { useState, type CSSProperties } from "react";
import {
  analyzeMeterSeries,
  appendConditionAssessment,
  decommissionInstalledAsset,
  evaluateAssetManualsAndWarranties,
  evaluateBmsFeedStatus,
  evaluatePracticalCompletion,
  evaluateSlaEscalation,
  exportCobieSpreadsheetPackage,
  forecastLifecycleRenewals,
  generatePreventiveWorkOrders,
  queryAssetRegister,
  reconcileSpaceOccupancy,
  reconcileSparePartsLedger,
  resolveScannedCode,
  transitionReactiveWorkOrder,
  type AssetSystem,
  type BmsFeedPoint,
  type ConditionAssessment,
  type ConditionMethod,
  type ConditionScore,
  type ContractSlaPolicy,
  type DisposalMethod,
  type HandoverDefect,
  type InstalledAsset,
  type LifecycleRenewalItem,
  type LocationNode,
  type ManagedSpace,
  type ManualWarrantyLink,
  type MeterReading,
  type ReactiveWorkOrder,
  type ScannableWorkOrder,
  type SlaPriority,
  type SparePartStock,
  type StockConsumptionTx,
  type ViewerRole,
} from "./operationsFm";

const LOCATIONS: readonly LocationNode[] = [
  {
    spaceId: "SP-L1-PLANT",
    site: "North Campus",
    building: "Block A",
    level: "L1",
    spaceName: "Main Plant Room",
    floorAreaM2: 64,
  },
  {
    spaceId: "SP-L2-ADMIN",
    site: "North Campus",
    building: "Block A",
    level: "L2",
    spaceName: "Admin Suite",
    floorAreaM2: 120,
  },
  {
    spaceId: "SP-EXT-YARD",
    site: "North Campus",
    building: "External",
    level: "Ground",
    spaceName: "Service Yard",
    floorAreaM2: 85,
  },
];

const INITIAL_ASSETS: readonly InstalledAsset[] = [
  {
    assetId: "AST-HVAC-01",
    tag: "AHU-01",
    name: "Roof Air Handling Unit 01",
    system: "HVAC",
    spaceId: "SP-L1-PLANT",
    qrCode: "QR-AHU-01",
    status: "active",
  },
  {
    assetId: "AST-ELEC-02",
    tag: "MSB-01",
    name: "Main Switchboard 01",
    system: "Electrical",
    spaceId: "SP-L1-PLANT",
    qrCode: "QR-MSB-01",
    status: "active",
  },
  {
    assetId: "AST-FIRE-03",
    tag: "FIP-01",
    name: "Fire Indicator Panel",
    system: "Fire",
    spaceId: "SP-L2-ADMIN",
    qrCode: "QR-FIP-01",
    status: "active",
  },
  {
    assetId: "AST-HYD-99",
    tag: "PMP-OLD",
    name: "Decommissioned Booster Pump",
    system: "Hydraulic",
    spaceId: "SP-EXT-YARD",
    qrCode: "QR-PMP-99",
    status: "retired",
  },
];

const MANUAL_LINKS: readonly ManualWarrantyLink[] = [
  {
    assetId: "AST-HVAC-01",
    manualId: "OM-AHU-2025",
    manualRevision: "Rev B",
    warrantyStart: "2025-01-15",
    warrantyEnd: "2026-12-20",
    vendor: "Temperzone",
    isCurrent: true,
  },
  {
    assetId: "AST-ELEC-02",
    manualId: "OM-MSB-2024",
    manualRevision: "Rev A",
    warrantyStart: "2024-03-01",
    warrantyEnd: "2026-03-01",
    vendor: "Schneider Electric",
    isCurrent: true,
  },
  {
    assetId: "AST-FIRE-03",
    manualId: "OM-FIP-2025",
    manualRevision: "Rev C",
    warrantyStart: "2025-06-01",
    warrantyEnd: "2028-06-01",
    vendor: "Ampac",
    isCurrent: true,
  },
];

const INITIAL_DEFECTS: readonly HandoverDefect[] = [
  {
    defectId: "DEF-01",
    assetId: "AST-HVAC-01",
    title: "Condensate drain trap requires insulation wrap",
    severity: "minor",
    status: "open",
  },
  {
    defectId: "DEF-02",
    assetId: "AST-FIRE-03",
    title: "Zone 2 mimic LED label missing",
    severity: "critical",
    status: "rectified",
  },
];

const INITIAL_CONDITION_HISTORY: readonly ConditionAssessment[] = [
  {
    inspectionId: "INSP-001",
    assetId: "AST-HVAC-01",
    method: "visual",
    inspectedOn: "2026-03-10",
    score: 4,
    evidenceRef: "photo://ahu-01-march.jpg",
    inspector: "J. Patel",
  },
  {
    inspectionId: "INSP-002",
    assetId: "AST-HVAC-01",
    method: "vibration",
    inspectedOn: "2026-09-14",
    score: 3,
    evidenceRef: "csv://ahu-01-vib-sep.csv",
    inspector: "M. Chen",
  },
];

const SPARE_PARTS: readonly SparePartStock[] = [
  {
    partId: "PART-FLT-400",
    name: "F7 Bag Filter 592x592",
    unit: "ea",
    initialQty: 12,
    reorderThreshold: 4,
  },
  {
    partId: "PART-BELT-B42",
    name: "Drive V-Belt B42",
    unit: "ea",
    initialQty: 5,
    reorderThreshold: 2,
  },
];

const SCANNABLE_WORK_ORDERS: readonly ScannableWorkOrder[] = [
  {
    woId: "WO-R-101",
    assetId: "AST-HVAC-01",
    description: "Replace supply fan drive belt and check pulley alignment",
    state: "in-progress",
    costNote: "Contract rate $420 AUD + $65 parts",
    estimatedCostAud: 485,
  },
  {
    woId: "WO-R-099",
    assetId: "AST-HYD-99",
    description: "Final isolation & pump flush prior to disposal",
    state: "verified",
    costNote: "Disposed under manifest DISP-2026-04 ($310 AUD)",
    estimatedCostAud: 310,
  },
];

const BASE_SPACES: readonly ManagedSpace[] = [
  {
    spaceId: "SP-L2-ADMIN",
    name: "Admin Suite",
    floorAreaM2: 120,
    targetM2PerPerson: 10,
    assignedOccupants: 10,
  },
  {
    spaceId: "SP-L1-PLANT",
    name: "Main Plant Room",
    floorAreaM2: 64,
    targetM2PerPerson: 32,
    assignedOccupants: 2,
  },
];

const BASE_METER_START_MS = Date.UTC(2026, 11, 1, 0, 0, 0);
const METER_READINGS: readonly MeterReading[] = [
  { timestampMs: BASE_METER_START_MS, value: 42.5, unit: "kWh" },
  { timestampMs: BASE_METER_START_MS + 15 * 60_000, value: 44.1, unit: "kWh" },
  { timestampMs: BASE_METER_START_MS + 60 * 60_000, value: 41.8, unit: "kWh" },
];

const BMS_BASE_NOW_MS = Date.UTC(2026, 11, 6, 4, 0, 0);
const INITIAL_BMS_FEEDS: readonly BmsFeedPoint[] = [
  {
    pointId: "BMS-SAT-01",
    label: "AHU-01 Supply Air Temp",
    value: 14.2,
    unit: "degC",
    connected: true,
    lastReadingMs: BMS_BASE_NOW_MS - 30_000,
    maxAgeMs: 120_000,
  },
  {
    pointId: "BMS-CHW-02",
    label: "Chilled Water Flow",
    value: 3.8,
    unit: "L/s",
    connected: true,
    lastReadingMs: BMS_BASE_NOW_MS - 480_000,
    maxAgeMs: 120_000,
  },
  {
    pointId: "BMS-FIP-03",
    label: "FIP Modbus Gateway",
    value: 0,
    unit: "state",
    connected: false,
    lastReadingMs: BMS_BASE_NOW_MS - 600_000,
    maxAgeMs: 60_000,
  },
];

const SLA_POLICIES: Readonly<Record<string, ContractSlaPolicy>> = {
  "CTR-HVAC-2026": { P1Hours: 4, P2Hours: 16, P3Hours: 40 },
};

const RENEWAL_ITEMS: readonly LifecycleRenewalItem[] = [
  {
    assetId: "AST-HVAC-01",
    name: "Roof Air Handling Unit 01",
    conditionScore: 3,
    remainingLifeYears: 5,
    baseReplacementAud: 48000,
    escalationPctPerYr: 3.5,
  },
  {
    assetId: "AST-ELEC-02",
    name: "Main Switchboard 01",
    conditionScore: 4,
    remainingLifeYears: 8,
    baseReplacementAud: 32000,
    escalationPctPerYr: 3.5,
  },
];

const sectionStyle: CSSProperties = {
  border: "1px solid var(--color-line, #d4cbb8)",
  borderRadius: "8px",
  padding: "0.75rem",
  marginBottom: "0.75rem",
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
  boxSizing: "border-box",
};

const actionsRowStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.5rem",
  alignItems: "center",
  minWidth: 0,
  maxWidth: "100%",
};

const controlStyle: CSSProperties = {
  boxSizing: "border-box",
  maxWidth: "100%",
  minWidth: 0,
};

const tableWrapStyle: CSSProperties = {
  overflowX: "auto",
  maxWidth: "100%",
};

export function OperationsFmPanel() {
  // O-01
  const [filterAssetId, setFilterAssetId] = useState("");
  const [filterSpaceId, setFilterSpaceId] = useState("");
  const [filterSystem, setFilterSystem] = useState<AssetSystem | "">("");

  // O-02
  const [warrantyAsOf, setWarrantyAsOf] = useState("2026-12-06");

  // O-03
  const [defects, setDefects] = useState<readonly HandoverDefect[]>(INITIAL_DEFECTS);

  // O-04
  const [pmIntervalDays, setPmIntervalDays] = useState("30");
  const [pmHorizonDay, setPmHorizonDay] = useState("90");

  // O-05
  const [reactiveWo, setReactiveWo] = useState<ReactiveWorkOrder>({
    woId: "WO-R-501",
    assetId: "AST-HVAC-01",
    description: "Inspect damper actuator hunting on AHU-01",
    state: "requested",
    history: [{ state: "requested", actor: "Facility Desk" }],
  });
  const [woActor, setWoActor] = useState("Tech Priya");
  const [woNote, setWoNote] = useState("Replaced actuator linkage and calibrated");
  const [woError, setWoError] = useState<string | null>(null);

  // O-06
  const [condHistory, setCondHistory] = useState<readonly ConditionAssessment[]>(
    INITIAL_CONDITION_HISTORY,
  );
  const [condMethod, setCondMethod] = useState<ConditionMethod>("thermography");
  const [condDate, setCondDate] = useState("2026-12-05");
  const [condScore, setCondScore] = useState<ConditionScore>(4);
  const [condEvidence, setCondEvidence] = useState("ir://ahu-01-dec.png");
  const [condInspector, setCondInspector] = useState("R. Singh");
  const [condError, setCondError] = useState<string | null>(null);

  // O-07
  const [stockTxs, setStockTxs] = useState<readonly StockConsumptionTx[]>([
    { txId: "TX-01", partId: "PART-FLT-400", workOrderId: "WO-R-501", qty: 4 },
  ]);
  const [consumePartId, setConsumePartId] = useState("PART-FLT-400");
  const [consumeQtyText, setConsumeQtyText] = useState("10");

  // O-08
  const [scanCode, setScanCode] = useState("QR-AHU-01");
  const [viewerRole, setViewerRole] = useState<ViewerRole>("guest");

  // O-09
  const [adminAreaText, setAdminAreaText] = useState("120");
  const [adminOccupantsText, setAdminOccupantsText] = useState("14");

  // O-10
  const [meterAsOfDate, setMeterAsOfDate] = useState("2026-12-06");
  const [meterCalValidDays, setMeterCalValidDays] = useState("180");

  // O-11
  const [bmsFeeds, setBmsFeeds] = useState<readonly BmsFeedPoint[]>(INITIAL_BMS_FEEDS);
  const [bmsAgeOffsetSec, setBmsAgeOffsetSec] = useState("0");

  // O-12
  const [slaPriority, setSlaPriority] = useState<SlaPriority>("P1");
  const [slaEvaluatedIso, setSlaEvaluatedIso] = useState("2026-12-04T15:00:00Z");

  // O-13
  const [renewalBaseYear, setRenewalBaseYear] = useState("2026");
  const [renewalEscPct, setRenewalEscPct] = useState("3.5");

  // O-14
  const [decommResult, setDecommResult] = useState<ReturnType<
    typeof decommissionInstalledAsset
  > | null>(null);
  const [decommDate, setDecommDate] = useState("2026-12-06");
  const [decommMethod, setDecommMethod] = useState<DisposalMethod>("recycle");
  const [decommManifest, setDecommManifest] = useState("EPA-MAN-2026-884");
  const [decommError, setDecommError] = useState<string | null>(null);

  // O-15: COBie v2.4 SpreadsheetML / CSV Export (FM-GAP-01)
  const [cobieLastExport, setCobieLastExport] = useState<string | null>(null);
  const cobiePackage = exportCobieSpreadsheetPackage({
    facilityName: "Block A & Plant",
    siteName: "North Campus",
    projectName: "X-Ray FM Handover",
    createdBy: "fm@xray.example",
    createdOnIso: "2026-12-06T00:00:00Z",
    locations: LOCATIONS,
    assets: INITIAL_ASSETS,
    manuals: MANUAL_LINKS,
    pmPlans: [
      {
        planId: "PM-AHU-Q",
        assetId: "AST-HVAC-01",
        taskTitle: "Filter check & coil wash",
        intervalDays: Number.isSafeInteger(Number(pmIntervalDays)) && Number(pmIntervalDays) >= 1 ? Number(pmIntervalDays) : 30,
        firstDueDay: 0,
        horizonDay: Number.isSafeInteger(Number(pmHorizonDay)) && Number(pmHorizonDay) >= 0 ? Number(pmHorizonDay) : 90,
      },
    ],
    spares: SPARE_PARTS,
  });

  const triggerBlobDownload = (content: string, mimeType: string, filename: string) => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setCobieLastExport(filename);
  };

  // Derived O-01
  const registerResult = queryAssetRegister(INITIAL_ASSETS, LOCATIONS, {
    assetId: filterAssetId || undefined,
    spaceId: filterSpaceId || undefined,
    system: filterSystem || undefined,
  });

  // Derived O-02
  let warrantyReport: ReturnType<typeof evaluateAssetManualsAndWarranties> | null = null;
  let warrantyError: string | null = null;
  try {
    warrantyReport = evaluateAssetManualsAndWarranties(INITIAL_ASSETS, MANUAL_LINKS, warrantyAsOf);
  } catch (err) {
    warrantyError = err instanceof Error ? err.message : String(err);
  }

  // Derived O-03
  const pcReport = evaluatePracticalCompletion(INITIAL_ASSETS, defects);
  const toggleDefectClosed = (defectId: string) => {
    setDefects((prev) =>
      prev.map((d) =>
        d.defectId === defectId
          ? { ...d, status: d.status === "verified-closed" ? "open" : "verified-closed" }
          : d,
      ),
    );
  };

  // Derived O-04
  let pmWorkOrders: ReturnType<typeof generatePreventiveWorkOrders> | null = null;
  let pmError: string | null = null;
  try {
    pmWorkOrders = generatePreventiveWorkOrders(
      [
        {
          planId: "PM-AHU-Q",
          assetId: "AST-HVAC-01",
          taskTitle: "Filter check & coil wash",
          intervalDays: Number(pmIntervalDays),
          firstDueDay: 0,
          horizonDay: Number(pmHorizonDay),
        },
      ],
      INITIAL_ASSETS.map((a) => a.assetId),
    );
  } catch (err) {
    pmError = err instanceof Error ? err.message : String(err);
  }

  // Handler O-05
  const handleWoStep = (nextState: ReactiveWorkOrder["state"]) => {
    try {
      const updated = transitionReactiveWorkOrder(reactiveWo, nextState, woActor, woNote);
      setReactiveWo(updated);
      setWoError(null);
    } catch (err) {
      setWoError(err instanceof Error ? err.message : String(err));
    }
  };

  // Handler O-06
  const handleAppendCondition = () => {
    try {
      const nextId = `INSP-${String(condHistory.length + 1).padStart(3, "0")}`;
      const updated = appendConditionAssessment(
        condHistory,
        {
          inspectionId: nextId,
          assetId: "AST-HVAC-01",
          method: condMethod,
          inspectedOn: condDate,
          score: condScore,
          evidenceRef: condEvidence,
          inspector: condInspector,
        },
        INITIAL_ASSETS.map((a) => a.assetId),
      );
      setCondHistory(updated);
      setCondError(null);
    } catch (err) {
      setCondError(err instanceof Error ? err.message : String(err));
    }
  };

  // Derived + handler O-07
  let partsError: string | null = null;
  let partsReport: ReturnType<typeof reconcileSparePartsLedger> | null = null;
  try {
    partsReport = reconcileSparePartsLedger(SPARE_PARTS, stockTxs, ["WO-R-501", "WO-R-101"]);
  } catch (err) {
    partsError = err instanceof Error ? err.message : String(err);
  }
  const handleConsumeStock = () => {
    const qty = Number(consumeQtyText);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setStockTxs((prev) => [
      ...prev,
      {
        txId: `TX-${String(prev.length + 1).padStart(2, "0")}`,
        partId: consumePartId,
        workOrderId: "WO-R-501",
        qty,
      },
    ]);
  };

  // Derived O-08
  let scanResult: ReturnType<typeof resolveScannedCode> | null = null;
  let scanError: string | null = null;
  try {
    scanResult = resolveScannedCode(
      scanCode,
      INITIAL_ASSETS,
      MANUAL_LINKS,
      SCANNABLE_WORK_ORDERS,
      viewerRole,
    );
  } catch (err) {
    scanError = err instanceof Error ? err.message : String(err);
  }

  // Derived O-09
  let spaceReport: ReturnType<typeof reconcileSpaceOccupancy> | null = null;
  let spaceError: string | null = null;
  try {
    spaceReport = reconcileSpaceOccupancy(BASE_SPACES, [
      {
        spaceId: "SP-L2-ADMIN",
        floorAreaM2: Number(adminAreaText),
        assignedOccupants: Number(adminOccupantsText),
      },
    ]);
  } catch (err) {
    spaceError = err instanceof Error ? err.message : String(err);
  }

  // Derived O-10
  let meterReport: ReturnType<typeof analyzeMeterSeries> | null = null;
  let meterError: string | null = null;
  try {
    meterReport = analyzeMeterSeries(
      {
        meterId: "MTR-MAIN-kWh",
        unit: "kWh",
        expectedIntervalMin: 15,
        calibratedOn: "2026-01-01",
        calibrationValidDays: Number(meterCalValidDays),
      },
      METER_READINGS,
      meterAsOfDate,
    );
  } catch (err) {
    meterError = err instanceof Error ? err.message : String(err);
  }

  // Derived O-11
  let bmsReport: ReturnType<typeof evaluateBmsFeedStatus> | null = null;
  let bmsError: string | null = null;
  try {
    const offsetSec = Number(bmsAgeOffsetSec);
    if (!Number.isFinite(offsetSec)) throw new Error("BMS age offset must be finite.");
    bmsReport = evaluateBmsFeedStatus(bmsFeeds, BMS_BASE_NOW_MS + offsetSec * 1000);
  } catch (err) {
    bmsError = err instanceof Error ? err.message : String(err);
  }
  const toggleFirstBmsConnected = () => {
    setBmsFeeds((prev) =>
      prev.map((f, idx) => (idx === 0 ? { ...f, connected: !f.connected } : f)),
    );
  };

  // Derived O-12
  let slaReport: ReturnType<typeof evaluateSlaEscalation> | null = null;
  let slaError: string | null = null;
  try {
    slaReport = evaluateSlaEscalation(
      [
        {
          ticketId: "SLA-101",
          contractId: "CTR-HVAC-2026",
          priority: slaPriority,
          openedIso: "2026-12-04T09:00:00Z",
          evaluatedIso: slaEvaluatedIso,
        },
      ],
      SLA_POLICIES,
    );
  } catch (err) {
    slaError = err instanceof Error ? err.message : String(err);
  }

  // Derived O-13
  let renewalReport: ReturnType<typeof forecastLifecycleRenewals> | null = null;
  let renewalError: string | null = null;
  try {
    const esc = Number(renewalEscPct);
    const items = RENEWAL_ITEMS.map((item) => ({ ...item, escalationPctPerYr: esc }));
    renewalReport = forecastLifecycleRenewals(items, Number(renewalBaseYear));
  } catch (err) {
    renewalError = err instanceof Error ? err.message : String(err);
  }

  // Handler O-14
  const handleDecommission = () => {
    try {
      const target = decommResult ? decommResult.asset : INITIAL_ASSETS[1];
      const res = decommissionInstalledAsset(
        target,
        {
          retiredOn: decommDate,
          method: decommMethod,
          manifestRef: decommManifest,
        },
        condHistory.length + 2,
      );
      setDecommResult(res);
      setDecommError(null);
    } catch (err) {
      setDecommError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className="operations-fm-panel"
      data-operations-fm-panel="true"
      style={{ maxWidth: "100%", minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h3>Operations, Facilities &amp; Asset Management (O-01..O-15)</h3>
      <p>
        Draft operational register, handover, COBie v2.4 export, maintenance, space, telemetry, SLA,
        and renewal checks for review.
      </p>

      <aside
        data-o-authority-note="true"
        style={{
          ...sectionStyle,
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong> ISO 19650-3:2020, BS 1192-4:2014 / COBie v2.4, ISO 55000:2024,
        AS/NZS 3666.2:2011 (Australia/New Zealand) HVAC microbial control, AS 1851:2012 (Australia)
        routine fire service, IPWEA IIMM (2020, Australia/New Zealand), PCA Method of Measurement
        (2008, Australia), and state Annual Fire Safety Statement (AFSS NSW) / Annual Essential
        Safety Measures Report (AESMR Victoria) / QFES occupier logbooks.{" "}
        <strong>New Zealand:</strong> Building Act 2004 (New Zealand) Building Warrant of Fitness
        (BWoF Form 12) &amp; Specified Systems (SS1–SS16) via IQP Form 12A lodged with Territorial
        Authority / BCA, NZS 4515:2009 / NZS 4541:2020 / NZS 4510:2022 / NZS 4512:2021 (New
        Zealand) testing, and PCNZ / PINZ Measurement Guide (New Zealand). Do not apply
        Australia-only AS 1851 to New Zealand facilities. This module is a draft operational
        reference aid only and does not certify AFSS, AESMR, BWoF, or IQP Form 12A status without
        independent qualified review.
      </aside>

      {/* O-15: COBie v2.4 Spreadsheet Package Export (FM-GAP-01) */}
      <section data-o-cobie-export="true" style={sectionStyle}>
        <h4>O-15: COBie v2.4 Handover Spreadsheet Package Export</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <button
            type="button"
            className="pill"
            data-o-cobie-download-xml="true"
            onClick={() =>
              triggerBlobDownload(
                cobiePackage.spreadsheetMlXml,
                "application/vnd.ms-excel;charset=utf-8",
                "xray-cobie-v2.4-handover.xml",
              )
            }
          >
            Export COBie v2.4 Workbook (.xml)
          </button>
          <button
            type="button"
            className="pill"
            data-o-cobie-download-csv="true"
            onClick={() =>
              triggerBlobDownload(
                cobiePackage.combinedCsvBundle,
                "text/csv;charset=utf-8",
                "xray-cobie-v2.4-sheets.csv",
              )
            }
          >
            Export COBie v2.4 CSV Bundle (.csv)
          </button>
        </div>
        <p
          role="status"
          data-o-cobie-status={cobieLastExport ?? "ready"}
          data-o-cobie-sheets={cobiePackage.sheetNames.length}
          data-o-cobie-rows={cobiePackage.totalEntityRows}
        >
          {cobiePackage.version} · {cobiePackage.sheetNames.length} tabs (
          {cobiePackage.sheetNames.join(", ")}) · {cobiePackage.totalEntityRows} entity rows (
          {cobiePackage.sheetCounts.Component} components, {cobiePackage.sheetCounts.Space} spaces,{" "}
          {cobiePackage.sheetCounts.Document} documents, {cobiePackage.sheetCounts.Spare} spares,{" "}
          {cobiePackage.sheetCounts.Job} jobs)
          {cobieLastExport ? ` · Last downloaded: ${cobieLastExport}` : ""}.
        </p>
      </section>

      {/* O-01 */}
      <section data-o01-panel="true" style={sectionStyle}>
        <h4>O-01: Asset register and location hierarchy</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Asset ID
            <input
              aria-label="Filter asset ID"
              value={filterAssetId}
              onChange={(e) => setFilterAssetId(e.target.value)}
              placeholder="e.g. AST-HVAC-01"
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Space
            <select
              aria-label="Filter space"
              value={filterSpaceId}
              onChange={(e) => setFilterSpaceId(e.target.value)}
              style={controlStyle}
            >
              <option value="">All spaces</option>
              {LOCATIONS.map((loc) => (
                <option key={loc.spaceId} value={loc.spaceId}>
                  {loc.spaceName}
                </option>
              ))}
            </select>
          </label>
          <label style={controlStyle}>
            System
            <select
              aria-label="Filter system"
              value={filterSystem}
              onChange={(e) => setFilterSystem(e.target.value as AssetSystem | "")}
              style={controlStyle}
            >
              <option value="">All systems</option>
              <option value="HVAC">HVAC</option>
              <option value="Electrical">Electrical</option>
              <option value="Hydraulic">Hydraulic</option>
              <option value="Fire">Fire</option>
              <option value="Envelope">Envelope</option>
            </select>
          </label>
        </div>
        <p role="status" data-o01-count={registerResult.assets.length}>
          Matching installed assets: {registerResult.assets.length}
        </p>
        <ul>
          {registerResult.assets.map((a) => (
            <li key={a.assetId}>
              <strong>{a.assetId}</strong> ({a.system}, {a.status}) — {a.name} · {a.locationPath}
            </li>
          ))}
        </ul>
      </section>

      {/* O-02 */}
      <section data-o02-panel="true" style={sectionStyle}>
        <h4>O-02: O&amp;M manuals and warranties</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            As-of date (YYYY-MM-DD)
            <input
              aria-label="Warranty as-of date"
              value={warrantyAsOf}
              onChange={(e) => setWarrantyAsOf(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {warrantyError && <p role="alert">{warrantyError}</p>}
        {warrantyReport && (
          <ul data-o02-count={warrantyReport.records.length}>
            {warrantyReport.records.map((r) => (
              <li key={r.assetId} data-o02-status={r.warrantyStatus}>
                <strong>{r.assetId}</strong> ({r.manualId} {r.manualRevision}, {r.vendor}):{" "}
                {r.warrantyStatus} ({r.daysRemaining} days remaining, ends {r.warrantyEnd})
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* O-03 */}
      <section data-o03-panel="true" style={sectionStyle}>
        <h4>O-03: Commissioning and practical completion</h4>
        <p
          role="status"
          data-o03-ready={String(pcReport.readyForPracticalCompletion)}
          data-o03-open-count={pcReport.openDefects.length}
        >
          Ready for practical completion: {pcReport.readyForPracticalCompletion ? "Yes" : "No"} ·
          Open defects: {pcReport.openDefects.length} (Critical: {pcReport.criticalOpenCount}, Minor:{" "}
          {pcReport.minorOpenCount})
        </p>
        <div className="settings-actions" style={actionsRowStyle}>
          {defects.map((d) => (
            <button
              key={d.defectId}
              type="button"
              className="pill"
              onClick={() => toggleDefectClosed(d.defectId)}
            >
              {d.defectId} ({d.severity}, {d.status}) — Toggle closed
            </button>
          ))}
        </div>
      </section>

      {/* O-04 */}
      <section data-o04-panel="true" style={sectionStyle}>
        <h4>O-04: Preventive maintenance plans</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Interval (days)
            <input
              type="number"
              aria-label="PM interval days"
              value={pmIntervalDays}
              onChange={(e) => setPmIntervalDays(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Horizon (day)
            <input
              type="number"
              aria-label="PM horizon day"
              value={pmHorizonDay}
              onChange={(e) => setPmHorizonDay(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {pmError && <p role="alert">{pmError}</p>}
        {pmWorkOrders && (
          <p role="status" data-o04-count={pmWorkOrders.length}>
            Generated {pmWorkOrders.length} due work order(s):{" "}
            {pmWorkOrders.map((w) => `${w.woId} (day ${w.dueDay})`).join(", ")}
          </p>
        )}
      </section>

      {/* O-05 */}
      <section data-o05-panel="true" style={sectionStyle}>
        <h4>O-05: Reactive work orders</h4>
        <p role="status" data-o05-state={reactiveWo.state}>
          {reactiveWo.woId}: state <strong>{reactiveWo.state}</strong>
          {reactiveWo.assignee ? ` · assignee: ${reactiveWo.assignee}` : ""}
          {reactiveWo.completionNote ? ` · note: ${reactiveWo.completionNote}` : ""}
          {reactiveWo.verifier ? ` · verifier: ${reactiveWo.verifier}` : ""}
        </p>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Actor / Assignee
            <input
              aria-label="Work order actor"
              value={woActor}
              onChange={(e) => setWoActor(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Completion note
            <input
              aria-label="Work order note"
              value={woNote}
              onChange={(e) => setWoNote(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        <div className="settings-actions" style={{ ...actionsRowStyle, marginTop: "0.4rem" }}>
          <button type="button" className="pill" onClick={() => handleWoStep("assigned")}>
            Step: assigned
          </button>
          <button type="button" className="pill" onClick={() => handleWoStep("in-progress")}>
            Step: in-progress
          </button>
          <button type="button" className="pill" onClick={() => handleWoStep("completed")}>
            Step: completed
          </button>
          <button type="button" className="pill" onClick={() => handleWoStep("verified")}>
            Step: verified
          </button>
        </div>
        {woError && (
          <p role="alert" data-o05-error="true">
            {woError}
          </p>
        )}
      </section>

      {/* O-06 */}
      <section data-o06-panel="true" style={sectionStyle}>
        <h4>O-06: Condition inspection and history</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Method
            <select
              aria-label="Condition method"
              value={condMethod}
              onChange={(e) => setCondMethod(e.target.value as ConditionMethod)}
              style={controlStyle}
            >
              <option value="visual">visual</option>
              <option value="thermography">thermography</option>
              <option value="vibration">vibration</option>
              <option value="ultrasonic">ultrasonic</option>
            </select>
          </label>
          <label style={controlStyle}>
            Date
            <input
              aria-label="Condition date"
              value={condDate}
              onChange={(e) => setCondDate(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Score (1-5)
            <select
              aria-label="Condition score"
              value={String(condScore)}
              onChange={(e) => setCondScore(Number(e.target.value) as ConditionScore)}
              style={controlStyle}
            >
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
              <option value="4">4</option>
              <option value="5">5</option>
            </select>
          </label>
          <label style={controlStyle}>
            Evidence ref
            <input
              aria-label="Condition evidence ref"
              value={condEvidence}
              onChange={(e) => setCondEvidence(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Inspector
            <input
              aria-label="Condition inspector"
              value={condInspector}
              onChange={(e) => setCondInspector(e.target.value)}
              style={controlStyle}
            />
          </label>
          <button type="button" className="pill" onClick={handleAppendCondition}>
            Append inspection
          </button>
        </div>
        {condError && <p role="alert">{condError}</p>}
        <ul data-o06-count={condHistory.length}>
          {condHistory.map((c) => (
            <li key={c.inspectionId}>
              {c.inspectedOn} · <strong>{c.inspectionId}</strong> ({c.method}) score {c.score}/5 ·{" "}
              {c.evidenceRef} by {c.inspector}
            </li>
          ))}
        </ul>
      </section>

      {/* O-07 */}
      <section data-o07-panel="true" style={sectionStyle}>
        <h4>O-07: Spare parts and maintenance inventory</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Part
            <select
              aria-label="Spare part"
              value={consumePartId}
              onChange={(e) => setConsumePartId(e.target.value)}
              style={controlStyle}
            >
              {SPARE_PARTS.map((p) => (
                <option key={p.partId} value={p.partId}>
                  {p.partId} ({p.name})
                </option>
              ))}
            </select>
          </label>
          <label style={controlStyle}>
            Consume qty
            <input
              type="number"
              step="any"
              aria-label="Consume spare part qty"
              value={consumeQtyText}
              onChange={(e) => setConsumeQtyText(e.target.value)}
              style={controlStyle}
            />
          </label>
          <button type="button" className="pill" onClick={handleConsumeStock}>
            Record consumption
          </button>
        </div>
        {partsError && <p role="alert">{partsError}</p>}
        {partsReport && (
          <div data-o07-refused={partsReport.refusedTransactions.length}>
            <div style={tableWrapStyle}>
              <table>
                <thead>
                  <tr>
                    <th>Part</th>
                    <th>Initial</th>
                    <th>Consumed</th>
                    <th>Ending</th>
                    <th>Reorder</th>
                  </tr>
                </thead>
                <tbody>
                  {partsReport.parts.map((p) => (
                    <tr key={p.partId}>
                      <td>{p.partId}</td>
                      <td>{p.initialQty}</td>
                      <td>{p.consumedQty}</td>
                      <td>{p.endingQty}</td>
                      <td>{p.reorderNeeded ? "REORDER" : "OK"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {partsReport.refusedTransactions.length > 0 && (
              <p role="alert" data-o07-refusal-msg="true">
                Refused: {partsReport.refusedTransactions.map((r) => r.reason).join(" | ")}
              </p>
            )}
          </div>
        )}
      </section>

      {/* O-08 */}
      <section data-o08-panel="true" style={sectionStyle}>
        <h4>O-08: QR/barcode field lookup</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Scanned QR code
            <input
              aria-label="Scanned QR code"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Viewer role
            <select
              aria-label="QR viewer role"
              value={viewerRole}
              onChange={(e) => setViewerRole(e.target.value as ViewerRole)}
              style={controlStyle}
            >
              <option value="guest">guest</option>
              <option value="field-tech">field-tech</option>
              <option value="supervisor">supervisor</option>
            </select>
          </label>
          <button type="button" className="pill" onClick={() => setScanCode("QR-PMP-99")}>
            Scan retired pump (QR-PMP-99)
          </button>
        </div>
        {scanError && <p role="alert">{scanError}</p>}
        {scanResult && (
          <div data-o08-role={scanResult.viewerRole} data-o08-status={scanResult.asset.status}>
            <p>
              Asset: <strong>{scanResult.asset.assetId}</strong> ({scanResult.asset.name}) · status:{" "}
              {scanResult.asset.status} · manuals: {scanResult.manuals.length} · work orders:{" "}
              {scanResult.workOrders.length} · cost restricted:{" "}
              {String(scanResult.costRestricted)}
            </p>
          </div>
        )}
      </section>

      {/* O-09 */}
      <section data-o09-panel="true" style={sectionStyle}>
        <h4>O-09: Space and occupancy management</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Admin Suite area (m2)
            <input
              type="number"
              aria-label="Admin suite area m2"
              value={adminAreaText}
              onChange={(e) => setAdminAreaText(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Admin Suite occupants
            <input
              type="number"
              aria-label="Admin suite occupants"
              value={adminOccupantsText}
              onChange={(e) => setAdminOccupantsText(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {spaceError && <p role="alert">{spaceError}</p>}
        {spaceReport && (
          <div
            data-o09-total-area={spaceReport.totalFloorAreaM2}
            data-o09-utilization={String(spaceReport.spaces[0]?.utilizationPct ?? "null")}
          >
            <p role="status">
              Total floor area: {spaceReport.totalFloorAreaM2} m2 · Total occupants:{" "}
              {spaceReport.totalAssignedOccupants}/{spaceReport.totalMaxCapacity}
            </p>
            <ul>
              {spaceReport.spaces.map((sp) => (
                <li key={sp.spaceId}>
                  <strong>{sp.name}</strong>: {sp.assignedOccupants}/{sp.maxCapacity} occupants (
                  {sp.utilizationPct === null ? "N/A" : `${sp.utilizationPct}%`})
                  {sp.overCapacity ? " [OVER CAPACITY]" : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* O-10 */}
      <section data-o10-panel="true" style={sectionStyle}>
        <h4>O-10: Metering and performance trends</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Meter evaluation date
            <input
              aria-label="Meter evaluation date"
              value={meterAsOfDate}
              onChange={(e) => setMeterAsOfDate(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Calibration valid days
            <input
              type="number"
              aria-label="Meter calibration valid days"
              value={meterCalValidDays}
              onChange={(e) => setMeterCalValidDays(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {meterError && <p role="alert">{meterError}</p>}
        {meterReport && (
          <p
            role="status"
            data-o10-gaps={meterReport.gaps.length}
            data-o10-calibration-expired={String(meterReport.calibrationExpired)}
          >
            Readings: {meterReport.count} {meterReport.unit} · avg:{" "}
            {meterReport.averageValue ?? "N/A"} · gaps: {meterReport.gaps.length} · calibration
            expired: {String(meterReport.calibrationExpired)} ({meterReport.daysSinceCalibration}{" "}
            days since calibration)
          </p>
        )}
      </section>

      {/* O-11 */}
      <section data-o11-panel="true" style={sectionStyle}>
        <h4>O-11: Sensor/BMS integrations</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Clock offset (sec)
            <input
              type="number"
              aria-label="BMS clock offset sec"
              value={bmsAgeOffsetSec}
              onChange={(e) => setBmsAgeOffsetSec(e.target.value)}
              style={controlStyle}
            />
          </label>
          <button type="button" className="pill" onClick={toggleFirstBmsConnected}>
            Toggle AHU-01 feed connection
          </button>
        </div>
        {bmsError && <p role="alert">{bmsError}</p>}
        {bmsReport && (
          <div
            data-o11-current-count={bmsReport.currentCount}
            data-o11-stale-count={bmsReport.staleCount}
            data-o11-disconnected-count={bmsReport.disconnectedCount}
          >
            <ul>
              {bmsReport.feeds.map((f) => (
                <li key={f.pointId} data-o11-point-status={f.status}>
                  <strong>{f.pointId}</strong> ({f.label}): {f.value} {f.unit} —{" "}
                  <strong>{f.status}</strong> (isCurrent: {String(f.isCurrent)})
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* O-12 */}
      <section data-o12-panel="true" style={sectionStyle}>
        <h4>O-12: Service contractors and SLAs</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Priority
            <select
              aria-label="SLA priority"
              value={slaPriority}
              onChange={(e) => setSlaPriority(e.target.value as SlaPriority)}
              style={controlStyle}
            >
              <option value="P1">P1 (4h)</option>
              <option value="P2">P2 (16h)</option>
              <option value="P3">P3 (40h)</option>
            </select>
          </label>
          <label style={controlStyle}>
            Evaluated ISO (UTC)
            <input
              aria-label="SLA evaluated ISO"
              value={slaEvaluatedIso}
              onChange={(e) => setSlaEvaluatedIso(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {slaError && <p role="alert">{slaError}</p>}
        {slaReport && (
          <p role="status" data-o12-escalated-count={slaReport.escalatedCount}>
            {slaReport.tickets[0]?.ticketId} ({slaReport.tickets[0]?.priority}): elapsed{" "}
            {slaReport.tickets[0]?.elapsedBusinessHours} business h / target{" "}
            {slaReport.tickets[0]?.targetHours} h · escalated:{" "}
            {String(slaReport.tickets[0]?.escalated)} (overdue{" "}
            {slaReport.tickets[0]?.overdueHours} h)
          </p>
        )}
      </section>

      {/* O-13 */}
      <section data-o13-panel="true" style={sectionStyle}>
        <h4>O-13: Lifecycle renewal and budgets</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Base year
            <input
              type="number"
              aria-label="Renewal base year"
              value={renewalBaseYear}
              onChange={(e) => setRenewalBaseYear(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Escalation (%/yr)
            <input
              type="number"
              step="any"
              aria-label="Renewal escalation pct"
              value={renewalEscPct}
              onChange={(e) => setRenewalEscPct(e.target.value)}
              style={controlStyle}
            />
          </label>
        </div>
        {renewalError && <p role="alert">{renewalError}</p>}
        {renewalReport && (
          <div data-o13-total-aud={renewalReport.totalForecastAud.toFixed(2)}>
            <p role="status">
              Total renewal forecast: AUD ${renewalReport.totalForecastAud.toFixed(2)}
            </p>
            <ul>
              {renewalReport.rows.map((r) => (
                <li key={r.assetId}>
                  <strong>{r.name}</strong> (condition {r.conditionScore}/5,{" "}
                  {r.escalationPctPerYr}%/yr): renew {r.renewalYear} — AUD $
                  {r.escalatedCostAud.toFixed(2)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* O-14 */}
      <section data-o14-panel="true" style={sectionStyle}>
        <h4>O-14: Decommissioning and disposal</h4>
        <div className="settings-actions" style={actionsRowStyle}>
          <label style={controlStyle}>
            Retired on
            <input
              aria-label="Decommission date"
              value={decommDate}
              onChange={(e) => setDecommDate(e.target.value)}
              style={controlStyle}
            />
          </label>
          <label style={controlStyle}>
            Disposal method
            <select
              aria-label="Disposal method"
              value={decommMethod}
              onChange={(e) => setDecommMethod(e.target.value as DisposalMethod)}
              style={controlStyle}
            >
              <option value="recycle">recycle</option>
              <option value="landfill">landfill</option>
              <option value="hazardous-facility">hazardous-facility</option>
              <option value="resale">resale</option>
            </select>
          </label>
          <label style={controlStyle}>
            Manifest ref
            <input
              aria-label="Disposal manifest ref"
              value={decommManifest}
              onChange={(e) => setDecommManifest(e.target.value)}
              style={controlStyle}
            />
          </label>
          <button type="button" className="pill" onClick={handleDecommission}>
            Decommission {INITIAL_ASSETS[1].assetId}
          </button>
        </div>
        {decommError && (
          <p role="alert" data-o14-error="true">
            {decommError}
          </p>
        )}
        {decommResult && (
          <p
            role="status"
            data-o14-status={decommResult.asset.status}
            data-o14-preserved-history={decommResult.preservedHistoryCount}
          >
            {decommResult.asset.assetId} is now <strong>{decommResult.asset.status}</strong> ·
            method: {decommResult.disposalRecord.method} · manifest:{" "}
            {decommResult.disposalRecord.manifestRef} · preserved history records:{" "}
            {decommResult.preservedHistoryCount}
          </p>
        )}
      </section>
    </div>
  );
}
