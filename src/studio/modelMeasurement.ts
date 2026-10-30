export type ModelMeasurementCalibration = {
  mmPerPt: number;
  value: string | null;
  verified: boolean;
  source: string;
  dimensionCheck?: {
    checked: number;
    agree: readonly { axis: "width" | "depth"; modelMm: number; sheetMm: number; text: string }[];
  };
};

export type MeasurementScaleEvidence = {
  label: string;
  source: "xray-engine" | "takeoff-locked" | "calibration" | "manual-calibration" | "authored-design";
  mmPerPt: number;
  millimetresPerModelUnit: number;
  units: "m" | "cm" | "mm";
  accuracyEvidence: string;
};

export type MeasurementPoint = readonly [number, number, number];

export type ModelMeasurementResult = {
  start: MeasurementPoint;
  end: MeasurementPoint;
  components: MeasurementPoint;
  distance: number;
  units: MeasurementScaleEvidence["units"];
  accuracyMm: number;
  scaleLabel: string;
  scaleSource: MeasurementScaleEvidence["source"];
  scaleAccuracyEvidence: string;
};

export type MeshPrecisionInput = { positions: readonly number[] };

const MODEL_UNIT_MM: Record<MeasurementScaleEvidence["units"], number> = {
  m: 1000,
  cm: 10,
  mm: 1,
};

/** Only engine-verified or explicitly locked metric scales can authorize a model measurement. */
export function measurementScaleForModel(
  calibration: ModelMeasurementCalibration | null | undefined,
  modelUnits: string,
): MeasurementScaleEvidence | null {
  if (!calibration || calibration.verified !== true ||
      !Number.isFinite(calibration.mmPerPt) || calibration.mmPerPt < 0.01 || calibration.mmPerPt > 5000) {
    return null;
  }
  if (calibration.source !== "xray-engine" && calibration.source !== "takeoff-locked" &&
      calibration.source !== "calibration" && calibration.source !== "manual-calibration") {
    return null;
  }
  if (modelUnits !== "m" && modelUnits !== "cm" && modelUnits !== "mm") return null;
  return {
    label: calibration.value?.trim() || "verified scale",
    source: calibration.source,
    mmPerPt: calibration.mmPerPt,
    millimetresPerModelUnit: MODEL_UNIT_MM[modelUnits],
    units: modelUnits,
    accuracyEvidence: scaleAccuracyEvidence(calibration),
  };
}

/**
 * Bound the distance error from converting source mesh coordinates to Float32
 * vertex buffers. Each endpoint can move by at most half one float32 ULP on
 * each axis; for a segment, the two endpoint errors combine to one ULP per axis.
 * The source calibration is applied by the tracer before the model reaches this
 * function, and millimetresPerModelUnit converts that scaled mesh into mm.
 */
export function modelMeshPrecisionMm(
  meshes: readonly MeshPrecisionInput[],
  millimetresPerModelUnit: number,
): number | null {
  if (!meshes.length || !Number.isFinite(millimetresPerModelUnit) || millimetresPerModelUnit <= 0) return null;
  const maximumCoordinate = [0, 0, 0];
  let sawVertex = false;
  for (const mesh of meshes) {
    if (!Array.isArray(mesh.positions) || mesh.positions.length < 3 || mesh.positions.length % 3 !== 0) return null;
    for (let offset = 0; offset < mesh.positions.length; offset += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = mesh.positions[offset + axis]!;
        if (!Number.isFinite(value) || Math.abs(value) > 1e12) return null;
        maximumCoordinate[axis] = Math.max(maximumCoordinate[axis]!, Math.abs(value));
      }
      sawVertex = true;
    }
  }
  if (!sawVertex) return null;
  const spacing = maximumCoordinate.map(float32Spacing);
  const bound = Math.hypot(...spacing) * millimetresPerModelUnit;
  return Number.isFinite(bound) ? bound : null;
}

/** Compute an auditable two-point distance in the model's project coordinate system. */
export function measureModelSegment(
  start: MeasurementPoint,
  end: MeasurementPoint,
  scale: MeasurementScaleEvidence | null,
  accuracyMm: number,
): ModelMeasurementResult | null {
  if (!scale || !validPoint(start) || !validPoint(end) || !Number.isFinite(accuracyMm) || accuracyMm < 0) return null;
  const components: MeasurementPoint = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const distance = Math.hypot(...components);
  if (!Number.isFinite(distance) || components.some((value) => !Number.isFinite(value))) return null;
  return {
    start: [...start],
    end: [...end],
    components,
    distance,
    units: scale.units,
    accuracyMm,
    scaleLabel: scale.label,
    scaleSource: scale.source,
    scaleAccuracyEvidence: scale.accuracyEvidence,
  };
}

/** Stable content key for recalculating scale-gated UI only when evidence changes. */
export function measurementCalibrationIdentity(calibration: ModelMeasurementCalibration | null | undefined): string {
  if (!calibration) return "none";
  return JSON.stringify({
    mmPerPt: calibration.mmPerPt,
    value: calibration.value,
    verified: calibration.verified,
    source: calibration.source,
    dimensionCheck: calibration.dimensionCheck
      ? {
        checked: calibration.dimensionCheck.checked,
        agree: calibration.dimensionCheck.agree.map(({ axis, modelMm, sheetMm, text }) => ({ axis, modelMm, sheetMm, text })),
      }
      : null,
  });
}

function scaleAccuracyEvidence(calibration: ModelMeasurementCalibration): string {
  const matched = calibration.dimensionCheck?.agree ?? [];
  if (matched.length) {
    const comparisons = matched.map(({ axis, modelMm, sheetMm }) =>
      `${axis} ${sheetMm} mm on sheet vs ${modelMm} mm in model (${Math.abs(sheetMm - modelMm)} mm difference)`,
    );
    return `Matched printed dimensions: ${comparisons.join("; ")}. These checks are scale comparisons, not survey accuracy.`;
  }
  return calibration.source === "xray-engine"
    ? "No matched printed overall dimension is attached; source-scale and plan-reading uncertainty are not quantified."
    : "The scale is user-supplied; no matched printed overall dimension is attached, so source-scale uncertainty is not quantified.";
}

function validPoint(point: MeasurementPoint): boolean {
  return Array.isArray(point) && point.length === 3 && point.every((value) => Number.isFinite(value) && Math.abs(value) <= 1e12);
}

function float32Spacing(value: number): number {
  const magnitude = Math.abs(value);
  if (magnitude < 1.1754943508222875e-38) return 1.401298464324817e-45;
  return 2 ** (Math.floor(Math.log2(magnitude)) - 23);
}
