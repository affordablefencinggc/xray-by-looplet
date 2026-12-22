import type { ArchitectProject, Point } from "./model.ts";
import {
  effectiveBoundaryPolygon,
  polygonAreaM2,
  summarizeContours,
  type SiteSurvey,
} from "./siteSurvey.ts";

export type SiteComplianceSeverity = "pass" | "hold" | "fail" | "info";

export type SiteComplianceFinding = {
  id: string;
  category: "survey" | "site-cover" | "height" | "tpz" | "easement" | "setback";
  severity: Exclude<SiteComplianceSeverity, "pass">;
  title: string;
  detail: string;
};

export type SiteComplianceClause = {
  id: string;
  clause: string;
  requirement: string;
  measured: string;
  status: "pass" | "hold" | "fail" | "info";
};

export type SiteComplianceReport = {
  lotPlan: string;
  surveySigned: boolean;
  lotAreaM2: number;
  miscloseMm: number;
  maxAllowedCoverM2: number;
  buildingFootprintM2: number;
  roofProjectionM2: number;
  effectiveCoverM2: number;
  siteCoverPct: number;
  maxSiteCoverPct: number;
  excessCoverM2: number;
  /** Minimum eave perimeter (m) needed to shave excess cover with a 450 mm eave trim, or null when within cap. */
  minTrimPerimeterFor450MmEaveM: number | null;
  maxBuildingHeightM: number;
  /** Worst-case building height above interpolated Natural Ground Level (NGL) across footprint contours, or null when < 2 contours exist. */
  maxHeightAboveNglM: number | null;
  /** Interpolated NGL range under the authored building footprint (RL AHD m), or null when < 2 contours or no footprint. */
  footprintNglRangeM: { minRlM: number; maxRlM: number; fflDatumRlM: number; fallUnderFootprintM: number } | null;
  maxAllowedHeightM: number;
  contourSummary: ReturnType<typeof summarizeContours>;
  tpzViolations: number;
  easementViolations: number;
  boundaryViolations: number;
  setbackViolations: number;
  overallStatus: "pass" | "hold" | "fail";
  findings: SiteComplianceFinding[];
  clauseMatrix: SiteComplianceClause[];
};

/** Inverse-distance weighted Natural Ground Level (RL AHD m) interpolation from survey contour spot levels. */
export function interpolateNglAhdM(
  pt: Point,
  contours: readonly SiteSurvey["contours"][number][],
): number | null {
  if (contours.length === 0) return null;
  if (contours.length === 1) return contours[0]!.rlAhdM;
  let num = 0;
  let den = 0;
  for (const c of contours) {
    const dx = pt[0] - c.xMm;
    const dy = pt[1] - c.yMm;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1) return c.rlAhdM;
    const w = 1 / distSq;
    num += w * c.rlAhdM;
    den += w;
  }
  return den > 0 ? Math.round((num / den) * 1000) / 1000 : null;
}

function pointInPolygon(pt: Point, poly: readonly Point[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    const intersect = yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointToSegmentDistanceMm(pt: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq));
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const orient = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const onSeg = (p: Point, q: Point, r: Point) =>
    q[0] <= Math.max(p[0], r[0]) + 1e-3 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-3 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-3 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-3;
  const o1 = orient(a1, a2, b1);
  const o2 = orient(a1, a2, b2);
  const o3 = orient(b1, b2, a1);
  const o4 = orient(b1, b2, a2);
  if ((o1 > 0 && o2 < 0 || o1 < 0 && o2 > 0) && (o3 > 0 && o4 < 0 || o3 < 0 && o4 > 0)) return true;
  if (Math.abs(o1) <= 1e-3 && onSeg(a1, b1, a2)) return true;
  if (Math.abs(o2) <= 1e-3 && onSeg(a1, b2, a2)) return true;
  if (Math.abs(o3) <= 1e-3 && onSeg(b1, a1, b2)) return true;
  if (Math.abs(o4) <= 1e-3 && onSeg(b1, a2, b2)) return true;
  return false;
}

function segmentIntersectsPolygon(a: Point, b: Point, poly: readonly Point[]): boolean {
  if (poly.length < 3) return false;
  if (pointInPolygon(a, poly) || pointInPolygon(b, poly)) return true;
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (pointInPolygon(mid, poly)) return true;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i]!;
    const p2 = poly[(i + 1) % poly.length]!;
    if (segmentsIntersect(a, b, p1, p2)) return true;
  }
  return false;
}

/** Expand a roof polygon outward by its eave overhang in mm (approximate miter/offset for site-cover check). */
function roofEaveAreaM2(points: readonly Point[], eaveMm: number): number {
  const baseArea = polygonAreaM2(points);
  if (points.length < 3 || eaveMm <= 0) return baseArea;
  let perimM = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    perimM += Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
  }
  const eaveM = eaveMm / 1000;
  // Exact convex offset formula: A + P*d + pi*d^2 (or rectangular corner 4*d^2; conservative convex bound)
  return baseArea + perimM * eaveM + 4 * eaveM * eaveM;
}

function computeBuildingFootprint(project: ArchitectProject | null): {
  buildingFootprintM2: number;
  roofProjectionM2: number;
  maxHeightM: number;
  segments: Array<{ label: string; a: Point; b: Point }>;
  points: Array<{ label: string; pt: Point }>;
} {
  if (!project) {
    return { buildingFootprintM2: 0, roofProjectionM2: 0, maxHeightM: 0, segments: [], points: [] };
  }
  const levelElev = new Map(project.levels.map((l) => [l.id, l.elevation]));
  const activeWalls = project.walls.filter((w) => w.lifecycle?.status !== "demolished");
  const activeSlabs = project.slabs.filter((s) => s.lifecycle?.status !== "demolished");
  const activeRoofs = project.roofs.filter((r) => r.lifecycle?.status !== "demolished");
  const activeFootings = (project.footings ?? []).filter((f) => f.lifecycle?.status !== "demolished");

  // Building footprint: largest single-level slab footprint (ground/podium) or wall bounding box fallback
  const slabAreaByLevel = new Map<string, number>();
  for (const s of activeSlabs) {
    const cur = slabAreaByLevel.get(s.levelId) ?? 0;
    slabAreaByLevel.set(s.levelId, cur + polygonAreaM2(s.points));
  }
  let buildingFootprintM2 = 0;
  for (const area of slabAreaByLevel.values()) {
    if (area > buildingFootprintM2) buildingFootprintM2 = area;
  }
  if (buildingFootprintM2 <= 0 && activeWalls.length >= 3) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const w of activeWalls) {
      minX = Math.min(minX, w.a[0], w.b[0]);
      maxX = Math.max(maxX, w.a[0], w.b[0]);
      minY = Math.min(minY, w.a[1], w.b[1]);
      maxY = Math.max(maxY, w.a[1], w.b[1]);
    }
    if (Number.isFinite(minX) && maxX > minX && maxY > minY) {
      buildingFootprintM2 = ((maxX - minX) * (maxY - minY)) / 1_000_000;
    }
  }

  let roofProjectionM2 = 0;
  for (const r of activeRoofs) {
    roofProjectionM2 += roofEaveAreaM2(r.points, r.eaves ?? 0);
  }

  // Max building height above ground FFL 0
  let maxTopMm = 0;
  for (const w of activeWalls) {
    const top = (levelElev.get(w.levelId) ?? 0) + w.height;
    if (top > maxTopMm) maxTopMm = top;
  }
  for (const r of activeRoofs) {
    const base = (levelElev.get(r.levelId) ?? 0) + r.offset;
    let maxSpan = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of r.points) {
      minX = Math.min(minX, pt[0]); maxX = Math.max(maxX, pt[0]);
      minY = Math.min(minY, pt[1]); maxY = Math.max(maxY, pt[1]);
    }
    if (Number.isFinite(minX)) maxSpan = Math.min(maxX - minX, maxY - minY);
    const maxPitchDeg = Math.max(0, ...r.edges.filter((e) => !e.gable).map((e) => e.pitch));
    const riseMm = (maxSpan / 2) * Math.tan((maxPitchDeg * Math.PI) / 180);
    const top = base + riseMm + (r.fasciaHeight ?? 0);
    if (top > maxTopMm) maxTopMm = top;
  }

  const segments: Array<{ label: string; a: Point; b: Point }> = [];
  const points: Array<{ label: string; pt: Point }> = [];

  for (const w of activeWalls) {
    segments.push({ label: `Wall "${w.name || w.id}"`, a: w.a, b: w.b });
    points.push({ label: `Wall "${w.name || w.id}"`, pt: w.a });
    points.push({ label: `Wall "${w.name || w.id}"`, pt: w.b });
  }
  for (const s of activeSlabs) {
    for (let i = 0; i < s.points.length; i++) {
      const a = s.points[i]!;
      const b = s.points[(i + 1) % s.points.length]!;
      segments.push({ label: `Slab "${s.name || s.id}"`, a, b });
      points.push({ label: `Slab "${s.name || s.id}"`, pt: a });
    }
  }
  for (const f of activeFootings) {
    if (f.a && f.b) {
      segments.push({ label: `Footing "${f.name || f.id}"`, a: f.a, b: f.b });
      points.push({ label: `Footing "${f.name || f.id}"`, pt: f.a });
      points.push({ label: `Footing "${f.name || f.id}"`, pt: f.b });
    } else if (f.center) {
      points.push({ label: `Pier "${f.name || f.id}"`, pt: f.center });
    }
  }

  return {
    buildingFootprintM2: Math.round(buildingFootprintM2 * 100) / 100,
    roofProjectionM2: Math.round(roofProjectionM2 * 100) / 100,
    maxHeightM: Math.round((maxTopMm / 1000) * 100) / 100,
    segments,
    points,
  };
}

/**
 * Deterministic site-survey, site-cover (with eave overhang), height, TPZ, easement,
 * and boundary/setback check gate for Checks and Site & Survey.
 */
export function evaluateSiteCompliance(
  survey: SiteSurvey,
  project: ArchitectProject | null,
): SiteComplianceReport {
  const boundary = effectiveBoundaryPolygon(survey);
  const contourSummary = summarizeContours(survey.contours);
  const bldg = computeBuildingFootprint(project);
  const findings: SiteComplianceFinding[] = [];

  // 1. Survey sign-off & closure gate (Gate H1)
  if (boundary.verticesMm.length < 3 || boundary.areaM2 <= 0) {
    findings.push({
      id: "survey-missing-boundary",
      category: "survey",
      severity: "hold",
      title: "Surveyed lot boundary missing",
      detail: "Enter at least 3 closed boundary legs (bearings & distances) or surveyed corner coordinates before spatial sign-off.",
    });
  } else if (boundary.miscloseMm > 50) {
    findings.push({
      id: "survey-misclose",
      category: "survey",
      severity: "fail",
      title: `Survey traverse misclose (${boundary.miscloseMm} mm)`,
      detail: `Bearing legs fail to close within 50 mm tolerance (closure error: ${boundary.miscloseMm} mm). Check registered RP bearings and lengths.`,
    });
  }

  if (!survey.surveySigned) {
    findings.push({
      id: "survey-unsigned-hold",
      category: "survey",
      severity: "hold",
      title: "Gate H1 Hold — Survey not signed off",
      detail: `${survey.lotPlan || "This site survey"} is marked unsigned/unverified (${survey.surveyorRef || "no surveyor ref"}). Do not release final envelope or footing set-out until signed survey bearings and AHD contours are confirmed.`,
    });
  }

  // 2. Site cover % (eaves included when covenant/code requires it)
  const effectiveCoverM2 = Math.round(
    (survey.eaveIncludedInSiteCover
      ? Math.max(bldg.buildingFootprintM2, bldg.roofProjectionM2)
      : bldg.buildingFootprintM2) * 100,
  ) / 100;
  const maxAllowedCoverM2 = Math.round(((boundary.areaM2 * survey.maxSiteCoverPct) / 100) * 100) / 100;
  const siteCoverPct = boundary.areaM2 > 0 ? Math.round((effectiveCoverM2 / boundary.areaM2) * 1000) / 10 : 0;
  const excessCoverM2 = Math.max(0, Math.round((effectiveCoverM2 - maxAllowedCoverM2) * 1000) / 1000);
  const minTrimPerimeterFor450MmEaveM =
    excessCoverM2 > 0 ? Math.ceil((excessCoverM2 / 0.45) * 100) / 100 : null;

  if (boundary.areaM2 > 0 && effectiveCoverM2 > maxAllowedCoverM2 + 0.001) {
    findings.push({
      id: "site-cover-exceeded",
      category: "site-cover",
      severity: "fail",
      title: `Site cover ${siteCoverPct.toFixed(1)}% exceeds ${survey.maxSiteCoverPct}% covenant/code cap`,
      detail: `Effective cover ${effectiveCoverM2.toFixed(2)} m²${survey.eaveIncludedInSiteCover ? " (eaves included)" : ""} exceeds the ${maxAllowedCoverM2.toFixed(2)} m² limit on ${boundary.areaM2.toFixed(2)} m² by ${excessCoverM2.toFixed(3)} m². A 450 mm eave trim requires at least ${minTrimPerimeterFor450MmEaveM?.toFixed(2)} m of trimmed eave perimeter (or footprint reduction).`,
    });
  }

  // 3. Building height cap (evaluated above interpolated Natural Ground Level when contours are present)
  let footprintNglRangeM: SiteComplianceReport["footprintNglRangeM"] = null;
  let maxHeightAboveNglM: number | null = null;
  if (survey.contours.length >= 2 && bldg.points.length > 0 && bldg.maxHeightM > 0) {
    let minRl = Number.POSITIVE_INFINITY;
    let maxRl = Number.NEGATIVE_INFINITY;
    for (const p of bldg.points) {
      const rl = interpolateNglAhdM(p.pt, survey.contours);
      if (rl !== null) {
        if (rl < minRl) minRl = rl;
        if (rl > maxRl) maxRl = rl;
      }
    }
    if (Number.isFinite(minRl) && Number.isFinite(maxRl)) {
      const fallUnderFootprintM = Math.round((maxRl - minRl) * 100) / 100;
      const fflDatumRlM = Math.round(((minRl + maxRl) / 2) * 100) / 100;
      footprintNglRangeM = {
        minRlM: Math.round(minRl * 100) / 100,
        maxRlM: Math.round(maxRl * 100) / 100,
        fflDatumRlM,
        fallUnderFootprintM,
      };
      // Worst-case vertical height above sloped NGL occurs over the downslope edge of the footprint
      maxHeightAboveNglM = Math.round((bldg.maxHeightM + Math.max(0, fflDatumRlM - minRl)) * 100) / 100;
    }
  }
  const governingHeightM = maxHeightAboveNglM !== null ? Math.max(bldg.maxHeightM, maxHeightAboveNglM) : bldg.maxHeightM;
  if (governingHeightM > survey.maxBuildingHeightM + 0.01) {
    findings.push({
      id: "building-height-exceeded",
      category: "height",
      severity: "fail",
      title: `Building height ${governingHeightM.toFixed(2)} m${maxHeightAboveNglM !== null ? " above NGL" : ""} exceeds ${survey.maxBuildingHeightM.toFixed(2)} m cap`,
      detail:
        maxHeightAboveNglM !== null && footprintNglRangeM
          ? `Authored model reaches ${bldg.maxHeightM.toFixed(2)} m above FFL (datum RL ${footprintNglRangeM.fflDatumRlM.toFixed(2)} m AHD) and ${maxHeightAboveNglM.toFixed(2)} m above interpolated Natural Ground Level at the downslope footprint corner (RL ${footprintNglRangeM.minRlM.toFixed(2)} m AHD; ${footprintNglRangeM.fallUnderFootprintM.toFixed(2)} m fall under footprint; cap ${survey.maxBuildingHeightM.toFixed(2)} m).`
          : `Top of authored model reaches ${bldg.maxHeightM.toFixed(2)} m above FFL 0.000 (limit: ${survey.maxBuildingHeightM.toFixed(2)} m).`,
    });
  }

  // 4. TPZ zero-works encroachment
  let tpzViolations = 0;
  for (const tpz of survey.tpzZones) {
    const encroachers = new Set<string>();
    let worstIntrusionMm = 0;
    for (const seg of bldg.segments) {
      const dist = pointToSegmentDistanceMm(tpz.centerMm, seg.a, seg.b);
      if (dist < tpz.radiusMm - 1) {
        encroachers.add(seg.label);
        worstIntrusionMm = Math.max(worstIntrusionMm, Math.round(tpz.radiusMm - dist));
      }
    }
    for (const pt of bldg.points) {
      const dist = Math.hypot(pt.pt[0] - tpz.centerMm[0], pt.pt[1] - tpz.centerMm[1]);
      if (dist < tpz.radiusMm - 1) {
        encroachers.add(pt.label);
        worstIntrusionMm = Math.max(worstIntrusionMm, Math.round(tpz.radiusMm - dist));
      }
    }
    if (encroachers.size > 0) {
      tpzViolations += encroachers.size;
      const list = [...encroachers].slice(0, 4).join(", ");
      findings.push({
        id: `tpz-encroach-${tpz.id}`,
        category: "tpz",
        severity: tpz.noWorks ? "fail" : "hold",
        title: `TPZ encroachment into ${tpz.label} (${worstIntrusionMm} mm inside ${(tpz.radiusMm / 1000).toFixed(1)} m radius)`,
        detail: `${encroachers.size} element(s) enter the ${tpz.noWorks ? "zero-works " : ""}Tree Protection Zone (${list}${encroachers.size > 4 ? "…" : ""}). Relocate structure or footings clear of the ${(tpz.radiusMm / 1000).toFixed(1)} m TPZ.`,
      });
    }
  }

  // 5. Easement overlap
  let easementViolations = 0;
  for (const ease of survey.easements) {
    const overlapping = new Set<string>();
    for (const seg of bldg.segments) {
      if (segmentIntersectsPolygon(seg.a, seg.b, ease.polygonMm)) overlapping.add(seg.label);
    }
    for (const pt of bldg.points) {
      if (pointInPolygon(pt.pt, ease.polygonMm)) overlapping.add(pt.label);
    }
    if (overlapping.size > 0) {
      easementViolations += overlapping.size;
      const list = [...overlapping].slice(0, 4).join(", ");
      findings.push({
        id: `easement-overlap-${ease.id}`,
        category: "easement",
        severity: "fail",
        title: `Easement encroachment into ${ease.label}`,
        detail: `${overlapping.size} element(s) overlap ${ease.authority ? `${ease.authority} ` : ""}easement (${list}${overlapping.size > 4 ? "…" : ""}). Zero works permitted without authority consent.`,
      });
    }
  }

  // 6. Boundary & setback clearance
  let boundaryViolations = 0;
  let setbackViolations = 0;
  if (boundary.verticesMm.length >= 3 && bldg.points.length > 0) {
    const outsideSet = new Set<string>();
    const setbackSet = new Set<string>();
    let minClearanceMm = Number.POSITIVE_INFINITY;
    const minReqSetbackMm = Math.min(survey.frontSetbackMm, survey.rearSetbackMm, survey.sideSetbackMm);

    for (const pt of bldg.points) {
      if (!pointInPolygon(pt.pt, boundary.verticesMm)) {
        outsideSet.add(pt.label);
        continue;
      }
      // Compute shortest distance to any boundary edge
      let dMin = Number.POSITIVE_INFINITY;
      for (let i = 0; i < boundary.verticesMm.length; i++) {
        const a = boundary.verticesMm[i]!;
        const b = boundary.verticesMm[(i + 1) % boundary.verticesMm.length]!;
        const d = pointToSegmentDistanceMm(pt.pt, a, b);
        if (d < dMin) dMin = d;
      }
      if (dMin < minClearanceMm) minClearanceMm = dMin;
      if (minReqSetbackMm > 0 && dMin < minReqSetbackMm - 1) {
        setbackSet.add(pt.label);
      }
    }
    if (outsideSet.size > 0) {
      boundaryViolations = outsideSet.size;
      findings.push({
        id: "boundary-outside",
        category: "setback",
        severity: "fail",
        title: `${outsideSet.size} element(s) extend outside surveyed lot boundary`,
        detail: `Move authored geometry inside ${survey.lotPlan || "the surveyed parcel"} (${[...outsideSet].slice(0, 4).join(", ")}${outsideSet.size > 4 ? "…" : ""}).`,
      });
    } else if (setbackSet.size > 0) {
      setbackViolations = setbackSet.size;
      findings.push({
        id: "setback-encroachment",
        category: "setback",
        severity: "fail",
        title: `Setback clearance ${Math.round(minClearanceMm)} mm is under ${minReqSetbackMm} mm minimum setback`,
        detail: `${setbackSet.size} element(s) sit closer than the ${minReqSetbackMm} mm minimum boundary setback (${[...setbackSet].slice(0, 4).join(", ")}${setbackSet.size > 4 ? "…" : ""}).`,
      });
    }
  }

  const hasFail = findings.some((f) => f.severity === "fail");
  const hasHold = findings.some((f) => f.severity === "hold");
  const overallStatus = hasFail ? "fail" : hasHold ? "hold" : "pass";

  const clauseMatrix: SiteComplianceClause[] = [
    {
      id: "clause-survey-h1",
      clause: "GDA2020 / RP Survey (Gate H1)",
      requirement: "Registered closed boundary (<= 50 mm misclose) + signed surveyor ref",
      measured: boundary.verticesMm.length >= 3
        ? `${boundary.areaM2.toFixed(2)} m² · misclose ${boundary.miscloseMm} mm · ${survey.surveySigned ? `Signed (${survey.surveyorRef || "ref recorded"})` : "UNSIGNED"}`
        : "Boundary missing",
      status: boundary.verticesMm.length < 3 || !survey.surveySigned ? "hold" : boundary.miscloseMm > 50 ? "fail" : "pass",
    },
    {
      id: "clause-site-cover",
      clause: "City Plan / Covenant Site Cover",
      requirement: `<= ${survey.maxSiteCoverPct}% (${maxAllowedCoverM2.toFixed(2)} m²)${survey.eaveIncludedInSiteCover ? " inc. eaves" : ""}`,
      measured: boundary.areaM2 > 0 ? `${siteCoverPct.toFixed(1)}% (${effectiveCoverM2.toFixed(2)} m²)` : "Awaiting lot area",
      status: boundary.areaM2 <= 0 ? "hold" : effectiveCoverM2 > maxAllowedCoverM2 + 0.001 ? "fail" : "pass",
    },
    {
      id: "clause-ngl-height",
      clause: "QDC / City Plan Max Height (NGL)",
      requirement: `<= ${survey.maxBuildingHeightM.toFixed(2)} m above Natural Ground Level`,
      measured: maxHeightAboveNglM !== null && footprintNglRangeM
        ? `${maxHeightAboveNglM.toFixed(2)} m above NGL (${bldg.maxHeightM.toFixed(2)} m above FFL; RL ${footprintNglRangeM.minRlM.toFixed(1)}–${footprintNglRangeM.maxRlM.toFixed(1)} m)`
        : survey.contours.length >= 2 && bldg.maxHeightM <= 0
          ? `No building authored yet (contours RL ${contourSummary.minRlM}–${contourSummary.maxRlM} m ready)`
          : `${bldg.maxHeightM.toFixed(2)} m above FFL (add >= 2 contours for NGL check)`,
      status: governingHeightM > survey.maxBuildingHeightM + 0.01 ? "fail" : survey.contours.length < 2 ? "info" : "pass",
    },
    {
      id: "clause-as4970-tpz",
      clause: "AS 4970-2009 Tree Protection Zone",
      requirement: survey.tpzZones.length ? `Zero works inside ${survey.tpzZones.length} mapped TPZ(s)` : "No TPZ zones mapped",
      measured: tpzViolations === 0 ? "0 encroachments" : `${tpzViolations} encroaching element(s)`,
      status: tpzViolations > 0 ? "fail" : "pass",
    },
    {
      id: "clause-easement",
      clause: "Utility / Authority Easement",
      requirement: survey.easements.length ? `Zero overlap with ${survey.easements.length} mapped easement(s)` : "No easements mapped",
      measured: easementViolations === 0 ? "0 overlaps" : `${easementViolations} overlapping element(s)`,
      status: easementViolations > 0 ? "fail" : "pass",
    },
    {
      id: "clause-qdc-setbacks",
      clause: "QDC MP1.2 Boundary & Setbacks",
      requirement: `Front ${(survey.frontSetbackMm / 1000).toFixed(1)} m / Rear ${(survey.rearSetbackMm / 1000).toFixed(1)} m / Side ${(survey.sideSetbackMm / 1000).toFixed(1)} m`,
      measured: boundaryViolations > 0
        ? `${boundaryViolations} outside boundary`
        : setbackViolations > 0
          ? `${setbackViolations} inside min setback`
          : "Within surveyed envelope",
      status: boundaryViolations > 0 || setbackViolations > 0 ? "fail" : "pass",
    },
    {
      id: "clause-overlays-geotech",
      clause: "AS 3959 Bushfire / AS 2870 Geotech",
      requirement: "Overlay & site classification declared for RPEQ / certifier",
      measured: [survey.bushfireOverlay, survey.landslideOverlay, survey.siteClass].filter(Boolean).join(" · ") || "Not declared",
      status: survey.bushfireOverlay || survey.siteClass ? "pass" : "info",
    },
  ];

  return {
    lotPlan: survey.lotPlan || "Unnamed parcel",
    surveySigned: survey.surveySigned,
    lotAreaM2: boundary.areaM2,
    miscloseMm: boundary.miscloseMm,
    maxAllowedCoverM2,
    buildingFootprintM2: bldg.buildingFootprintM2,
    roofProjectionM2: bldg.roofProjectionM2,
    effectiveCoverM2,
    siteCoverPct,
    maxSiteCoverPct: survey.maxSiteCoverPct,
    excessCoverM2,
    minTrimPerimeterFor450MmEaveM,
    maxBuildingHeightM: bldg.maxHeightM,
    maxHeightAboveNglM,
    footprintNglRangeM,
    maxAllowedHeightM: survey.maxBuildingHeightM,
    contourSummary,
    tpzViolations,
    easementViolations,
    boundaryViolations,
    setbackViolations,
    overallStatus,
    findings,
    clauseMatrix,
  };
}
