import { useEffect, useId, useRef, useState } from "react";
import study from "../../../engine/fixtures/cad/office-review.json";
import { serviceColours } from "./serviceRouteGeometry.ts";
import {
  UNSUPPORTED_SERVICE_BATCH_MESSAGE,
  batchDownloads,
  buildOfficeBatchProject,
  decodeBase64Utf8,
  requestServiceBatch,
  serviceTrades,
  type ServiceBatchReport,
  type ServiceBatchResult,
} from "./serviceRouting.ts";
import "./officeCoordination.css";
import { OfficeViewport } from "./OfficeViewport.tsx";

// Precomputed Python outputs serve as the instant default and offline fallback.
const { before: baselineBefore, after: baselineAfter } = study;
type Phase = typeof baselineBefore | typeof baselineAfter | ServiceBatchReport;
type Run = Phase["services"][number];
const label = (level: number) => "L" + String(level).padStart(2, "0");
const levels = Array.from({ length: 8 }, (_, i) => 8 - i);
const rowsAt = (phase: Phase, level: number) => phase.services.filter(s => s.zone.startsWith(label(level) + "-"));
const colour = (r: Run) => serviceColours[(r.trade ?? "plumbing") as keyof typeof serviceColours];
const mm = (n: number) => n.toLocaleString("en-AU") + " mm";
const riser = baselineAfter.services.find(s => s.zone === "Shaft")!;
const draw = (points: number[][], transform: (p: number[]) => string) => points.map(transform).join(" ");
const coord = ([x, y]: number[]) => x + "," + y;
const iso = ([x, y, z]: number[]) => [155 + (x - y) * .012, 438 + (x + y) * .0046 - z * .0139].join(",");

function Building({
  level,
  select,
  phase,
  revisionLabel,
  sourceLabel,
}: {
  level: number;
  select: (n: number) => void;
  phase: Phase;
  revisionLabel: string;
  sourceLabel: string;
}) {
  const changes = (phase as typeof baselineAfter).comparison?.changes.filter(r => r.change !== "unchanged") ?? baselineAfter.comparison.changes.filter(r => r.change !== "unchanged");
  const activeRiser = phase.services.find(s => s.zone === "Shaft") ?? riser;
  return <OfficeViewport level={level} select={select} phase={phase} revisionLabel={revisionLabel} sourceLabel={sourceLabel}>
    <svg viewBox="0 0 344 548" role="img" aria-label="Eight floor plates, coordinated paths and a continuous riser">
      {levels.slice().reverse().map(n => {
        const selected = n === level, floor = (n - 1) * 3600;
        const outline = [[0, 0, floor], [12000, 0, floor], [12000, 8000, floor], [0, 8000, floor]];
        return <g key={n} opacity={selected ? 1 : .72} onClick={() => select(n)} style={{ cursor: "pointer" }}>
          <polygon points={draw(outline, iso)} fill={selected ? "#346b72" : "#284252"} stroke={selected ? "#a5f5dc" : "#6b8795"} strokeWidth={selected ? 2 : 1} />
          {[[0, 0], [12000, 0], [12000, 8000], [0, 8000]].map(([x, y]) => <polyline key={x + "-" + y}
            points={draw([[x, y, floor], [x, y, floor + 3600]], iso)} stroke="#95aab7" opacity=".46" fill="none" />)}
          {rowsAt(phase, n).map(s => "points" in s && s.points && <polyline key={s.label} points={draw(s.points, iso)}
            fill="none" stroke={colour(s)} strokeWidth={selected ? 5 : 3.3} strokeLinejoin="round" />)}
          <text x="10" y={441 + 8000 * .0046 - floor * .0139} fill={selected ? "#a5f5dc" : "#dee9ee"} fontSize="14" fontWeight="600">{label(n)}</text>
          {changes.some(c => c.label.startsWith(label(n))) && <circle cx="48" cy={436 + 8000 * .0046 - floor * .0139} r={4} fill={n === 7 ? "#ff927c" : "#f6c05b"} />}
        </g>;
      })}
      {activeRiser.start && activeRiser.end && (
        <polyline points={draw([activeRiser.start, activeRiser.end], iso)} stroke="#55d1bd" strokeWidth="4" strokeLinecap="round" />
      )}
    </svg>
    <span>Riser reservation · {mm(activeRiser.lengthMm ?? riser.lengthMm!)} </span>
  </OfficeViewport>;
}

function Plan({ level, phase, name }: { level: number; phase: Phase; name: string }) {
  const grid = "service-grid-" + useId().replaceAll(":", "");
  const rows = rowsAt(phase, level);
  const issues = phase.obstacles.filter(o => o.id.startsWith(label(level)));
  const start = riser.start;
  return <div className="of-plan">
    <strong>{name}</strong>
    <svg viewBox="-370 -500 12740 9000" role="img" aria-label={name + " · " + label(level) + " services plan"}>
      <defs><pattern id={grid} width="1000" height="1000" patternUnits="userSpaceOnUse">
        <path d="M0 1000V0H1000" fill="none" stroke="#c4d4dc" strokeWidth="30" />
      </pattern></defs>
      <rect x={0} y={0} width={12000} height={8000} stroke="#869da9" strokeWidth={50} fill={"url(#" + grid + ")"} />
      {rows.map(r => {
        const sizeW = r.size?.[0] ?? 100;
        const rStart = r.start ?? [0, 0];
        const rEnd = r.end ?? [0, 0];
        return "points" in r && r.points ? <g key={r.label}>
          <polyline points={draw(r.points, coord)} stroke="white" strokeWidth={Math.max(220, sizeW + 100)} fill="none" />
          <polyline points={draw(r.points, coord)} stroke={colour(r)} strokeWidth={Math.max(135, sizeW)} fill="none" strokeLinejoin="round" />
          {[rStart, rEnd].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="133" fill="#fff" stroke={colour(r)} strokeWidth="80" />)}
        </g> : <g key={r.label}>
          {[rStart, rEnd].map(([x, y], i) => <path key={i} d={`M${x - 205} ${y - 205}l410 410m-410 0l410 -410`} stroke="#b32727" strokeWidth="105" />)}
          <text x="9350" y="1650" fontSize="512" fill="#9f2727" fontWeight="600">Blocked</text>
        </g>;
      })}
      <circle cx={start[0]} cy={start[1]} r="190" fill="#fff" stroke="#0b806f" strokeWidth="110" />
      <text x={start[0]} y="3890" fontSize="465" textAnchor="middle" fill="#135b53">Riser</text>
      {issues.map(({ id, box: [lo, hi] }) => <g key={id}>
        <rect x={lo[0]} y={lo[1]} width={hi[0] - lo[0]} height={hi[1] - lo[1]} stroke="#803921" fill="#ea8d61" fillOpacity=".65" strokeWidth={70} />
        <text x={lo[0] - 100} y={hi[1] + 610} textAnchor="end" fill="#873514" fontSize="485">{id.endsWith("Beam") ? "Beam" : "Obstruction"}</text>
      </g>)}
    </svg>
  </div>;
}

type LiveBatchState = {
  rev1: ServiceBatchResult;
  rev2: ServiceBatchResult;
  scheduleCsv: string;
  deltaCsv: string;
  parityMatches: boolean;
};

function countCsvRows(csvText: string): number {
  const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
  return Math.max(0, lines.length - 1);
}

export function OfficeCoordination() {
  const [level, setLevel] = useState(4);
  const [revView, setRevView] = useState<"A" | "B">("B");
  const [live, setLive] = useState<LiveBatchState | null>(null);
  const [busy, setBusy] = useState<"run" | "compare" | null>(null);
  const [showCompareSummary, setShowCompareSummary] = useState(false);
  const [notice, setNotice] = useState("");
  const [fallbackMessage, setFallbackMessage] = useState("");
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => {
    pending.current?.abort();
  }, []);

  const before: Phase = live?.rev1.report ?? baselineBefore;
  const after: Phase = live?.rev2.report ?? baselineAfter;
  const displayedPhase: Phase = revView === "A" ? before : after;
  const comparison = ("comparison" in after && after.comparison) ? after.comparison : baselineAfter.comparison;
  const changes = comparison.changes.filter(r => r.change !== "unchanged");
  const diff = changes.find(s => s.label.startsWith(label(level)));

  async function executeBatch(mode: "run" | "compare") {
    if (busy || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(mode);
    setFallbackMessage("");
    setNotice("");
    try {
      const rev1 = mode === "compare" && live?.rev1
        ? live.rev1
        : await requestServiceBatch({ project: buildOfficeBatchProject(1) }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const rev2 = await requestServiceBatch(
        { project: buildOfficeBatchProject(2), previous: rev1.report },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;

      const scheduleCsv = decodeBase64Utf8(rev2.files["schedule.csv"]);
      const deltaCsv = rev2.files["delta.csv"] ? decodeBase64Utf8(rev2.files["delta.csv"]) : "";
      const parityMatches =
        rev1.report.routedCount === 33 &&
        rev1.report.services.length === 33 &&
        rev2.report.routedCount === 32 &&
        rev2.report.services.length === 33 &&
        rev2.report.blocked.includes("L07-E/F1") &&
        rev2.report.comparison?.comparableDeltaMm === 1190 &&
        rev1.report.routedLengthMm === baselineBefore.routedLengthMm &&
        rev2.report.routedLengthMm === baselineAfter.routedLengthMm;

      setLive({ rev1, rev2, scheduleCsv, deltaCsv, parityMatches });
      setShowCompareSummary(true);
      setNotice(
        parityMatches
          ? `Live Python batch verified: Rev A ${rev1.report.routedCount}/${rev1.report.services.length} routed, Rev B ${rev2.report.routedCount}/${rev2.report.services.length} routed (L07-E/F1 blocked, +${mm(rev2.report.comparison?.comparableDeltaMm ?? 0)} delta).`
          : `Live Python batch completed: Rev A ${rev1.report.routedCount}/${rev1.report.services.length}, Rev B ${rev2.report.routedCount}/${rev2.report.services.length}.`,
      );
    } catch (e) {
      if (!controller.signal.aborted) {
        const msg = e instanceof Error ? e.message : UNSUPPORTED_SERVICE_BATCH_MESSAGE;
        setFallbackMessage(`${msg} Showing precomputed baseline (${baselineBefore.routedCount}/${baselineBefore.services.length} → ${baselineAfter.routedCount}/${baselineAfter.services.length}).`);
      }
    } finally {
      pending.current = null;
      setBusy(null);
    }
  }

  return <section className="of-study" data-office-level={level} data-office-source={live ? "live" : "baseline"} data-office-rev={revView} aria-label="Synthetic office revision review">
    <div className="of-intro">
      <div><strong>Office coordination</strong><span>Eight storeys · 17 zones · {live ? "Live Python (/api/service-batch)" : "Precomputed in Python"}</span></div>
      <div><b>{before.routedCount} / {before.services.length}</b><span>Revision A routed</span></div>
      <div><b>{after.routedCount} / {after.services.length}</b><span>Revision B routed</span></div>
      <div><b>+{mm(comparison.comparableDeltaMm)}</b><span>{comparison.comparableCount} comparable routes</span></div>
    </div>
    <div className="sr-actions" role="group" aria-label="Live Python batch controls" style={{ padding: "8px 0 4px" }}>
      <button
        type="button"
        className="sr-calculate"
        disabled={busy !== null}
        onClick={() => { void executeBatch("run"); }}
      >
        {busy === "run" ? "Running Python batch…" : "Run live in Python (/api/service-batch)"}
      </button>
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => { void executeBatch("compare"); }}
      >
        {busy === "compare" ? "Comparing Rev A → Rev B…" : "Compare Rev A → Rev B"}
      </button>
      <button
        type="button"
        aria-pressed={revView === "A"}
        data-testid="office-view-rev-a"
        onClick={() => setRevView("A")}
      >
        3D: Rev A ({before.routedCount}/{before.services.length})
      </button>
      <button
        type="button"
        aria-pressed={revView === "B"}
        data-testid="office-view-rev-b"
        onClick={() => setRevView("B")}
      >
        3D: Rev B ({after.routedCount}/{after.services.length})
      </button>
      {live && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            setLive(null);
            setShowCompareSummary(false);
            setNotice("Switched back to the precomputed Python baseline.");
            setFallbackMessage("");
          }}
        >
          Use precomputed baseline
        </button>
      )}
    </div>
    {live && (
      <div className="sr-actions" data-live-parity={live.parityMatches ? "verified" : "diverged"} aria-label="Live batch parity badges">
        <span>{live.parityMatches ? "Parity verified · Matches precomputed baseline" : "Live output differs from baseline"}</span>
        <span>Rev A {live.rev1.report.routedCount}/{live.rev1.report.services.length} routed</span>
        <span>Rev B {live.rev2.report.routedCount}/{live.rev2.report.services.length} routed</span>
        <span>Blocked: {live.rev2.report.blocked.join(", ") || "None"}</span>
        <span>Δ +{mm(live.rev2.report.comparison?.comparableDeltaMm ?? 0)}</span>
      </div>
    )}
    {notice && <p role="status">{notice}</p>}
    {fallbackMessage && <p role="alert">{fallbackMessage}</p>}
    <div className="of-main">
      <Building
        level={level}
        select={setLevel}
        phase={displayedPhase}
        revisionLabel={revView === "A" ? "Rev A" : "Rev B"}
        sourceLabel={live ? "Live Python" : "Precomputed"}
      />
      <div className="of-detail">
        {live && showCompareSummary && (
          <div className="sr-comparison" data-live-batch-summary="">
            <strong>Live Rev A → Rev B batch outputs</strong>
            <p>
              <code>schedule.csv</code> ({countCsvRows(live.scheduleCsv)} routes · {mm(live.rev2.report.routedLengthMm ?? 0)} total)
              {live.deltaCsv && <> · <code>delta.csv</code> ({countCsvRows(live.deltaCsv)} rows · {changes.length} changed/status)</>}
            </p>
            <div className="sr-actions" aria-label="Download live batch files">
              {(Object.keys(batchDownloads) as (keyof typeof batchDownloads)[]).map(name => live.rev2.files[name] && (
                <a key={name} download={name} href={`data:${batchDownloads[name]};base64,${live.rev2.files[name]}`}>{name}</a>
              ))}
            </div>
            {live.deltaCsv && (
              <details>
                <summary>Inspect live delta.csv &amp; schedule.csv</summary>
                <pre style={{ maxHeight: "220px", maxWidth: "100%", overflow: "auto", fontSize: "12px", margin: "8px 0" }}>{live.deltaCsv}</pre>
                <pre style={{ maxHeight: "220px", maxWidth: "100%", overflow: "auto", fontSize: "12px", margin: "8px 0" }}>{live.scheduleCsv}</pre>
              </details>
            )}
          </div>
        )}
        <div className="of-levels" role="group" aria-label="View level">
          {levels.slice().reverse().map(n => <button key={n} type="button" aria-pressed={n === level} onClick={() => setLevel(n)}>{label(n)}</button>)}
        </div>
        <div className="of-changes">
          <button type="button" onClick={() => setLevel(4)}>L04 · Duct rerouted</button>
          <button type="button" onClick={() => setLevel(7)}>L07 · Terminal blocked</button>
        </div>
        <p className="of-finding" role="status">{!diff ? label(level) + " · No route changes on this level."
          : diff.after === "blocked" ? diff.label + " · An obstruction covers the terminal. No new length is counted. The previous " + mm(diff.beforeMm ?? 0) + " is excluded from the comparison."
          : diff.label + " · The duct passes around a new beam. Both endpoints stay in place."}</p>
        <div className="of-plans"><Plan phase={before} level={level} name="Revision A" /><Plan phase={after} level={level} name="Revision B" /></div>
        <table aria-label="Office route comparison"><thead><tr><th>Route</th><th>A (mm)</th><th>B (mm)</th><th>Δ mm</th></tr></thead>
          <tbody>{rowsAt(after, level).map(r => {
            const item = comparison.changes.find(c => c.label === r.label);
            return <tr key={r.label} data-change={item?.change ?? "unchanged"}><th><i style={{ background: colour(r) }} />{serviceTrades[(r.trade ?? "plumbing") as keyof typeof serviceTrades]} · {r.id}</th>
              <td>{item?.beforeMm?.toLocaleString("en-AU")}</td><td>{item?.afterMm?.toLocaleString("en-AU") ?? "Blocked"}</td>
              <td>{item?.deltaMm == null ? "—" : (item.deltaMm > 0 ? "+" : "") + item.deltaMm.toLocaleString("en-AU")}</td></tr>;
          })}</tbody>
        </table>
        <p className="of-foot">Synthetic routing study · Select a level to compare. Plans show centrelines with enlarged thin strokes. Overlapping lines can be at different heights. No sizing, penetrations or code checks.</p>
      </div>
    </div>
  </section>;
}
