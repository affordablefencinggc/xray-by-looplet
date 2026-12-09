// Operations, Facilities & Asset Management domain engine (O-01..O-14).
// Deterministic draft models for handover, maintenance, inventory, space, telemetry, SLAs, and renewal.

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toIdSet(ids: readonly string[] | ReadonlySet<string>): Set<string> {
  if (ids instanceof Set) {
    return new Set(ids);
  }
  return new Set(ids);
}

/** Parses YYYY-MM-DD strictly in UTC and returns the integer UTC day number (since 1970-01-01). */
export function parseIsoDateUtcDays(dateStr: string, fieldName = "date"): number {
  if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`${fieldName} must be a valid YYYY-MM-DD calendar date.`);
  }
  const [yStr, mStr, dStr] = dateStr.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`${fieldName} ("${dateStr}") is not a real calendar date.`);
  }
  return Math.floor(ms / DAY_MS);
}

function daysBetweenUtc(startDate: string, endDate: string, startLabel: string, endLabel: string): number {
  return parseIsoDateUtcDays(endDate, endLabel) - parseIsoDateUtcDays(startDate, startLabel);
}

function validateInstalledAssets(assets: readonly InstalledAsset[]): Map<string, InstalledAsset> {
  const byId = new Map<string, InstalledAsset>();
  const qrCodes = new Set<string>();
  for (const asset of assets) {
    const id = asset.assetId.trim();
    if (!id) throw new Error("InstalledAsset assetId must be non-empty.");
    if (byId.has(id)) throw new Error(`Duplicate assetId "${id}".`);
    const qr = asset.qrCode.trim();
    if (!qr) throw new Error(`Asset "${id}" has a blank qrCode.`);
    if (qrCodes.has(qr)) throw new Error(`Duplicate qrCode "${qr}".`);
    qrCodes.add(qr);
    byId.set(id, asset);
  }
  return byId;
}

// --- O-01: Asset register and location hierarchy ---
export interface LocationNode {
  readonly spaceId: string;
  readonly site: string;
  readonly building: string;
  readonly level: string;
  readonly spaceName: string;
  readonly floorAreaM2: number;
}

export type AssetSystem = "HVAC" | "Electrical" | "Hydraulic" | "Fire" | "Envelope";

export interface InstalledAsset {
  readonly assetId: string;
  readonly tag: string;
  readonly name: string;
  readonly system: AssetSystem;
  readonly spaceId: string;
  readonly qrCode: string;
  readonly status: "active" | "retired";
}

export interface AssetRegisterFilter {
  readonly assetId?: string;
  readonly spaceId?: string;
  readonly system?: AssetSystem;
}

export type ResolvedInstalledAsset = InstalledAsset & { readonly locationPath: string };

export interface AssetRegisterQueryResult {
  readonly assets: readonly ResolvedInstalledAsset[];
}

export function queryAssetRegister(
  assets: readonly InstalledAsset[],
  locations: readonly LocationNode[],
  filter: AssetRegisterFilter = {},
): AssetRegisterQueryResult {
  const locationMap = new Map<string, LocationNode>();
  for (const loc of locations) {
    const spaceId = loc.spaceId.trim();
    if (!spaceId) throw new Error("LocationNode spaceId must be non-empty.");
    if (locationMap.has(spaceId)) throw new Error(`Duplicate spaceId "${spaceId}".`);
    if (!Number.isFinite(loc.floorAreaM2) || loc.floorAreaM2 <= 0) {
      throw new Error(`Location "${spaceId}" floorAreaM2 must be finite and positive.`);
    }
    locationMap.set(spaceId, loc);
  }

  validateInstalledAssets(assets);

  const enriched: ResolvedInstalledAsset[] = [];
  for (const asset of assets) {
    const loc = locationMap.get(asset.spaceId);
    if (!loc) {
      throw new Error(`Asset "${asset.assetId}" references unknown spaceId "${asset.spaceId}".`);
    }
    const locationPath = `${loc.site} / ${loc.building} / ${loc.level} / ${loc.spaceName}`;
    enriched.push({ ...asset, locationPath });
  }

  const idNeedle = filter.assetId?.trim().toLowerCase() ?? "";
  const spaceNeedle = filter.spaceId?.trim() ?? "";
  const systemFilter = filter.system;

  const filtered = enriched.filter((a) => {
    if (idNeedle && !a.assetId.toLowerCase().includes(idNeedle)) return false;
    if (spaceNeedle && a.spaceId !== spaceNeedle) return false;
    if (systemFilter && a.system !== systemFilter) return false;
    return true;
  });

  return { assets: filtered };
}

// --- O-02: O&M manuals and warranties ---
export interface ManualWarrantyLink {
  readonly assetId: string;
  readonly manualId: string;
  readonly manualRevision: string;
  readonly warrantyStart: string;
  readonly warrantyEnd: string;
  readonly vendor: string;
  readonly isCurrent?: boolean;
}

export type WarrantyStatus = "expired" | "expiring-soon" | "active";

export type EvaluatedManualWarranty = ManualWarrantyLink & {
  readonly assetName: string;
  readonly daysRemaining: number;
  readonly warrantyStatus: WarrantyStatus;
};

export interface ManualWarrantyReport {
  readonly asOfDate: string;
  readonly records: readonly EvaluatedManualWarranty[];
}

export function evaluateAssetManualsAndWarranties(
  assets: readonly InstalledAsset[],
  links: readonly ManualWarrantyLink[],
  asOfDate: string,
): ManualWarrantyReport {
  const assetMap = validateInstalledAssets(assets);
  const asOfDays = parseIsoDateUtcDays(asOfDate, "asOfDate");

  const byAsset = new Map<string, ManualWarrantyLink[]>();
  for (const link of links) {
    const assetId = link.assetId.trim();
    if (!assetMap.has(assetId)) {
      throw new Error(`ManualWarrantyLink references unknown assetId "${link.assetId}".`);
    }
    if (!link.manualId.trim()) throw new Error(`Manual link for "${assetId}" requires non-empty manualId.`);
    if (!link.manualRevision.trim()) {
      throw new Error(`Manual link for "${assetId}" requires non-empty manualRevision.`);
    }
    if (!link.vendor.trim()) throw new Error(`Manual link for "${assetId}" requires non-empty vendor.`);
    const startDays = parseIsoDateUtcDays(link.warrantyStart, "warrantyStart");
    const endDays = parseIsoDateUtcDays(link.warrantyEnd, "warrantyEnd");
    if (endDays < startDays) {
      throw new Error(`Asset "${assetId}" has warrantyEnd before warrantyStart.`);
    }
    const list = byAsset.get(assetId) ?? [];
    list.push(link);
    byAsset.set(assetId, list);
  }

  const records: EvaluatedManualWarranty[] = [];
  for (const [assetId, assetLinks] of byAsset.entries()) {
    let selected: ManualWarrantyLink;
    if (assetLinks.length === 1) {
      const only = assetLinks[0];
      if (only.isCurrent === false) {
        throw new Error(`Asset "${assetId}" must have an active current manual link.`);
      }
      selected = only;
    } else {
      const currentLinks = assetLinks.filter((l) => l.isCurrent === true);
      if (currentLinks.length !== 1) {
        throw new Error(
          `Asset "${assetId}" has ${assetLinks.length} manual links and must designate exactly one isCurrent: true.`,
        );
      }
      selected = currentLinks[0];
    }

    const endDays = parseIsoDateUtcDays(selected.warrantyEnd, "warrantyEnd");
    const daysRemaining = endDays - asOfDays;
    const warrantyStatus: WarrantyStatus =
      daysRemaining < 0 ? "expired" : daysRemaining <= 30 ? "expiring-soon" : "active";

    records.push({
      ...selected,
      assetName: assetMap.get(assetId)!.name,
      daysRemaining,
      warrantyStatus,
    });
  }

  return { asOfDate, records };
}

// --- O-03: Commissioning and practical completion ---
export interface HandoverDefect {
  readonly defectId: string;
  readonly assetId: string;
  readonly title: string;
  readonly severity: "critical" | "minor";
  readonly status: "open" | "rectified" | "verified-closed";
}

export interface PracticalCompletionReport {
  readonly totalDefects: number;
  readonly openDefects: readonly HandoverDefect[];
  readonly closedCount: number;
  readonly criticalOpenCount: number;
  readonly minorOpenCount: number;
  readonly readyForPracticalCompletion: boolean;
}

export function evaluatePracticalCompletion(
  assets: readonly InstalledAsset[],
  defects: readonly HandoverDefect[],
): PracticalCompletionReport {
  const assetMap = validateInstalledAssets(assets);
  const defectIds = new Set<string>();

  for (const defect of defects) {
    const id = defect.defectId.trim();
    if (!id) throw new Error("HandoverDefect defectId must be non-empty.");
    if (defectIds.has(id)) throw new Error(`Duplicate defectId "${id}".`);
    defectIds.add(id);
    if (!defect.title.trim()) throw new Error(`Defect "${id}" requires non-empty title.`);
    if (!assetMap.has(defect.assetId)) {
      throw new Error(`Defect "${id}" references unknown assetId "${defect.assetId}".`);
    }
  }

  const openDefects = defects.filter((d) => d.status !== "verified-closed");
  const criticalOpenCount = openDefects.filter((d) => d.severity === "critical").length;
  const minorOpenCount = openDefects.filter((d) => d.severity === "minor").length;

  return {
    totalDefects: defects.length,
    openDefects,
    closedCount: defects.length - openDefects.length,
    criticalOpenCount,
    minorOpenCount,
    readyForPracticalCompletion: openDefects.length === 0,
  };
}

// --- O-04: Preventive maintenance plans ---
export interface PmSchedulePlan {
  readonly planId: string;
  readonly assetId: string;
  readonly taskTitle: string;
  readonly intervalDays: number;
  readonly firstDueDay: number;
  readonly horizonDay: number;
}

export interface PreventiveWorkOrder {
  readonly woId: string;
  readonly planId: string;
  readonly assetId: string;
  readonly taskTitle: string;
  readonly dueDay: number;
}

export function generatePreventiveWorkOrders(
  plans: readonly PmSchedulePlan[],
  validAssetIds: readonly string[] | ReadonlySet<string>,
  maxGeneratedWos = 10000,
): readonly PreventiveWorkOrder[] {
  if (!Number.isSafeInteger(maxGeneratedWos) || maxGeneratedWos < 1) {
    throw new Error("maxGeneratedWos must be a positive safe integer.");
  }

  const assetSet = toIdSet(validAssetIds);
  const seenPlanIds = new Set<string>();
  let projectedCount = 0;

  for (const plan of plans) {
    const planId = plan.planId.trim();
    if (!planId) throw new Error("PmSchedulePlan planId must be non-empty.");
    if (seenPlanIds.has(planId)) throw new Error(`Duplicate planId "${planId}".`);
    seenPlanIds.add(planId);

    if (!assetSet.has(plan.assetId)) {
      throw new Error(`PM plan "${planId}" references unknown assetId "${plan.assetId}".`);
    }
    if (!plan.taskTitle.trim()) {
      throw new Error(`PM plan "${planId}" requires non-empty taskTitle.`);
    }
    if (!Number.isSafeInteger(plan.intervalDays) || plan.intervalDays < 1) {
      throw new Error(`PM plan "${planId}" intervalDays must be an integer >= 1.`);
    }
    if (!Number.isSafeInteger(plan.firstDueDay) || plan.firstDueDay < 0) {
      throw new Error(`PM plan "${planId}" firstDueDay must be an integer >= 0.`);
    }
    if (!Number.isSafeInteger(plan.horizonDay) || plan.horizonDay < plan.firstDueDay) {
      throw new Error(`PM plan "${planId}" horizonDay must be an integer >= firstDueDay.`);
    }

    const planCount = Math.floor((plan.horizonDay - plan.firstDueDay) / plan.intervalDays) + 1;
    projectedCount += planCount;
    if (projectedCount > maxGeneratedWos) {
      throw new Error(`Generated PM work orders (${projectedCount}) exceed maxGeneratedWos (${maxGeneratedWos}).`);
    }
  }

  const workOrders: PreventiveWorkOrder[] = [];
  for (const plan of plans) {
    for (let dueDay = plan.firstDueDay; dueDay <= plan.horizonDay; dueDay += plan.intervalDays) {
      workOrders.push({
        woId: `pm-${plan.planId}-d${dueDay}`,
        planId: plan.planId,
        assetId: plan.assetId,
        taskTitle: plan.taskTitle,
        dueDay,
      });
    }
  }

  workOrders.sort((a, b) =>
    a.dueDay !== b.dueDay
      ? a.dueDay - b.dueDay
      : a.planId < b.planId
        ? -1
        : a.planId > b.planId
          ? 1
          : 0,
  );
  return workOrders;
}

// --- O-05: Reactive work orders ---
export type ReactiveWoState = "requested" | "assigned" | "in-progress" | "completed" | "verified";

const REACTIVE_WO_ORDER: readonly ReactiveWoState[] = [
  "requested",
  "assigned",
  "in-progress",
  "completed",
  "verified",
];

export interface ReactiveWoTransitionEntry {
  readonly state: ReactiveWoState;
  readonly actor: string;
  readonly note?: string;
}

export interface ReactiveWorkOrder {
  readonly woId: string;
  readonly assetId: string;
  readonly description: string;
  readonly state: ReactiveWoState;
  readonly assignee?: string;
  readonly completionNote?: string;
  readonly verifier?: string;
  readonly costNote?: string;
  readonly estimatedCostAud?: number;
  readonly history: readonly ReactiveWoTransitionEntry[];
}

export function transitionReactiveWorkOrder(
  wo: ReactiveWorkOrder,
  nextState: ReactiveWoState,
  actor: string,
  note?: string,
): ReactiveWorkOrder {
  const currentIdx = REACTIVE_WO_ORDER.indexOf(wo.state);
  const nextIdx = REACTIVE_WO_ORDER.indexOf(nextState);
  if (currentIdx < 0 || nextIdx < 0) {
    throw new Error(`Invalid work order state transition "${wo.state}" -> "${nextState}".`);
  }
  if (nextIdx !== currentIdx + 1) {
    throw new Error(
      `Invalid reactive work order progression: cannot transition directly from "${wo.state}" to "${nextState}".`,
    );
  }

  const trimmedActor = actor.trim();
  if (!trimmedActor) {
    throw new Error(`Actor is required when transitioning work order "${wo.woId}" to "${nextState}".`);
  }
  const trimmedNote = note?.trim();

  let assignee = wo.assignee;
  let completionNote = wo.completionNote;
  let verifier = wo.verifier;

  if (nextState === "assigned") {
    const resolvedAssignee = trimmedNote || wo.assignee?.trim() || trimmedActor;
    if (!resolvedAssignee) {
      throw new Error(`Non-empty assignee is required when assigning work order "${wo.woId}".`);
    }
    assignee = resolvedAssignee;
  } else if (nextState === "completed") {
    if (!trimmedNote) {
      throw new Error(`Non-empty completion note is required when completing work order "${wo.woId}".`);
    }
    completionNote = trimmedNote;
  } else if (nextState === "verified") {
    if (!trimmedActor) {
      throw new Error(`Non-empty verifier is required when verifying work order "${wo.woId}".`);
    }
    verifier = trimmedActor;
  }

  return {
    ...wo,
    state: nextState,
    assignee,
    completionNote,
    verifier,
    history: [
      ...wo.history,
      {
        state: nextState,
        actor: trimmedActor,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      },
    ],
  };
}

// --- O-06: Condition inspection and history ---
export type ConditionMethod = "visual" | "thermography" | "vibration" | "ultrasonic";
export type ConditionScore = 1 | 2 | 3 | 4 | 5;

export interface ConditionAssessment {
  readonly inspectionId: string;
  readonly assetId: string;
  readonly method: ConditionMethod;
  readonly inspectedOn: string;
  readonly score: ConditionScore;
  readonly evidenceRef: string;
  readonly inspector: string;
}

export function appendConditionAssessment(
  history: readonly ConditionAssessment[],
  entry: ConditionAssessment,
  validAssetIds: readonly string[] | ReadonlySet<string>,
): readonly ConditionAssessment[] {
  const assetSet = toIdSet(validAssetIds);
  const combined = [...history, entry];
  const seenIds = new Set<string>();

  for (const item of combined) {
    const id = item.inspectionId.trim();
    if (!id) throw new Error("ConditionAssessment inspectionId must be non-empty.");
    if (seenIds.has(id)) throw new Error(`Duplicate inspectionId "${id}".`);
    seenIds.add(id);

    if (!assetSet.has(item.assetId)) {
      throw new Error(`Inspection "${id}" references unknown assetId "${item.assetId}".`);
    }
    parseIsoDateUtcDays(item.inspectedOn, "inspectedOn");
    if (!Number.isInteger(item.score) || item.score < 1 || item.score > 5) {
      throw new Error(`Inspection "${id}" score must be an integer in [1..5].`);
    }
    if (!item.evidenceRef.trim()) {
      throw new Error(`Inspection "${id}" requires non-empty evidenceRef.`);
    }
    if (!item.inspector.trim()) {
      throw new Error(`Inspection "${id}" requires non-empty inspector.`);
    }
  }

  combined.sort((a, b) => {
    if (a.inspectedOn < b.inspectedOn) return -1;
    if (a.inspectedOn > b.inspectedOn) return 1;
    if (a.inspectionId < b.inspectionId) return -1;
    if (a.inspectionId > b.inspectionId) return 1;
    return 0;
  });

  return combined;
}

// --- O-07: Spare parts and maintenance inventory ---
export interface SparePartStock {
  readonly partId: string;
  readonly name: string;
  readonly unit: string;
  readonly initialQty: number;
  readonly reorderThreshold: number;
}

export interface StockConsumptionTx {
  readonly txId: string;
  readonly partId: string;
  readonly workOrderId: string;
  readonly qty: number;
}

export interface ReconciledPartBalance {
  readonly partId: string;
  readonly name: string;
  readonly unit: string;
  readonly initialQty: number;
  readonly consumedQty: number;
  readonly endingQty: number;
  readonly reorderThreshold: number;
  readonly reorderNeeded: boolean;
}

export interface RefusedStockTransaction {
  readonly txId: string;
  readonly partId: string;
  readonly workOrderId: string;
  readonly requestedQty: number;
  readonly availableBalance: number;
  readonly reason: string;
}

export interface SparePartsReconciliation {
  readonly parts: readonly ReconciledPartBalance[];
  readonly acceptedTransactions: readonly StockConsumptionTx[];
  readonly refusedTransactions: readonly RefusedStockTransaction[];
  readonly allAccepted: boolean;
}

function toMilliUnits(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be finite.`);
  }
  const scaled = value * 1000;
  const rounded = Math.round(scaled);
  if (Math.abs(scaled - rounded) > 1e-6) {
    throw new Error(`${label} must have at most 3 fractional decimal places.`);
  }
  if (!Number.isSafeInteger(rounded)) {
    throw new Error(`${label} exceeds safe milli-unit integer range.`);
  }
  return rounded;
}

export function reconcileSparePartsLedger(
  parts: readonly SparePartStock[],
  transactions: readonly StockConsumptionTx[],
  validWorkOrderIds: readonly string[] | ReadonlySet<string>,
): SparePartsReconciliation {
  const woSet = toIdSet(validWorkOrderIds);
  const partState = new Map<
    string,
    {
      part: SparePartStock;
      initialMilli: number;
      thresholdMilli: number;
      balanceMilli: number;
      consumedMilli: number;
    }
  >();

  for (const part of parts) {
    const id = part.partId.trim();
    if (!id) throw new Error("SparePartStock partId must be non-empty.");
    if (partState.has(id)) throw new Error(`Duplicate partId "${id}".`);
    if (!part.name.trim()) throw new Error(`Part "${id}" requires non-empty name.`);
    if (!part.unit.trim()) throw new Error(`Part "${id}" requires non-empty unit.`);
    const initialMilli = toMilliUnits(part.initialQty, `initialQty on "${id}"`);
    const thresholdMilli = toMilliUnits(part.reorderThreshold, `reorderThreshold on "${id}"`);
    if (initialMilli < 0) throw new Error(`Part "${id}" initialQty must be >= 0.`);
    if (thresholdMilli < 0) throw new Error(`Part "${id}" reorderThreshold must be >= 0.`);
    partState.set(id, {
      part,
      initialMilli,
      thresholdMilli,
      balanceMilli: initialMilli,
      consumedMilli: 0,
    });
  }

  const seenTxIds = new Set<string>();
  const acceptedTransactions: StockConsumptionTx[] = [];
  const refusedTransactions: RefusedStockTransaction[] = [];

  for (const tx of transactions) {
    const txId = tx.txId.trim();
    if (!txId) throw new Error("StockConsumptionTx txId must be non-empty.");
    if (seenTxIds.has(txId)) throw new Error(`Duplicate txId "${txId}".`);
    seenTxIds.add(txId);

    const state = partState.get(tx.partId);
    if (!state) throw new Error(`Transaction "${txId}" references unknown partId "${tx.partId}".`);
    if (!woSet.has(tx.workOrderId)) {
      throw new Error(`Transaction "${txId}" references unknown workOrderId "${tx.workOrderId}".`);
    }
    const qtyMilli = toMilliUnits(tx.qty, `qty on "${txId}"`);
    if (qtyMilli <= 0) throw new Error(`Transaction "${txId}" qty must be > 0.`);

    if (qtyMilli > state.balanceMilli) {
      refusedTransactions.push({
        txId,
        partId: tx.partId,
        workOrderId: tx.workOrderId,
        requestedQty: tx.qty,
        availableBalance: state.balanceMilli / 1000,
        reason: `Insufficient stock for "${tx.partId}": requested ${tx.qty}, available ${state.balanceMilli / 1000}.`,
      });
      continue;
    }

    state.balanceMilli -= qtyMilli;
    state.consumedMilli += qtyMilli;
    acceptedTransactions.push(tx);
  }

  const reconciledParts: ReconciledPartBalance[] = [];
  for (const state of partState.values()) {
    if (state.balanceMilli !== state.initialMilli - state.consumedMilli) {
      throw new Error(`Stock conservation mismatch on part "${state.part.partId}".`);
    }
    reconciledParts.push({
      partId: state.part.partId,
      name: state.part.name,
      unit: state.part.unit,
      initialQty: state.initialMilli / 1000,
      consumedQty: state.consumedMilli / 1000,
      endingQty: state.balanceMilli / 1000,
      reorderThreshold: state.thresholdMilli / 1000,
      reorderNeeded: state.balanceMilli <= state.thresholdMilli,
    });
  }

  return {
    parts: reconciledParts,
    acceptedTransactions,
    refusedTransactions,
    allAccepted: refusedTransactions.length === 0,
  };
}

// --- O-08: QR/barcode field lookup ---
export type ViewerRole = "guest" | "field-tech" | "supervisor";

export interface ScannableWorkOrder {
  readonly woId: string;
  readonly assetId: string;
  readonly description: string;
  readonly state: ReactiveWoState;
  readonly costNote?: string;
  readonly estimatedCostAud?: number;
}

export interface GuestAssetSummary {
  readonly assetId: string;
  readonly name: string;
  readonly status: "active" | "retired";
  readonly spaceId: string;
}

export interface FieldTechWorkOrderSummary {
  readonly woId: string;
  readonly assetId: string;
  readonly description: string;
  readonly state: ReactiveWoState;
}

export interface ScannedAssetLookupResult {
  readonly viewerRole: ViewerRole;
  readonly asset: GuestAssetSummary | InstalledAsset;
  readonly manuals: readonly ManualWarrantyLink[];
  readonly workOrders: readonly (FieldTechWorkOrderSummary | ScannableWorkOrder)[];
  readonly costRestricted: boolean;
}

export function resolveScannedCode(
  code: string,
  assets: readonly InstalledAsset[],
  manuals: readonly ManualWarrantyLink[],
  workOrders: readonly ScannableWorkOrder[],
  viewerRole: ViewerRole,
): ScannedAssetLookupResult {
  validateInstalledAssets(assets);
  const trimmedCode = code.trim();
  if (!trimmedCode) {
    throw new Error("Scanned QR/barcode code must be non-empty.");
  }

  const matched = assets.find((a) => a.qrCode.trim() === trimmedCode);
  if (!matched) {
    throw new Error(`No asset found for scanned code "${trimmedCode}".`);
  }

  if (viewerRole === "guest") {
    return {
      viewerRole,
      asset: {
        assetId: matched.assetId,
        name: matched.name,
        status: matched.status,
        spaceId: matched.spaceId,
      },
      manuals: [],
      workOrders: [],
      costRestricted: true,
    };
  }

  const assetManuals = manuals.filter((m) => m.assetId === matched.assetId);
  const assetWos = workOrders.filter((w) => w.assetId === matched.assetId);

  if (viewerRole === "field-tech") {
    return {
      viewerRole,
      asset: matched,
      manuals: assetManuals,
      workOrders: assetWos.map((w) => ({
        woId: w.woId,
        assetId: w.assetId,
        description: w.description,
        state: w.state,
      })),
      costRestricted: true,
    };
  }

  return {
    viewerRole,
    asset: matched,
    manuals: assetManuals,
    workOrders: assetWos,
    costRestricted: false,
  };
}

// --- O-09: Space and occupancy management ---
export interface ManagedSpace {
  readonly spaceId: string;
  readonly name: string;
  readonly floorAreaM2: number;
  readonly targetM2PerPerson: number;
  readonly assignedOccupants: number;
}

export interface SpaceUpdateInput {
  readonly spaceId: string;
  readonly floorAreaM2?: number;
  readonly assignedOccupants?: number;
}

export interface ReconciledSpaceRecord extends ManagedSpace {
  readonly maxCapacity: number;
  readonly utilizationPct: number | null;
  readonly overCapacity: boolean;
}

export interface SpaceOccupancyReport {
  readonly spaces: readonly ReconciledSpaceRecord[];
  readonly totalFloorAreaM2: number;
  readonly totalAssignedOccupants: number;
  readonly totalMaxCapacity: number;
}

export function reconcileSpaceOccupancy(
  spaces: readonly ManagedSpace[],
  updates: readonly SpaceUpdateInput[] = [],
): SpaceOccupancyReport {
  const spaceMap = new Map<string, ManagedSpace>();
  for (const sp of spaces) {
    const id = sp.spaceId.trim();
    if (!id) throw new Error("ManagedSpace spaceId must be non-empty.");
    if (spaceMap.has(id)) throw new Error(`Duplicate spaceId "${id}".`);
    if (!Number.isFinite(sp.floorAreaM2) || sp.floorAreaM2 <= 0) {
      throw new Error(`Space "${id}" floorAreaM2 must be finite and > 0.`);
    }
    if (!Number.isFinite(sp.targetM2PerPerson) || sp.targetM2PerPerson <= 0) {
      throw new Error(`Space "${id}" targetM2PerPerson must be finite and > 0.`);
    }
    if (!Number.isSafeInteger(sp.assignedOccupants) || sp.assignedOccupants < 0) {
      throw new Error(`Space "${id}" assignedOccupants must be a non-negative integer.`);
    }
    spaceMap.set(id, sp);
  }

  for (const upd of updates) {
    const existing = spaceMap.get(upd.spaceId);
    if (!existing) {
      throw new Error(`SpaceUpdateInput targets unknown spaceId "${upd.spaceId}".`);
    }
    let nextArea = existing.floorAreaM2;
    let nextOccupants = existing.assignedOccupants;

    if (upd.floorAreaM2 !== undefined) {
      if (!Number.isFinite(upd.floorAreaM2) || upd.floorAreaM2 <= 0) {
        throw new Error(`Invalid floorAreaM2 update on space "${upd.spaceId}".`);
      }
      nextArea = upd.floorAreaM2;
    }
    if (upd.assignedOccupants !== undefined) {
      if (!Number.isSafeInteger(upd.assignedOccupants) || upd.assignedOccupants < 0) {
        throw new Error(`Invalid assignedOccupants update on space "${upd.spaceId}".`);
      }
      nextOccupants = upd.assignedOccupants;
    }

    spaceMap.set(upd.spaceId, {
      ...existing,
      floorAreaM2: nextArea,
      assignedOccupants: nextOccupants,
    });
  }

  const reconciled: ReconciledSpaceRecord[] = [];
  let totalFloorAreaM2 = 0;
  let totalAssignedOccupants = 0;
  let totalMaxCapacity = 0;

  for (const sp of spaceMap.values()) {
    const maxCapacity = Math.floor(sp.floorAreaM2 / sp.targetM2PerPerson);
    const utilizationPct =
      maxCapacity > 0 ? round2((sp.assignedOccupants / maxCapacity) * 100) : null;
    const overCapacity = sp.assignedOccupants > maxCapacity;

    totalFloorAreaM2 += sp.floorAreaM2;
    totalAssignedOccupants += sp.assignedOccupants;
    totalMaxCapacity += maxCapacity;

    reconciled.push({
      ...sp,
      maxCapacity,
      utilizationPct,
      overCapacity,
    });
  }

  return {
    spaces: reconciled,
    totalFloorAreaM2: round2(totalFloorAreaM2),
    totalAssignedOccupants,
    totalMaxCapacity,
  };
}

// --- O-10: Metering and performance trends ---
export interface MeterSeriesConfig {
  readonly meterId: string;
  readonly unit: string;
  readonly expectedIntervalMin: number;
  readonly calibratedOn: string;
  readonly calibrationValidDays: number;
}

export interface MeterReading {
  readonly timestampMs: number;
  readonly value: number;
  readonly unit: string;
}

export interface MeterGap {
  readonly fromMs: number;
  readonly toMs: number;
  readonly actualIntervalMin: number;
}

export interface MeterSeriesAnalysis {
  readonly meterId: string;
  readonly unit: string;
  readonly count: number;
  readonly totalValue: number;
  readonly averageValue: number | null;
  readonly minValue: number | null;
  readonly maxValue: number | null;
  readonly gaps: readonly MeterGap[];
  readonly daysSinceCalibration: number;
  readonly calibrationExpired: boolean;
}

export function analyzeMeterSeries(
  config: MeterSeriesConfig,
  readings: readonly MeterReading[],
  asOfDate: string,
): MeterSeriesAnalysis {
  if (!config.meterId.trim()) throw new Error("MeterSeriesConfig meterId must be non-empty.");
  if (!config.unit.trim()) throw new Error("MeterSeriesConfig unit must be non-empty.");
  if (!Number.isFinite(config.expectedIntervalMin) || config.expectedIntervalMin <= 0) {
    throw new Error("expectedIntervalMin must be finite and > 0.");
  }
  if (!Number.isFinite(config.calibrationValidDays) || config.calibrationValidDays <= 0) {
    throw new Error("calibrationValidDays must be finite and > 0.");
  }

  const daysSinceCalibration = daysBetweenUtc(
    config.calibratedOn,
    asOfDate,
    "calibratedOn",
    "asOfDate",
  );
  if (daysSinceCalibration < 0) {
    throw new Error(`asOfDate ("${asOfDate}") cannot precede calibratedOn ("${config.calibratedOn}").`);
  }
  const calibrationExpired = daysSinceCalibration > config.calibrationValidDays;

  const gaps: MeterGap[] = [];
  let sum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let i = 0; i < readings.length; i += 1) {
    const r = readings[i];
    if (!Number.isFinite(r.timestampMs)) {
      throw new Error(`Reading at index ${i} has non-finite timestampMs.`);
    }
    if (!Number.isFinite(r.value)) {
      throw new Error(`Reading at index ${i} has non-finite value.`);
    }
    if (r.unit !== config.unit) {
      throw new Error(
        `Reading unit mismatch at index ${i}: expected "${config.unit}", got "${r.unit}".`,
      );
    }
    if (i > 0) {
      const prev = readings[i - 1];
      if (r.timestampMs <= prev.timestampMs) {
        throw new Error(`Reading timestamps must be strictly increasing (index ${i}).`);
      }
      const intervalMin = (r.timestampMs - prev.timestampMs) / 60_000;
      if (intervalMin > config.expectedIntervalMin * 1.5) {
        gaps.push({
          fromMs: prev.timestampMs,
          toMs: r.timestampMs,
          actualIntervalMin: round2(intervalMin),
        });
      }
    }
    sum += r.value;
    if (r.value < minVal) minVal = r.value;
    if (r.value > maxVal) maxVal = r.value;
  }

  const count = readings.length;
  return {
    meterId: config.meterId,
    unit: config.unit,
    count,
    totalValue: count > 0 ? round2(sum) : 0,
    averageValue: count > 0 ? round2(sum / count) : null,
    minValue: count > 0 ? minVal : null,
    maxValue: count > 0 ? maxVal : null,
    gaps,
    daysSinceCalibration,
    calibrationExpired,
  };
}

// --- O-11: Sensor/BMS integrations ---
export interface BmsFeedPoint {
  readonly pointId: string;
  readonly label: string;
  readonly value: number;
  readonly unit: string;
  readonly connected: boolean;
  readonly lastReadingMs: number;
  readonly maxAgeMs: number;
}

export type BmsFeedStatus = "current" | "stale" | "disconnected";

export interface EvaluatedBmsFeed extends BmsFeedPoint {
  readonly status: BmsFeedStatus;
  readonly isCurrent: boolean;
  readonly ageMs: number;
}

export interface BmsFeedEvaluationReport {
  readonly nowMs: number;
  readonly feeds: readonly EvaluatedBmsFeed[];
  readonly currentCount: number;
  readonly staleCount: number;
  readonly disconnectedCount: number;
}

export function evaluateBmsFeedStatus(
  feeds: readonly BmsFeedPoint[],
  nowMs: number,
): BmsFeedEvaluationReport {
  if (!Number.isFinite(nowMs)) {
    throw new Error("nowMs must be a finite timestamp.");
  }

  const seenIds = new Set<string>();
  const evaluated: EvaluatedBmsFeed[] = [];
  let currentCount = 0;
  let staleCount = 0;
  let disconnectedCount = 0;

  for (const feed of feeds) {
    const id = feed.pointId.trim();
    if (!id) throw new Error("BmsFeedPoint pointId must be non-empty.");
    if (seenIds.has(id)) throw new Error(`Duplicate pointId "${id}".`);
    seenIds.add(id);

    if (!Number.isFinite(feed.lastReadingMs)) {
      throw new Error(`BMS point "${id}" lastReadingMs must be finite.`);
    }
    if (!Number.isFinite(feed.maxAgeMs) || feed.maxAgeMs <= 0) {
      throw new Error(`BMS point "${id}" maxAgeMs must be finite and > 0.`);
    }
    if (!Number.isFinite(feed.value)) {
      throw new Error(`BMS point "${id}" value must be finite.`);
    }

    const ageMs = nowMs - feed.lastReadingMs;
    let status: BmsFeedStatus;
    let isCurrent: boolean;

    if (!feed.connected) {
      status = "disconnected";
      isCurrent = false;
      disconnectedCount += 1;
    } else if (feed.lastReadingMs > nowMs || ageMs > feed.maxAgeMs) {
      status = "stale";
      isCurrent = false;
      staleCount += 1;
    } else {
      status = "current";
      isCurrent = true;
      currentCount += 1;
    }

    evaluated.push({
      ...feed,
      status,
      isCurrent,
      ageMs,
    });
  }

  return {
    nowMs,
    feeds: evaluated,
    currentCount,
    staleCount,
    disconnectedCount,
  };
}

// --- O-12: Service contractors and SLAs ---
export type SlaPriority = "P1" | "P2" | "P3";

export interface SlaTicket {
  readonly ticketId: string;
  readonly contractId: string;
  readonly priority: SlaPriority;
  readonly openedIso: string;
  readonly evaluatedIso: string;
}

export interface ContractSlaPolicy {
  readonly P1Hours: number;
  readonly P2Hours: number;
  readonly P3Hours: number;
}

export interface EvaluatedSlaTicket extends SlaTicket {
  readonly targetHours: number;
  readonly elapsedBusinessHours: number;
  readonly escalated: boolean;
  readonly overdueHours: number;
}

export interface SlaEscalationReport {
  readonly tickets: readonly EvaluatedSlaTicket[];
  readonly escalatedCount: number;
}

function isUtcWeekday(utcDayIndex: number): boolean {
  // 1970-01-01 (dayIndex 0) was Thursday (4). 0 = Sun, 1 = Mon .. 5 = Fri, 6 = Sat.
  const dow = (((utcDayIndex + 4) % 7) + 7) % 7;
  return dow >= 1 && dow <= 5;
}

/** Computes Mon-Fri 08:00..17:00 UTC business milliseconds elapsed in O(1). */
function computeUtcBusinessMsO1(startMs: number, endMs: number): number {
  if (endMs <= startMs) return 0;

  const startDay = Math.floor(startMs / DAY_MS);
  const endDay = Math.floor(endMs / DAY_MS);

  const dayBusinessSlice = (dayIdx: number, sliceStartMs: number, sliceEndMs: number): number => {
    if (!isUtcWeekday(dayIdx)) return 0;
    const winStart = dayIdx * DAY_MS + 8 * HOUR_MS;
    const winEnd = dayIdx * DAY_MS + 17 * HOUR_MS;
    return Math.max(0, Math.min(sliceEndMs, winEnd) - Math.max(sliceStartMs, winStart));
  };

  if (startDay === endDay) {
    return dayBusinessSlice(startDay, startMs, endMs);
  }

  const startPartial = dayBusinessSlice(startDay, startMs, (startDay + 1) * DAY_MS);
  const endPartial = dayBusinessSlice(endDay, endDay * DAY_MS, endMs);

  const fullDays = endDay - startDay - 1;
  const fullWeeks = Math.floor(fullDays / 7);
  const remDays = fullDays % 7;
  let remWeekdays = 0;
  for (let offset = 1; offset <= remDays; offset += 1) {
    if (isUtcWeekday(startDay + offset)) {
      remWeekdays += 1;
    }
  }
  const interiorMs = (fullWeeks * 5 + remWeekdays) * 9 * HOUR_MS;
  return startPartial + interiorMs + endPartial;
}

export function evaluateSlaEscalation(
  tickets: readonly SlaTicket[],
  contractPolicies: Readonly<Record<string, ContractSlaPolicy>>,
): SlaEscalationReport {
  const seenTicketIds = new Set<string>();
  const evaluated: EvaluatedSlaTicket[] = [];
  let escalatedCount = 0;

  for (const ticket of tickets) {
    const id = ticket.ticketId.trim();
    if (!id) throw new Error("SlaTicket ticketId must be non-empty.");
    if (seenTicketIds.has(id)) throw new Error(`Duplicate ticketId "${id}".`);
    seenTicketIds.add(id);

    if (!Object.prototype.hasOwnProperty.call(contractPolicies, ticket.contractId)) {
      throw new Error(`Ticket "${id}" references unknown contractId "${ticket.contractId}".`);
    }
    const policy = contractPolicies[ticket.contractId];
    if (
      !Number.isFinite(policy.P1Hours) ||
      policy.P1Hours <= 0 ||
      !Number.isFinite(policy.P2Hours) ||
      policy.P2Hours <= 0 ||
      !Number.isFinite(policy.P3Hours) ||
      policy.P3Hours <= 0
    ) {
      throw new Error(`Contract "${ticket.contractId}" must define positive finite P1/P2/P3 hours.`);
    }

    const openedMs = Date.parse(ticket.openedIso);
    const evaluatedMs = Date.parse(ticket.evaluatedIso);
    if (!Number.isFinite(openedMs) || !Number.isFinite(evaluatedMs)) {
      throw new Error(`Ticket "${id}" requires valid ISO timestamps.`);
    }
    if (evaluatedMs < openedMs) {
      throw new Error(`Ticket "${id}" evaluatedIso cannot precede openedIso.`);
    }

    const targetHours =
      ticket.priority === "P1"
        ? policy.P1Hours
        : ticket.priority === "P2"
          ? policy.P2Hours
          : policy.P3Hours;

    const rawElapsedHours = computeUtcBusinessMsO1(openedMs, evaluatedMs) / HOUR_MS;
    const escalated = rawElapsedHours > targetHours;
    if (escalated) escalatedCount += 1;

    evaluated.push({
      ...ticket,
      targetHours,
      elapsedBusinessHours: round2(rawElapsedHours),
      escalated,
      overdueHours: round2(Math.max(0, rawElapsedHours - targetHours)),
    });
  }

  return {
    tickets: evaluated,
    escalatedCount,
  };
}

// --- O-13: Lifecycle renewal and budgets ---
export interface LifecycleRenewalItem {
  readonly assetId: string;
  readonly name: string;
  readonly conditionScore: ConditionScore;
  readonly remainingLifeYears: number;
  readonly baseReplacementAud: number;
  readonly escalationPctPerYr: number;
}

export interface LifecycleRenewalRow extends LifecycleRenewalItem {
  readonly renewalYear: number;
  readonly escalatedCostAud: number;
}

export interface LifecycleRenewalForecast {
  readonly baseYear: number;
  readonly rows: readonly LifecycleRenewalRow[];
  readonly totalForecastAud: number;
}

export function forecastLifecycleRenewals(
  items: readonly LifecycleRenewalItem[],
  baseYear: number,
): LifecycleRenewalForecast {
  if (!Number.isSafeInteger(baseYear)) {
    throw new Error("baseYear must be a safe integer.");
  }

  const seenAssetIds = new Set<string>();
  const rows: LifecycleRenewalRow[] = [];

  for (const item of items) {
    const id = item.assetId.trim();
    if (!id) throw new Error("LifecycleRenewalItem assetId must be non-empty.");
    if (seenAssetIds.has(id)) throw new Error(`Duplicate assetId "${id}".`);
    seenAssetIds.add(id);

    if (!Number.isInteger(item.conditionScore) || item.conditionScore < 1 || item.conditionScore > 5) {
      throw new Error(`Renewal item "${id}" conditionScore must be an integer in [1..5].`);
    }
    if (!Number.isSafeInteger(item.remainingLifeYears) || item.remainingLifeYears < 0) {
      throw new Error(`Renewal item "${id}" remainingLifeYears must be an integer >= 0.`);
    }
    if (!Number.isFinite(item.baseReplacementAud) || item.baseReplacementAud < 0) {
      throw new Error(`Renewal item "${id}" baseReplacementAud must be finite and >= 0.`);
    }
    if (!Number.isFinite(item.escalationPctPerYr) || item.escalationPctPerYr < 0) {
      throw new Error(`Renewal item "${id}" escalationPctPerYr must be finite and >= 0.`);
    }

    const renewalYear = baseYear + item.remainingLifeYears;
    const rawEscalated =
      item.baseReplacementAud * (1 + item.escalationPctPerYr / 100) ** item.remainingLifeYears;
    if (!Number.isFinite(rawEscalated)) {
      throw new Error(`Renewal item "${id}" escalated cost overflowed finite range.`);
    }

    rows.push({
      ...item,
      renewalYear,
      escalatedCostAud: round2(rawEscalated),
    });
  }

  const totalForecastAud = round2(rows.reduce((sum, r) => sum + r.escalatedCostAud, 0));
  return {
    baseYear,
    rows,
    totalForecastAud,
  };
}

// --- O-14: Decommissioning and disposal ---
export type DisposalMethod = "recycle" | "landfill" | "hazardous-facility" | "resale";

export interface DisposalInput {
  readonly retiredOn: string;
  readonly method: DisposalMethod;
  readonly manifestRef: string;
}

export interface DisposalRecord extends DisposalInput {
  readonly assetId: string;
}

export interface DecommissionResult {
  readonly asset: InstalledAsset & { readonly status: "retired" };
  readonly disposalRecord: DisposalRecord;
  readonly preservedHistoryCount: number;
}

export function decommissionInstalledAsset(
  asset: InstalledAsset,
  disposal: DisposalInput,
  historyCount: number,
): DecommissionResult {
  if (asset.status !== "active") {
    throw new Error(`Asset "${asset.assetId}" is already retired and cannot be decommissioned again.`);
  }
  parseIsoDateUtcDays(disposal.retiredOn, "retiredOn");
  const manifestRef = disposal.manifestRef.trim();
  if (!manifestRef) {
    throw new Error(`Decommissioning asset "${asset.assetId}" requires non-empty manifestRef.`);
  }
  if (!Number.isSafeInteger(historyCount) || historyCount < 0) {
    throw new Error("historyCount must be a non-negative safe integer.");
  }

  return {
    asset: {
      ...asset,
      status: "retired",
    },
    disposalRecord: {
      assetId: asset.assetId,
      retiredOn: disposal.retiredOn,
      method: disposal.method,
      manifestRef,
    },
    preservedHistoryCount: historyCount,
  };
}

// --- O-15: COBie v2.4 SpreadsheetML & CSV Package Export (FM-GAP-01) ---

export type CobieSheetName =
  | "Facility"
  | "Floor"
  | "Space"
  | "Zone"
  | "Type"
  | "Component"
  | "System"
  | "Document"
  | "Spare"
  | "Job";

export const COBIE_SHEET_NAMES: readonly CobieSheetName[] = [
  "Facility",
  "Floor",
  "Space",
  "Zone",
  "Type",
  "Component",
  "System",
  "Document",
  "Spare",
  "Job",
];

export interface CobieZoneInput {
  readonly zoneName: string;
  readonly category: string;
  readonly spaceIds: readonly string[];
  readonly description?: string;
}

export interface CobieExportInput {
  readonly facilityName: string;
  readonly siteName: string;
  readonly projectName: string;
  readonly createdBy: string;
  readonly createdOnIso: string;
  readonly category?: string;
  readonly linearUnits?: string;
  readonly areaUnits?: string;
  readonly volumeUnits?: string;
  readonly currencyUnit?: string;
  readonly locations: readonly LocationNode[];
  readonly assets: readonly InstalledAsset[];
  readonly manuals?: readonly ManualWarrantyLink[];
  readonly pmPlans?: readonly PmSchedulePlan[];
  readonly spares?: readonly SparePartStock[];
  readonly zones?: readonly CobieZoneInput[];
}

export interface CobieSpreadsheetPackage {
  readonly version: "COBie v2.4";
  readonly sheetNames: readonly CobieSheetName[];
  readonly sheetRows: Readonly<Record<CobieSheetName, readonly (readonly string[])[]>>;
  readonly sheetCounts: Readonly<Record<CobieSheetName, number>>;
  readonly csvSheets: Readonly<Record<CobieSheetName, string>>;
  readonly combinedCsvBundle: string;
  readonly spreadsheetMlXml: string;
  readonly totalEntityRows: number;
}

function escapeXmlValue(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// Built from a string: Node's TypeScript stripper breaks on the line-separator escape inside a regex literal.
const CSV_FORMULA_TRIGGER = new RegExp(
  "^[\\s\\u0000-\\u001f\\u007f-\\u009f\\u00a0\\u200b-\\u200f\\u2028\\u2029\\u2060\\ufeff]*[=+\\-@'\\t\\r]",
  "u",
);

function escapeCsvCell(raw: string): string {
  const safe = CSV_FORMULA_TRIGGER.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toCsvTable(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(",")).join("\r\n");
}

export function exportCobieSpreadsheetPackage(input: CobieExportInput): CobieSpreadsheetPackage {
  const facilityName = input.facilityName.trim();
  const siteName = input.siteName.trim();
  const projectName = input.projectName.trim();
  const createdBy = input.createdBy.trim();
  const createdOn = input.createdOnIso.trim();

  if (!facilityName || !siteName || !projectName || !createdBy || !createdOn) {
    throw new Error(
      "COBie export requires non-empty facilityName, siteName, projectName, createdBy, and createdOnIso.",
    );
  }
  if (!Number.isFinite(Date.parse(createdOn))) {
    throw new Error(`COBie createdOnIso ("${createdOn}") must be a valid ISO-8601 date/time.`);
  }

  const locationMap = new Map<string, LocationNode>();
  for (const loc of input.locations) {
    const id = loc.spaceId.trim();
    if (!id) throw new Error("COBie export LocationNode spaceId must be non-empty.");
    if (locationMap.has(id)) throw new Error(`Duplicate spaceId "${id}" in COBie export.`);
    if (!Number.isFinite(loc.floorAreaM2) || loc.floorAreaM2 <= 0) {
      throw new Error(`Location "${id}" floorAreaM2 must be finite and positive.`);
    }
    locationMap.set(id, loc);
  }

  const assetMap = validateInstalledAssets(input.assets);
  for (const asset of input.assets) {
    if (!locationMap.has(asset.spaceId)) {
      throw new Error(
        `COBie export asset "${asset.assetId}" references unknown spaceId "${asset.spaceId}".`,
      );
    }
  }

  const manuals = input.manuals ?? [];
  for (const m of manuals) {
    if (!assetMap.has(m.assetId)) {
      throw new Error(`COBie export manual "${m.manualId}" references unknown assetId "${m.assetId}".`);
    }
  }

  const pmPlans = input.pmPlans ?? [];
  for (const p of pmPlans) {
    if (!assetMap.has(p.assetId)) {
      throw new Error(`COBie export PM plan "${p.planId}" references unknown assetId "${p.assetId}".`);
    }
  }

  const spares = input.spares ?? [];

  const category = input.category?.trim() || "Non-Residential Building";
  const linearUnits = input.linearUnits?.trim() || "millimeters";
  const areaUnits = input.areaUnits?.trim() || "square meters";
  const volumeUnits = input.volumeUnits?.trim() || "cubic meters";
  const currencyUnit = input.currencyUnit?.trim() || "AUD";
  const extSys = "X-Ray Engine";

  // 1. Facility
  const facilityRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "ProjectName",
      "SiteName",
      "LinearUnits",
      "AreaUnits",
      "VolumeUnits",
      "CurrencyUnit",
      "ExtSystem",
      "Description",
    ],
    [
      facilityName,
      createdBy,
      createdOn,
      category,
      projectName,
      siteName,
      linearUnits,
      areaUnits,
      volumeUnits,
      currencyUnit,
      extSys,
      "Draft COBie v2.4 handover register generated by X-Ray Engine (reference aid only).",
    ],
  ];

  // 2. Floor
  const uniqueFloors = Array.from(new Set(input.locations.map((l) => l.level.trim()).filter(Boolean)));
  const floorRows: string[][] = [
    ["Name", "CreatedBy", "CreatedOn", "Category", "ExtSystem", "Description"],
    ...uniqueFloors.map((floor) => [
      floor,
      createdBy,
      createdOn,
      "Floor",
      extSys,
      `Building level ${floor}`,
    ]),
  ];

  // 3. Space
  const spaceRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "FloorName",
      "Description",
      "ExtSystem",
      "NetArea",
    ],
    ...input.locations.map((loc) => [
      loc.spaceId,
      createdBy,
      createdOn,
      "Space",
      loc.level,
      `${loc.building} - ${loc.spaceName}`,
      extSys,
      loc.floorAreaM2.toFixed(2),
    ]),
  ];

  // 4. Zone
  const resolvedZones: readonly CobieZoneInput[] =
    input.zones && input.zones.length > 0
      ? input.zones
      : Array.from(
          input.locations.reduce((acc, loc) => {
            const key = `${loc.building} / ${loc.level}`;
            const list = acc.get(key) ?? [];
            list.push(loc.spaceId);
            acc.set(key, list);
            return acc;
          }, new Map<string, string[]>()),
        ).map(([key, spaceIds]) => ({
          zoneName: `Zone-${key.replace(/\s+/g, "-")}`,
          category: "Operational Zone",
          spaceIds,
          description: `Spaces in ${key}`,
        }));

  const zoneRows: string[][] = [
    ["Name", "CreatedBy", "CreatedOn", "Category", "SpaceNames", "ExtSystem", "Description"],
  ];
  for (const z of resolvedZones) {
    for (const spId of z.spaceIds) {
      if (!locationMap.has(spId)) {
        throw new Error(`COBie export zone "${z.zoneName}" references unknown spaceId "${spId}".`);
      }
    }
    zoneRows.push([
      z.zoneName,
      createdBy,
      createdOn,
      z.category,
      z.spaceIds.join(","),
      extSys,
      z.description ?? z.zoneName,
    ]);
  }

  // 5. Type
  const manualByAsset = new Map<string, ManualWarrantyLink>();
  for (const m of manuals) {
    if (!manualByAsset.has(m.assetId) || m.isCurrent === true) {
      manualByAsset.set(m.assetId, m);
    }
  }
  const typeNameByAsset = new Map<string, string>();
  const seenTypes = new Set<string>();
  const typeRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "Description",
      "AssetType",
      "Manufacturer",
      "ModelNumber",
      "WarrantyGuarantorParts",
      "WarrantyDurationParts",
      "ExtSystem",
    ],
  ];
  for (const asset of input.assets) {
    const typeName = `TYPE-${asset.system.toUpperCase()}-${asset.tag}`;
    typeNameByAsset.set(asset.assetId, typeName);
    if (seenTypes.has(typeName)) continue;
    seenTypes.add(typeName);
    const man = manualByAsset.get(asset.assetId);
    const warrantyDuration = man
      ? String(
          Math.max(
            0,
            Math.round(
              (parseIsoDateUtcDays(man.warrantyEnd, "warrantyEnd") -
                parseIsoDateUtcDays(man.warrantyStart, "warrantyStart")) /
                365,
            ),
          ),
        )
      : "";
    typeRows.push([
      typeName,
      createdBy,
      createdOn,
      asset.system,
      asset.name,
      asset.status === "retired" ? "Fixed (Retired)" : "Fixed",
      man?.vendor ?? "Unspecified",
      asset.tag,
      man?.vendor ?? "",
      warrantyDuration,
      extSys,
    ]);
  }

  // 6. Component
  const componentRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "TypeName",
      "Space",
      "Description",
      "TagNumber",
      "BarCode",
      "AssetIdentifier",
      "ExtSystem",
    ],
    ...input.assets.map((asset) => [
      asset.assetId,
      createdBy,
      createdOn,
      typeNameByAsset.get(asset.assetId) ?? asset.tag,
      asset.spaceId,
      asset.name,
      asset.tag,
      asset.qrCode,
      `${asset.system}:${asset.status}`,
      extSys,
    ]),
  ];

  // 7. System
  const assetsBySystem = new Map<AssetSystem, string[]>();
  for (const asset of input.assets) {
    const list = assetsBySystem.get(asset.system) ?? [];
    list.push(asset.assetId);
    assetsBySystem.set(asset.system, list);
  }
  const systemRows: string[][] = [
    ["Name", "CreatedBy", "CreatedOn", "Category", "ComponentNames", "ExtSystem", "Description"],
    ...Array.from(assetsBySystem.entries()).map(([sys, ids]) => [
      `SYS-${sys.toUpperCase()}`,
      createdBy,
      createdOn,
      sys,
      ids.join(","),
      extSys,
      `${sys} facility system (${ids.length} component(s))`,
    ]),
  ];

  // 8. Document
  const documentRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "ApprovalBy",
      "Stage",
      "SheetName",
      "RowName",
      "File",
      "ExtSystem",
      "Description",
    ],
    ...manuals.map((m) => [
      `${m.manualId}-${m.manualRevision}`,
      createdBy,
      createdOn,
      "O&M Manual & Warranty",
      m.vendor,
      m.isCurrent === false ? "Superseded" : "Handover",
      "Component",
      m.assetId,
      `${m.manualId}_${m.manualRevision.replace(/\s+/g, "_")}.pdf`,
      extSys,
      `Vendor: ${m.vendor}; Warranty ${m.warrantyStart} to ${m.warrantyEnd}`,
    ]),
  ];

  // 9. Spare
  const spareRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "PartNumber",
      "SetNumber",
      "ExtSystem",
      "Description",
    ],
    ...spares.map((s) => [
      s.name,
      createdBy,
      createdOn,
      "Maintenance Spare",
      s.partId,
      `${s.initialQty} ${s.unit}`,
      extSys,
      `Initial stock ${s.initialQty} ${s.unit}; reorder threshold ${s.reorderThreshold} ${s.unit}`,
    ]),
  ];

  // 10. Job
  const jobRows: string[][] = [
    [
      "Name",
      "CreatedBy",
      "CreatedOn",
      "Category",
      "Status",
      "TypeName",
      "Description",
      "Start",
      "TaskStartUnit",
      "Frequency",
      "FrequencyUnit",
      "ExtSystem",
    ],
    ...pmPlans.map((p) => [
      p.planId,
      createdBy,
      createdOn,
      "Preventive Maintenance",
      "Active",
      typeNameByAsset.get(p.assetId) ?? p.assetId,
      `${p.taskTitle} (Asset ${p.assetId})`,
      String(p.firstDueDay),
      "Day",
      String(p.intervalDays),
      "Day",
      extSys,
    ]),
  ];

  const sheetRows: Record<CobieSheetName, readonly (readonly string[])[]> = {
    Facility: facilityRows,
    Floor: floorRows,
    Space: spaceRows,
    Zone: zoneRows,
    Type: typeRows,
    Component: componentRows,
    System: systemRows,
    Document: documentRows,
    Spare: spareRows,
    Job: jobRows,
  };

  const sheetCounts = {} as Record<CobieSheetName, number>;
  const csvSheets = {} as Record<CobieSheetName, string>;
  let totalEntityRows = 0;

  for (const name of COBIE_SHEET_NAMES) {
    const rows = sheetRows[name];
    const entityCount = Math.max(0, rows.length - 1);
    sheetCounts[name] = entityCount;
    totalEntityRows += entityCount;
    csvSheets[name] = toCsvTable(rows);
  }

  const combinedCsvBundle = COBIE_SHEET_NAMES.map(
    (name) => `=== COBie Sheet: ${name} (${sheetCounts[name]} row(s)) ===\r\n${csvSheets[name]}`,
  ).join("\r\n\r\n");

  const worksheetsXml = COBIE_SHEET_NAMES.map((name) => {
    const rows = sheetRows[name];
    const rowsXml = rows
      .map((row, rowIdx) => {
        const styleAttr = rowIdx === 0 ? ' ss:StyleID="Header"' : "";
        const cellsXml = row
          .map(
            (cell) =>
              `<Cell><Data ss:Type="String">${escapeXmlValue(cell)}</Data></Cell>`,
          )
          .join("");
        return `      <Row${styleAttr}>${cellsXml}</Row>`;
      })
      .join("\n");
    return `  <Worksheet ss:Name="${escapeXmlValue(name)}">\n    <Table>\n${rowsXml}\n    </Table>\n  </Worksheet>`;
  }).join("\n");

  const spreadsheetMlXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<?mso-application progid="Excel.Sheet"?>',
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"',
    ' xmlns:o="urn:schemas-microsoft-com:office:office"',
    ' xmlns:x="urn:schemas-microsoft-com:office:excel"',
    ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
    "  <Styles>",
    '    <Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#F3ECE0" ss:Pattern="Solid"/></Style>',
    "  </Styles>",
    worksheetsXml,
    "</Workbook>",
  ].join("\n");

  return {
    version: "COBie v2.4",
    sheetNames: COBIE_SHEET_NAMES,
    sheetRows,
    sheetCounts,
    csvSheets,
    combinedCsvBundle,
    spreadsheetMlXml,
    totalEntityRows,
  };
}
