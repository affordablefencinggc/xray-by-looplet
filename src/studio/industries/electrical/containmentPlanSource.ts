import { sha256 } from "@noble/hashes/sha2.js";
import type { Calibration } from "../../calibration.ts";
import type { FencingJob } from "../../domain.ts";
import { getCalibrationForSheet, measureCanvasDistanceM, sourceBoundCalibrationIssue } from "../../calibration.ts";
import { listTakeoffMeasurements } from "../../takeoffItems.ts";
import { measuringBlockedReason } from "../../measureGate.ts";
import { calibrationIdentity } from "../sourceBinding.ts";
import type { ContainmentPlanRouteSource, ContainmentPlanRouteState } from "./containmentRoute.ts";

function calibrationFingerprint(calibration: Calibration | null): string {
  if (!calibration) return "0".repeat(64);
  const digest = sha256(new TextEncoder().encode(JSON.stringify(calibration)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Current source-bound run geometry for the Electrical worksheet. Stored route
 * lengths are never read here: every segment is measured from live points and the
 * selected locked calibration. */
export function electricalContainmentPlanRoutes(
  job: FencingJob,
  activeSheet: number,
  sourceReady: boolean,
): ContainmentPlanRouteState {
  const activeDocuments = job.documents.filter((document) => document.id === job.activeDocumentId);
  const document = activeDocuments.length === 1 ? activeDocuments[0] : undefined;
  const calibration = getCalibrationForSheet(job.calibrations, activeSheet);
  const calibrationDigest = calibrationFingerprint(calibration);
  const measurements = new Map(
    listTakeoffMeasurements(job, { sourceReady })
      .filter((measurement) => measurement.entityType === "run" && measurement.sheet === activeSheet)
      .map((measurement) => [measurement.entityId, measurement] as const),
  );

  let sheetIssue: string | null = null;
  if (activeDocuments.length !== 1) sheetIssue = "Select one unambiguous active source drawing before measuring an electrical route.";
  else if (document?.source === "sample") sheetIssue = "Sample plan geometry is illustrative. Import and verify a source drawing before measuring an electrical route.";
  else if (!document?.sha256 || !/^[a-f0-9]{64}$/.test(document.sha256)) sheetIssue = "The active source drawing has no verified file identity.";
  else if (!sourceReady) sheetIssue = "Open and verify the matching original source drawing before using this measurement.";
  else if (!calibration?.locked) sheetIssue = measuringBlockedReason(false, null);
  else sheetIssue = sourceBoundCalibrationIssue(calibration, { sheet: activeSheet, documentId: document.id, sourceSha256: document.sha256 });

  const routes: ContainmentPlanRouteSource[] = job.runs
    .filter((run) => run.sheet === activeSheet)
    .map((run) => {
      let unavailableReason = sheetIssue;
      if (!unavailableReason && (run.sourceRef?.documentId !== document?.id || run.sourceRef?.sourceSha256 !== document?.sha256)) {
        unavailableReason = "This measured run is not bound to the active source drawing revision.";
      }
      const measurement = measurements.get(run.id);
      if (!unavailableReason && (!measurement || measurement.quantity === null || measurement.reason)) {
        unavailableReason = measurement?.reason ?? "This run has no current measured length.";
      }
      let segmentLengthsM: number[] | null = null;
      if (!unavailableReason && calibration) {
        try {
          segmentLengthsM = run.points.slice(0, -1).map((point, index) =>
            measureCanvasDistanceM(point, run.points[index + 1], calibration, activeSheet));
          if (segmentLengthsM.some((length) => !Number.isFinite(length) || length <= 0)) {
            segmentLengthsM = null;
            unavailableReason = "This run contains a zero-length or invalid segment. Redraw it before using it as a route.";
          }
        } catch (cause) {
          segmentLengthsM = null;
          unavailableReason = cause instanceof Error ? cause.message : "This run could not be measured from its current geometry.";
        }
      }
      const available = !unavailableReason && segmentLengthsM !== null;
      return {
        entityId: run.id,
        revision: run.revision ?? 1,
        sheet: run.sheet,
        documentId: document?.id ?? "unavailable-document",
        sourceSha256: document?.sha256 ?? "0".repeat(64),
        calibrationId: available && calibration ? calibrationIdentity(calibration) ?? "" : "",
        calibrationFingerprint: calibrationDigest,
        points: run.points.map((point) => ({ x: point.x, y: point.y })),
        label: run.label,
        sourceName: document?.name ?? "Active source drawing",
        available,
        unavailableReason,
        segmentLengthsM,
      };
    });

  return {
    sheet: activeSheet,
    unavailableReason: sheetIssue,
    routes,
  };
}
