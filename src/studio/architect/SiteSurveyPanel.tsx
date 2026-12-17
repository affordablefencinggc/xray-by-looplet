import { useEffect, useMemo, useState } from "react";
import type { ArchitectProject, Point } from "./model.ts";
import {
  clearSiteSurvey,
  createEmptySiteSurvey,
  createLot412BenchmarkDraft,
  effectiveBoundaryPolygon,
  loadSiteSurvey,
  parseCoordinateLinesToMm,
  saveSiteSurvey,
  SITE_SURVEY_CHANGED_EVENT,
  type SiteSurvey,
  type SurveyBearingLeg,
} from "./siteSurvey.ts";
import { evaluateSiteCompliance } from "./siteComplianceCheck.ts";
import "./siteSurveyPanel.css";

type Props = {
  project: ArchitectProject;
  onOpenChecks?: () => void;
};

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function SiteSurveyPanel({ project, onOpenChecks }: Props) {
  const [survey, setSurvey] = useState<SiteSurvey>(() => {
    try {
      return loadSiteSurvey(project.id, window.localStorage) ?? createEmptySiteSurvey(project.id);
    } catch {
      return createEmptySiteSurvey(project.id);
    }
  });
  const [coordPaste, setCoordPaste] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      setSurvey(loadSiteSurvey(project.id, window.localStorage) ?? createEmptySiteSurvey(project.id));
      setError("");
    } catch (caught) {
      setSurvey(createEmptySiteSurvey(project.id));
      setError(caught instanceof Error ? caught.message : "Saved site survey could not be read.");
    }
  }, [project.id]);

  useEffect(() => {
    const onExternal = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (detail?.projectId && detail.projectId !== project.id) return;
      try {
        setSurvey(loadSiteSurvey(project.id, window.localStorage) ?? createEmptySiteSurvey(project.id));
      } catch {
        /* ignore external read errors */
      }
    };
    window.addEventListener(SITE_SURVEY_CHANGED_EVENT, onExternal);
    return () => window.removeEventListener(SITE_SURVEY_CHANGED_EVENT, onExternal);
  }, [project.id]);

  const boundary = useMemo(() => effectiveBoundaryPolygon(survey), [survey]);
  const compliance = useMemo(() => evaluateSiteCompliance(survey, project), [survey, project]);

  function persist(next: SiteSurvey, message?: string) {
    try {
      const saved = saveSiteSurvey(project.id, next, window.localStorage);
      setSurvey(saved);
      setError("");
      if (message) setNotice(message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save site survey.");
    }
  }

  function patch(partial: Partial<SiteSurvey>) {
    persist({ ...survey, ...partial });
  }

  function updateLeg(id: string, change: Partial<SurveyBearingLeg>) {
    const nextLegs = survey.bearingLegs.map((leg) => (leg.id === id ? { ...leg, ...change } : leg));
    patch({ bearingLegs: nextLegs, entryMode: "bearings" });
  }

  function addLeg() {
    const nextBearing = (survey.bearingLegs.length * 90 + 90) % 360;
    patch({
      entryMode: "bearings",
      bearingLegs: [
        ...survey.bearingLegs,
        { id: makeId("leg"), label: `Boundary ${survey.bearingLegs.length + 1}`, bearingDeg: nextBearing, distanceM: 20 },
      ],
    });
  }

  function removeLeg(id: string) {
    patch({ bearingLegs: survey.bearingLegs.filter((leg) => leg.id !== id) });
  }

  function applyCoordPaste() {
    const verts = parseCoordinateLinesToMm(coordPaste);
    if (verts.length < 3) {
      setError("Paste at least 3 corner coordinates (one `x_m, y_m` pair per line).");
      return;
    }
    persist({ ...survey, entryMode: "vertices", boundaryVerticesMm: verts }, `Loaded ${verts.length} surveyed corner vertices.`);
  }

  function addTpz() {
    const cx = boundary.verticesMm.length
      ? Math.round(boundary.verticesMm.reduce((s, p) => s + p[0], 0) / boundary.verticesMm.length)
      : 10000;
    const cy = boundary.verticesMm.length
      ? Math.round(boundary.verticesMm.reduce((s, p) => s + p[1], 0) / boundary.verticesMm.length)
      : 10000;
    patch({
      tpzZones: [
        ...survey.tpzZones,
        {
          id: makeId("tpz"),
          label: `Protected tree ${survey.tpzZones.length + 1}`,
          species: "",
          centerMm: [cx, cy],
          radiusMm: 5000,
          noWorks: true,
        },
      ],
    });
  }

  function addEasement() {
    const verts = boundary.verticesMm;
    const maxX = verts.length ? Math.max(...verts.map((v) => v[0])) : 20000;
    const maxY = verts.length ? Math.max(...verts.map((v) => v[1])) : 30000;
    const minX = verts.length ? Math.min(...verts.map((v) => v[0])) : 0;
    patch({
      easements: [
        ...survey.easements,
        {
          id: makeId("ease"),
          label: `Service easement ${survey.easements.length + 1}`,
          authority: "",
          polygonMm: [
            [minX, maxY - 2000],
            [maxX, maxY - 2000],
            [maxX, maxY],
            [minX, maxY],
          ],
        },
      ],
    });
  }

  function addContour() {
    patch({
      contours: [
        ...survey.contours,
        { id: makeId("rl"), xMm: 0, yMm: 0, rlAhdM: 20.0 },
      ],
    });
  }

  function handleLoadLot412() {
    persist(
      createLot412BenchmarkDraft(project.id),
      "Loaded Lot 412 RP214890 unsigned draft (812.0 m², 35% cover cap, 6.4 m Tallowwood TPZ, 2.0 m Energex easement). Gate H1 stays HELD until signed off.",
    );
  }

  function handleReset() {
    clearSiteSurvey(project.id, window.localStorage);
    setSurvey(createEmptySiteSurvey(project.id));
    setNotice("Cleared saved site survey for this project.");
    setError("");
  }

  // Compute SVG viewBox across lot polygon, TPZ circles, easements, and authored building
  const svgModel = useMemo(() => {
    const allPts: Point[] = [...boundary.verticesMm];
    for (const e of survey.easements) allPts.push(...e.polygonMm);
    for (const t of survey.tpzZones) {
      allPts.push([t.centerMm[0] - t.radiusMm, t.centerMm[1] - t.radiusMm]);
      allPts.push([t.centerMm[0] + t.radiusMm, t.centerMm[1] + t.radiusMm]);
    }
    for (const w of project.walls) {
      if (w.lifecycle?.status === "demolished") continue;
      allPts.push(w.a, w.b);
    }
    if (allPts.length === 0) {
      return { viewBox: "-2000 -2000 24000 34000", pad: 2000, hasContent: false };
    }
    const minX = Math.min(...allPts.map((p) => p[0]));
    const maxX = Math.max(...allPts.map((p) => p[0]));
    const minY = Math.min(...allPts.map((p) => p[1]));
    const maxY = Math.max(...allPts.map((p) => p[1]));
    const span = Math.max(maxX - minX, maxY - minY, 6000);
    const pad = Math.round(span * 0.14);
    return {
      viewBox: `${minX - pad} ${minY - pad} ${Math.max(maxX - minX, 4000) + pad * 2} ${Math.max(maxY - minY, 4000) + pad * 2}`,
      pad,
      hasContent: true,
    };
  }, [boundary.verticesMm, survey.easements, survey.tpzZones, project.walls]);

  const strokeScale = useMemo(() => {
    const parts = svgModel.viewBox.split(" ").map(Number);
    return Math.max(80, Math.round(((parts[2] ?? 24000) / 320)));
  }, [svgModel.viewBox]);

  return (
    <section className="site-survey-panel" aria-label="Site survey, boundary and covenant rules">
      <header className="site-survey-header">
        <div>
          <p className="site-survey-kicker">Site envelope · Cadastral &amp; Planning Gate</p>
          <h2>Site survey, setbacks &amp; covenant rules</h2>
          <p>
            Enter registered lot bearings, 1 m AHD contours, Tree Protection Zones and easements. Everything here feeds
            Checks live and travels inside v4 project backups.
          </p>
        </div>
        <div className="site-survey-actions">
          <button type="button" onClick={handleLoadLot412}>
            Load Lot 412 RP214890 draft
          </button>
          {onOpenChecks && (
            <button type="button" onClick={onOpenChecks}>
              Open Checks gate
            </button>
          )}
          <button type="button" onClick={handleReset}>
            Clear survey
          </button>
        </div>
      </header>

      {error && <p className="site-survey-banner is-fail" role="alert">{error}</p>}
      {notice && <p className="site-survey-banner is-info" role="status">{notice}</p>}

      {/* Live Compliance Summary Strip */}
      <div className="site-survey-metrics" data-testid="site-survey-metrics">
        <div className="site-metric">
          <span>Gate status</span>
          <strong className={`site-status-pill is-${compliance.overallStatus}`}>
            {compliance.overallStatus === "pass"
              ? "PASS · Clear"
              : compliance.overallStatus === "hold"
                ? "HOLD · Unsigned"
                : `FAIL · ${compliance.findings.filter((f) => f.severity === "fail").length} issue(s)`}
          </strong>
        </div>
        <div className="site-metric">
          <span>Lot area</span>
          <strong>{boundary.areaM2 > 0 ? `${boundary.areaM2.toFixed(2)} m²` : "Not set"}</strong>
          <small>{boundary.miscloseMm > 0 ? `Misclose ${boundary.miscloseMm} mm` : `Perimeter ${boundary.perimeterM.toFixed(1)} m`}</small>
        </div>
        <div className="site-metric">
          <span>Site cover ({survey.eaveIncludedInSiteCover ? "inc. eaves" : "walls/slab"})</span>
          <strong>
            {boundary.areaM2 > 0 ? `${compliance.siteCoverPct.toFixed(1)}% / ${survey.maxSiteCoverPct}%` : "—"}
          </strong>
          <small>
            {compliance.effectiveCoverM2.toFixed(2)} m² / {compliance.maxAllowedCoverM2.toFixed(2)} m² cap
          </small>
        </div>
        <div className="site-metric">
          <span>TPZ &amp; Easements</span>
          <strong>
            {compliance.tpzViolations + compliance.easementViolations === 0
              ? "Clear"
              : `${compliance.tpzViolations} TPZ · ${compliance.easementViolations} Ease.`}
          </strong>
          <small>
            {survey.tpzZones.length} TPZ · {survey.easements.length} easement(s)
          </small>
        </div>
        <div className="site-metric">
          <span>Contours &amp; NGL height</span>
          <strong>
            {compliance.maxHeightAboveNglM !== null
              ? `${compliance.maxHeightAboveNglM.toFixed(2)} m / ${survey.maxBuildingHeightM.toFixed(1)} m`
              : compliance.contourSummary.count > 0
                ? `${compliance.contourSummary.fallM.toFixed(2)} m fall`
                : "None"}
          </strong>
          <small>
            {compliance.contourSummary.count > 0
              ? `RL ${compliance.contourSummary.minRlM}–${compliance.contourSummary.maxRlM} m (${compliance.contourSummary.maxSlopePct}% max)`
              : "Add 1 m spot levels"}
          </small>
        </div>
      </div>

      <div className="site-survey-grid">
        {/* Left column: Cadastral & Planning Inputs */}
        <div className="site-survey-col">
          <section className="site-card">
            <h3>1. Parcel identity &amp; surveyor sign-off</h3>
            <div className="site-form-grid">
              <label>
                <span>Lot / Plan</span>
                <input
                  aria-label="Lot and plan"
                  placeholder="e.g. Lot 412 RP214890"
                  value={survey.lotPlan}
                  onChange={(e) => patch({ lotPlan: e.target.value })}
                />
              </label>
              <label>
                <span>Council / Planning scheme</span>
                <input
                  aria-label="Council or planning scheme"
                  placeholder="e.g. City of Gold Coast (City Plan v11)"
                  value={survey.council}
                  onChange={(e) => patch({ council: e.target.value })}
                />
              </label>
              <label className="site-span-2">
                <span>Site address</span>
                <input
                  aria-label="Site address"
                  placeholder="Street address, suburb, state, postcode"
                  value={survey.address}
                  onChange={(e) => patch({ address: e.target.value })}
                />
              </label>
              <label>
                <span>Datum / CRS</span>
                <input
                  aria-label="Datum and CRS"
                  value={survey.datum}
                  onChange={(e) => patch({ datum: e.target.value })}
                />
              </label>
              <label>
                <span>Registered surveyor reference</span>
                <input
                  aria-label="Surveyor reference"
                  placeholder="Surveyor cert / drawing ref"
                  value={survey.surveyorRef}
                  onChange={(e) => patch({ surveyorRef: e.target.value })}
                />
              </label>
            </div>
            <label className="site-checkbox-row">
              <input
                type="checkbox"
                checked={survey.surveySigned}
                onChange={(e) => patch({ surveySigned: e.target.checked })}
              />
              <span>
                <strong>Registered surveyor sign-off verified</strong> (unticked keeps Gate H1 on HOLD so unverified
                envelopes cannot be released)
              </span>
            </label>
          </section>

          <section className="site-card">
            <h3>2. Planning overlays, setbacks &amp; covenant caps</h3>
            <div className="site-form-grid">
              <label>
                <span>Max site cover (%)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={survey.maxSiteCoverPct}
                  onChange={(e) => patch({ maxSiteCoverPct: Number(e.target.value) || 35 })}
                />
              </label>
              <label>
                <span>Max building height (m)</span>
                <input
                  type="number"
                  min={1}
                  max={300}
                  step={0.1}
                  value={survey.maxBuildingHeightM}
                  onChange={(e) => patch({ maxBuildingHeightM: Number(e.target.value) || 9 })}
                />
              </label>
              <label>
                <span>Front setback (mm)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={survey.frontSetbackMm}
                  onChange={(e) => patch({ frontSetbackMm: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>Rear setback (mm)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={survey.rearSetbackMm}
                  onChange={(e) => patch({ rearSetbackMm: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>Side setback (mm)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={survey.sideSetbackMm}
                  onChange={(e) => patch({ sideSetbackMm: Number(e.target.value) || 0 })}
                />
              </label>
              <label>
                <span>AS 2870 site class</span>
                <input
                  placeholder="e.g. Class P (bored piers)"
                  value={survey.siteClass}
                  onChange={(e) => patch({ siteClass: e.target.value })}
                />
              </label>
              <label>
                <span>Bushfire overlay</span>
                <input
                  placeholder="e.g. BAL-29 (AS 3959)"
                  value={survey.bushfireOverlay}
                  onChange={(e) => patch({ bushfireOverlay: e.target.value })}
                />
              </label>
              <label>
                <span>Landslide / flood overlay</span>
                <input
                  placeholder="e.g. Landslide Hazard Overlay"
                  value={survey.landslideOverlay}
                  onChange={(e) => patch({ landslideOverlay: e.target.value })}
                />
              </label>
            </div>
            <label className="site-checkbox-row">
              <input
                type="checkbox"
                checked={survey.eaveIncludedInSiteCover}
                onChange={(e) => patch({ eaveIncludedInSiteCover: e.target.checked })}
              />
              <span>Include roof eave overhang in site-cover % (QLD / covenant rule)</span>
            </label>
          </section>

          <section className="site-card">
            <div className="site-card-head">
              <h3>3. Lot boundary bearings &amp; distances</h3>
              <button type="button" onClick={addLeg}>+ Add leg</button>
            </div>
            {survey.bearingLegs.length === 0 ? (
              <p className="site-muted">No boundary legs entered yet. Add metes-and-bounds legs or paste coordinates below.</p>
            ) : (
              <div className="site-table-wrap">
                <table className="site-table">
                  <thead>
                    <tr>
                      <th>Boundary</th>
                      <th>Bearing (°)</th>
                      <th>Length (m)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {survey.bearingLegs.map((leg) => (
                      <tr key={leg.id}>
                        <td>
                          <input
                            aria-label="Boundary label"
                            value={leg.label}
                            onChange={(e) => updateLeg(leg.id, { label: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={360}
                            step={0.1}
                            aria-label="Bearing degrees"
                            value={leg.bearingDeg}
                            onChange={(e) => updateLeg(leg.id, { bearingDeg: Number(e.target.value) || 0 })}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0.1}
                            step={0.01}
                            aria-label="Distance metres"
                            value={leg.distanceM}
                            onChange={(e) => updateLeg(leg.id, { distanceM: Math.max(0.1, Number(e.target.value) || 0.1) })}
                          />
                        </td>
                        <td>
                          <button type="button" className="site-row-del" onClick={() => removeLeg(leg.id)}>×</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details className="site-paste-box">
              <summary>Or paste corner coordinates (`x_m, y_m` per line)</summary>
              <textarea
                rows={3}
                placeholder={"0, 0\n20.3, 0\n20.3, 40.0\n0, 40.0"}
                value={coordPaste}
                onChange={(e) => setCoordPaste(e.target.value)}
              />
              <button type="button" onClick={applyCoordPaste}>Apply pasted corners</button>
            </details>
          </section>
        </div>

        {/* Right column: Live Site Envelope SVG + TPZ + Easements + Contours + Findings */}
        <div className="site-survey-col">
          <section className="site-card">
            <div className="site-card-head">
              <h3>Site envelope &amp; authored footprint preview</h3>
              <span className="site-svg-legend">Lot · TPZ (dashed) · Easement (hatched) · Building</span>
            </div>
            <div className="site-svg-frame">
              <svg viewBox={svgModel.viewBox} role="img" aria-label="Surveyed lot boundary and building footprint diagram">
                <defs>
                  <pattern id="site-ease-hatch" width={strokeScale * 6} height={strokeScale * 6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2={strokeScale * 6} stroke="#8f352f" strokeWidth={strokeScale * 0.9} strokeOpacity="0.45" />
                  </pattern>
                </defs>
                {/* Lot boundary polygon */}
                {boundary.verticesMm.length >= 3 && (
                  <polygon
                    points={boundary.verticesMm.map((p) => `${p[0]},${p[1]}`).join(" ")}
                    fill="#f7f4ec"
                    stroke="#1c1812"
                    strokeWidth={strokeScale * 1.4}
                  />
                )}
                {/* Easements */}
                {survey.easements.map((ease) => (
                  <polygon
                    key={ease.id}
                    points={ease.polygonMm.map((p) => `${p[0]},${p[1]}`).join(" ")}
                    fill="url(#site-ease-hatch)"
                    stroke="#8f352f"
                    strokeWidth={strokeScale}
                    strokeDasharray={`${strokeScale * 4} ${strokeScale * 2}`}
                  />
                ))}
                {/* TPZ exclusion circles */}
                {survey.tpzZones.map((tpz) => (
                  <g key={tpz.id}>
                    <circle
                      cx={tpz.centerMm[0]}
                      cy={tpz.centerMm[1]}
                      r={tpz.radiusMm}
                      fill="#8a641f"
                      fillOpacity="0.14"
                      stroke="#8a641f"
                      strokeWidth={strokeScale * 1.1}
                      strokeDasharray={`${strokeScale * 5} ${strokeScale * 3}`}
                    />
                    <circle cx={tpz.centerMm[0]} cy={tpz.centerMm[1]} r={strokeScale * 2.2} fill="#8a641f" />
                  </g>
                ))}
                {/* Authored building slabs & walls */}
                {project.slabs
                  .filter((s) => s.lifecycle?.status !== "demolished")
                  .map((s) => (
                    <polygon
                      key={s.id}
                      points={s.points.map((p) => `${p[0]},${p[1]}`).join(" ")}
                      fill="#d8d1c2"
                      fillOpacity="0.72"
                      stroke="#26221c"
                      strokeWidth={strokeScale * 0.9}
                    />
                  ))}
                {project.walls
                  .filter((w) => w.lifecycle?.status !== "demolished")
                  .map((w) => (
                    <line
                      key={w.id}
                      x1={w.a[0]}
                      y1={w.a[1]}
                      x2={w.b[0]}
                      y2={w.b[1]}
                      stroke="#1c1812"
                      strokeWidth={strokeScale * 1.6}
                    />
                  ))}
                {/* Contour spot levels */}
                {survey.contours.map((c) => (
                  <g key={c.id}>
                    <circle cx={c.xMm} cy={c.yMm} r={strokeScale * 1.5} fill="#433c32" />
                    <text
                      x={c.xMm + strokeScale * 2.4}
                      y={c.yMm - strokeScale * 1.2}
                      fontSize={strokeScale * 6.5}
                      fill="#433c32"
                    >
                      RL {c.rlAhdM.toFixed(1)}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
            {compliance.findings.length > 0 ? (
              <ul className="site-findings-list" data-testid="site-survey-findings">
                {compliance.findings.map((f) => (
                  <li key={f.id} className={`is-${f.severity}`}>
                    <strong>{f.title}</strong>
                    <p>{f.detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="site-pass-note">
                Signed survey verified and current authored geometry clears site cover, height, TPZ, easement and setback gates.
              </p>
            )}
          </section>

          <section className="site-card">
            <div className="site-card-head">
              <h3>4. Tree Protection Zones (TPZ)</h3>
              <button type="button" onClick={addTpz}>+ Add TPZ</button>
            </div>
            {survey.tpzZones.length === 0 ? (
              <p className="site-muted">No TPZ exclusions recorded.</p>
            ) : (
              <div className="site-list-stack">
                {survey.tpzZones.map((tpz) => (
                  <div key={tpz.id} className="site-subitem">
                    <div className="site-form-grid">
                      <label>
                        <span>Tree / TPZ label</span>
                        <input
                          value={tpz.label}
                          onChange={(e) =>
                            patch({
                              tpzZones: survey.tpzZones.map((t) => (t.id === tpz.id ? { ...t, label: e.target.value } : t)),
                            })
                          }
                        />
                      </label>
                      <label>
                        <span>Radius (mm)</span>
                        <input
                          type="number"
                          min={500}
                          step={100}
                          value={tpz.radiusMm}
                          onChange={(e) =>
                            patch({
                              tpzZones: survey.tpzZones.map((t) =>
                                t.id === tpz.id ? { ...t, radiusMm: Math.max(500, Number(e.target.value) || 500) } : t,
                              ),
                            })
                          }
                        />
                      </label>
                      <label>
                        <span>Centre X (mm)</span>
                        <input
                          type="number"
                          step={100}
                          value={tpz.centerMm[0]}
                          onChange={(e) =>
                            patch({
                              tpzZones: survey.tpzZones.map((t) =>
                                t.id === tpz.id ? { ...t, centerMm: [Number(e.target.value) || 0, t.centerMm[1]] } : t,
                              ),
                            })
                          }
                        />
                      </label>
                      <label>
                        <span>Centre Y (mm)</span>
                        <input
                          type="number"
                          step={100}
                          value={tpz.centerMm[1]}
                          onChange={(e) =>
                            patch({
                              tpzZones: survey.tpzZones.map((t) =>
                                t.id === tpz.id ? { ...t, centerMm: [t.centerMm[0], Number(e.target.value) || 0] } : t,
                              ),
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="site-subitem-foot">
                      <label className="site-checkbox-row compact">
                        <input
                          type="checkbox"
                          checked={tpz.noWorks}
                          onChange={(e) =>
                            patch({
                              tpzZones: survey.tpzZones.map((t) => (t.id === tpz.id ? { ...t, noWorks: e.target.checked } : t)),
                            })
                          }
                        />
                        <span>Zero-works exclusion (AS 4970)</span>
                      </label>
                      <button
                        type="button"
                        className="site-row-del"
                        onClick={() => patch({ tpzZones: survey.tpzZones.filter((t) => t.id !== tpz.id) })}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="site-card">
            <div className="site-card-head">
              <h3>5. Easements &amp; 1 m AHD contours</h3>
              <div className="site-card-head-btns">
                <button type="button" onClick={addEasement}>+ Add easement</button>
                <button type="button" onClick={addContour}>+ Add RL spot</button>
              </div>
            </div>
            {survey.easements.map((ease) => (
              <div key={ease.id} className="site-subitem">
                <div className="site-form-grid">
                  <label>
                    <span>Easement label</span>
                    <input
                      value={ease.label}
                      onChange={(e) =>
                        patch({
                          easements: survey.easements.map((x) => (x.id === ease.id ? { ...x, label: e.target.value } : x)),
                        })
                      }
                    />
                  </label>
                  <label>
                    <span>Authority</span>
                    <input
                      value={ease.authority}
                      onChange={(e) =>
                        patch({
                          easements: survey.easements.map((x) => (x.id === ease.id ? { ...x, authority: e.target.value } : x)),
                        })
                      }
                    />
                  </label>
                </div>
                <div className="site-subitem-foot">
                  <small>{ease.polygonMm.length} boundary corners recorded</small>
                  <button
                    type="button"
                    className="site-row-del"
                    onClick={() => patch({ easements: survey.easements.filter((x) => x.id !== ease.id) })}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            {survey.contours.length > 0 && (
              <div className="site-table-wrap" style={{ marginTop: "10px" }}>
                <table className="site-table">
                  <thead>
                    <tr>
                      <th>X (mm)</th>
                      <th>Y (mm)</th>
                      <th>RL AHD (m)</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {survey.contours.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <input
                            type="number"
                            value={c.xMm}
                            onChange={(e) =>
                              patch({
                                contours: survey.contours.map((pt) =>
                                  pt.id === c.id ? { ...pt, xMm: Number(e.target.value) || 0 } : pt,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            value={c.yMm}
                            onChange={(e) =>
                              patch({
                                contours: survey.contours.map((pt) =>
                                  pt.id === c.id ? { ...pt, yMm: Number(e.target.value) || 0 } : pt,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step={0.1}
                            value={c.rlAhdM}
                            onChange={(e) =>
                              patch({
                                contours: survey.contours.map((pt) =>
                                  pt.id === c.id ? { ...pt, rlAhdM: Number(e.target.value) || 0 } : pt,
                                ),
                              })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="site-row-del"
                            onClick={() => patch({ contours: survey.contours.filter((pt) => pt.id !== c.id) })}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="site-card" data-testid="site-clause-matrix">
            <h3>NCC / QLD Statutory &amp; Covenant Clause Matrix</h3>
            <p className="site-help">Reference aid only — does not verify statutory compliance or replace RPEQ / Building Certifier sign-off.</p>
            <div className="site-table-wrap">
              <table className="site-table">
                <thead>
                  <tr>
                    <th>Clause / Standard</th>
                    <th>Requirement</th>
                    <th>Measured</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {compliance.clauseMatrix.map((row) => (
                    <tr key={row.id}>
                      <td><strong>{row.clause}</strong></td>
                      <td>{row.requirement}</td>
                      <td>{row.measured}</td>
                      <td>
                        <span className={`site-status-pill is-${row.status}`}>
                          {row.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
