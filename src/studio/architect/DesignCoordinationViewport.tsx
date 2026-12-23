import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Armchair,
  Box,
  Camera,
  CircleCheck,
  Droplet,
  Fan,
  Flame,
  Focus,
  Footprints,
  GitCompare,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  Sparkles,
  Sun,
  Tags,
  TriangleAlert,
  Zap,
} from "lucide-react";
import type { ArchitectProject } from "./model.ts";
import { buildDesignedScene } from "./designedScene.ts";
import { useStudio } from "../store.ts";
import { serviceTrades, type RoutingSpec } from "./serviceRouting.ts";
import { computeRoomWalkTargets, type RoomWalkTarget } from "./interiorStaging.ts";
import {
  MEP_TRADES,
  createDesignCoordinationScene,
  type MepTrade,
  type ProjectedCallout,
  type RoutingResultLike,
} from "./designCoordinationScene.ts";
import "./designCoordination.css";

const TRADE_ICONS = {
  hvac: Fan,
  electrical: Zap,
  plumbing: Droplet,
  fire: Flame,
} as const;

const fmtMetres = (mm: number) =>
  (mm / 1000).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type DesignCoordinationViewportProps = {
  project: ArchitectProject;
  spec: RoutingSpec;
  result: RoutingResultLike | null;
  baselineResult: RoutingResultLike | null;
  busy: boolean;
  onRunPython: () => void;
  onSeedDesign: () => void;
  onSeedStarterFourTrades: () => void;
  onSnapshotBaseline: () => void;
  onClearBaseline: () => void;
};

export function DesignCoordinationViewport({
  project,
  spec,
  result,
  baselineResult,
  busy,
  onRunPython,
  onSeedDesign,
  onSeedStarterFourTrades,
  onSnapshotBaseline,
  onClearBaseline,
}: DesignCoordinationViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ReturnType<typeof createDesignCoordinationScene> | null>(null);
  const [levelId, setLevelId] = useState<string>("all");
  const [dusk, setDusk] = useState(true);
  const [shell, setShell] = useState(true);
  const [fitout, setFitout] = useState(true);
  const [walking, setWalking] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [labels, setLabels] = useState(true);
  const [focus, setFocus] = useState<MepTrade | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [callouts, setCallouts] = useState<ProjectedCallout[]>([]);

  const walkTargets = useMemo(() => computeRoomWalkTargets(project, levelId), [project, levelId]);

  const enterWalkRoom = (target: RoomWalkTarget) => {
    setWalking(true);
    setActiveRoomId(target.id);
    sceneRef.current?.stepInside(target);
  };

  const handleToggleWalk = () => {
    if (walking) {
      setWalking(false);
      setActiveRoomId(null);
      sceneRef.current?.exitWalk();
    } else if (walkTargets.length > 0) {
      enterWalkRoom(walkTargets[0]!);
    }
  };

  const handleSendToPhotorealRender = () => {
    try {
      const scene = buildDesignedScene(project);
      const studio = useStudio.getState();
      studio.setDesignedBuilding(scene);
      studio.setPane("render");
    } catch {
      /* fallback to render pane */
      useStudio.getState().setPane("render");
    }
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || webglFailed) return;
    try {
      sceneRef.current = createDesignCoordinationScene(el, setCallouts);
    } catch {
      setWebglFailed(true);
      return;
    }
    const onLost = () => setWebglFailed(true);
    el.addEventListener("webglcontextlost", onLost);
    return () => {
      el.removeEventListener("webglcontextlost", onLost);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [webglFailed]);

  useEffect(() => {
    sceneRef.current?.update({ project, spec, result, levelId, shell, fitout, focus, dusk, labels });
  }, [project, spec, result, levelId, shell, fitout, focus, dusk, labels, fullscreen]);

  const tradeStats = useMemo(() => {
    const trades = Object.keys(MEP_TRADES) as MepTrade[];
    return trades.map((trade) => {
      const configured = spec.services.filter((s) => s.trade === trade);
      const solved = (result?.report.services ?? []).filter((s) => s.trade === trade);
      const routed = solved.filter((s) => s.status === "routed");
      const blocked = solved.filter((s) => s.status === "blocked");
      const lengthMm = routed.reduce((sum, s) => sum + (s.lengthMm ?? 0), 0);
      return {
        trade,
        configuredCount: configured.length,
        routedCount: routed.length,
        blockedCount: blocked.length,
        lengthMm,
      };
    });
  }, [spec.services, result]);

  const totalConfigured = spec.services.length;
  const totalRouted = result
    ? result.report.services.filter((s) => s.status === "routed").length
    : 0;
  const totalBlocked = result ? result.report.blocked.length : 0;
  const totalLengthMm = result?.report.routedLengthMm ?? 0;

  const revDelta = useMemo(() => {
    if (!baselineResult || !result) return null;
    const baseMap = new Map(baselineResult.report.services.map((s) => [s.id, s]));
    let deltaMm = 0;
    let comparable = 0;
    let newlyBlocked = 0;
    for (const row of result.report.services) {
      const prev = baseMap.get(row.id);
      if (!prev) continue;
      if (prev.status === "routed" && row.status === "routed" && prev.lengthMm !== null && row.lengthMm !== null) {
        deltaMm += row.lengthMm - prev.lengthMm;
        comparable++;
      } else if (prev.status === "routed" && row.status === "blocked") {
        newlyBlocked++;
      }
    }
    return { deltaMm, comparable, newlyBlocked };
  }, [baselineResult, result]);

  const toggleTrade = (trade: MepTrade) => setFocus((prev) => (prev === trade ? null : trade));

  return (
    <section
      className="dc-studio"
      data-testid="design-mep-studio"
      data-dusk={dusk}
      data-fullscreen={fullscreen}
      data-routed-count={totalRouted}
      aria-label="Current design 3D MEP coordination studio"
    >
      <div className="dc-header">
        <div className="dc-title-block">
          <strong>{project.name || "Current design"} · 3D MEP Coordination</strong>
          <span>
            Rev {project.revision} · {project.levels.length} level{project.levels.length === 1 ? "" : "s"} ·{" "}
            {project.walls.length} walls · {project.servicePoints?.length ?? 0} service points ·{" "}
            {result ? "Live Python routes" : "Draft routes (click Route in Python)"}
          </span>
        </div>
        <div className="dc-kpis">
          <div className="dc-kpi">
            <b>
              {result ? `${totalRouted} / ${totalConfigured}` : `${totalConfigured} draft`}
            </b>
            <span>{totalBlocked > 0 ? `${totalBlocked} blocked` : "Routes solved"}</span>
          </div>
          <div className="dc-kpi">
            <b>{result ? `${fmtMetres(totalLengthMm)} m` : "—"}</b>
            <span>Total pipe &amp; duct</span>
          </div>
          {revDelta && (
            <div className="dc-kpi" data-testid="design-mep-rev-delta">
              <b>
                {revDelta.deltaMm >= 0 ? "+" : ""}
                {revDelta.deltaMm.toLocaleString("en-AU")} mm
              </b>
              <span>
                Rev A → B ({revDelta.comparable} compared
                {revDelta.newlyBlocked > 0 ? `, ${revDelta.newlyBlocked} blocked` : ""})
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="dc-toolbar">
        <div className="dc-btn-group">
          <button
            type="button"
            className="dc-btn dc-btn-primary"
            data-testid="design-mep-run-python"
            disabled={busy}
            onClick={onRunPython}
          >
            <Play size={15} />
            {busy ? "Routing in Python…" : "Route in Python"}
          </button>
          <button
            type="button"
            className="dc-btn"
            data-testid="design-mep-seed-4trades"
            disabled={busy}
            title="Auto-seed obstacle-clear HVAC, Electrical, Plumbing & Fire runs sized to this building's real footprint"
            onClick={onSeedStarterFourTrades}
          >
            <Sparkles size={15} />
            Auto-seed 4 trades
          </button>
          <button
            type="button"
            className="dc-btn"
            data-testid="design-mep-seed-points"
            disabled={busy}
            title="Seed routes directly from placed design service points"
            onClick={onSeedDesign}
          >
            Seed from points ({project.servicePoints?.length ?? 0})
          </button>
          {result && !baselineResult && (
            <button
              type="button"
              className="dc-btn"
              data-testid="design-mep-save-rev-a"
              onClick={onSnapshotBaseline}
            >
              <GitCompare size={15} />
              Pin Rev A baseline
            </button>
          )}
          {baselineResult && (
            <button
              type="button"
              className="dc-btn"
              data-testid="design-mep-clear-rev-a"
              aria-pressed="true"
              onClick={onClearBaseline}
            >
              <GitCompare size={15} />
              Clear Rev A diff
            </button>
          )}
        </div>

        <div className="dc-btn-group">
          <select
            className="dc-select"
            aria-label="Filter 3D MEP view by building level"
            value={levelId}
            onChange={(e) => setLevelId(e.target.value)}
          >
            <option value="all">All levels ({project.levels.length})</option>
            {project.levels.map((lv) => (
              <option key={lv.id} value={lv.id}>
                {lv.name} ({lv.elevation} mm)
              </option>
            ))}
          </select>
          <button
            type="button"
            className="dc-btn"
            aria-pressed={shell}
            title="Toggle translucent architectural walls"
            onClick={() => setShell((v) => !v)}
          >
            <Box size={15} />
            Walls
          </button>
          <button
            type="button"
            className="dc-btn"
            data-testid="design-mep-fitout-toggle"
            aria-pressed={fitout}
            title="Toggle illustrative room-aware interior fit-out (desks, lounges, beds, lighting & plants — excluded from takeoff)"
            onClick={() => setFitout((v) => !v)}
          >
            <Armchair size={15} />
            Fit-out
          </button>
          <button
            type="button"
            className="dc-btn"
            data-testid="design-mep-step-inside"
            aria-pressed={walking}
            title="Walk inside your building at eye level (WASD + drag to look)"
            onClick={handleToggleWalk}
          >
            <Footprints size={15} />
            {walking ? "Exit walk" : "Step inside"}
          </button>
          <button
            type="button"
            className="dc-btn"
            data-testid="design-mep-photoreal-render"
            title="Send this building directly to Visualise > Renders for photorealistic architectural photography"
            onClick={handleSendToPhotorealRender}
          >
            <Camera size={15} />
            Photoreal render
          </button>
          <button
            type="button"
            className="dc-btn"
            aria-pressed={labels}
            title="Toggle 3D route callout leaders"
            onClick={() => setLabels((v) => !v)}
          >
            <Tags size={15} />
            Labels
          </button>
          <button
            type="button"
            className="dc-btn"
            aria-pressed={dusk}
            title={dusk ? "Switch to Daylight view" : "Switch to Dark Studio view"}
            onClick={() => setDusk((v) => !v)}
          >
            {dusk ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            type="button"
            className="dc-btn"
            title="Fit camera to building"
            onClick={() => sceneRef.current?.fit()}
          >
            <Focus size={15} />
          </button>
          <button
            type="button"
            className="dc-btn"
            aria-pressed={fullscreen}
            title={fullscreen ? "Exit fullscreen" : "Expand 3D MEP studio"}
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      <div className="dc-cards" role="group" aria-label="Trade isolation cards">
        {tradeStats.map(({ trade, configuredCount, routedCount, blockedCount, lengthMm }) => {
          const Icon = TRADE_ICONS[trade];
          const ok = blockedCount === 0;
          return (
            <button
              key={trade}
              type="button"
              className="dc-card"
              data-testid={`design-mep-trade-${trade}`}
              aria-pressed={focus === trade}
              style={{ "--tint": MEP_TRADES[trade] } as CSSProperties}
              onClick={() => toggleTrade(trade)}
            >
              <span className="dc-orb">
                <Icon size={16} />
              </span>
              <span className="dc-card-stats">
                <span>{serviceTrades[trade]}</span>
                <strong>
                  {result ? (routedCount > 0 ? `${fmtMetres(lengthMm)} m` : blockedCount > 0 ? "Blocked" : "0.00 m") : `${configuredCount} run${configuredCount === 1 ? "" : "s"}`}
                </strong>
                <em data-ok={ok}>
                  {blockedCount > 0 ? (
                    <>
                      <TriangleAlert size={12} /> {blockedCount} blocked
                    </>
                  ) : result && routedCount > 0 ? (
                    <>
                      <CircleCheck size={12} /> {routedCount} routed
                    </>
                  ) : (
                    <span>{configuredCount ? "Draft" : "None"}</span>
                  )}
                </em>
              </span>
            </button>
          );
        })}
      </div>

      <div className="dc-stage">
        {webglFailed ? (
          <div style={{ padding: "24px", textAlign: "center" }} role="status">
            Interactive 3D MEP view requires WebGL 2. Use the 2D plan/elevation SVG below.
          </div>
        ) : (
          <>
            <canvas ref={canvasRef} className="dc-canvas" data-testid="design-mep-canvas" />
            {walkTargets.length > 0 && (
              <div className="dc-walk-hud" role="group" aria-label="Interior room camera presets">
                <div className="dc-walk-pills">
                  {walkTargets.map((target) => (
                    <button
                      key={target.id}
                      type="button"
                      className="dc-walk-pill"
                      aria-pressed={walking && activeRoomId === target.id}
                      onClick={() => enterWalkRoom(target)}
                    >
                      {target.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`dc-walk-pill${walking ? " is-exit" : ""}`}
                    onClick={handleToggleWalk}
                  >
                    <Footprints size={13} aria-hidden="true" />
                    {walking ? "Exit walk" : "Step inside"}
                  </button>
                </div>
                <div className="dc-walk-caption">
                  <span>{walking ? "Drag to look · WASD to move" : "Click any room to step inside"}</span>
                  {fitout && <em>Illustrative fit-out</em>}
                </div>
              </div>
            )}
            {labels && callouts.length > 0 && (
              <div className="dc-callouts" aria-hidden="true">
                {callouts
                  .filter((c) => c.visible)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="dc-callout"
                      data-blocked={c.blocked ? "true" : undefined}
                      style={{
                        left: `${c.x}px`,
                        top: `${c.y}px`,
                        "--tint": c.trade === "obstacle" ? "#ff843d" : MEP_TRADES[c.trade],
                      } as CSSProperties}
                    >
                      <strong>{c.title}</strong>
                      <span>
                        {c.value} · {c.note}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="dc-footer-bar">
        <span>Drag to orbit · Right-drag to pan · Scroll to zoom · Click any trade card to isolate its 3D pipes</span>
        <span>Live building geometry · Real Python A* router · Zero hardcoded fixtures</span>
      </div>
    </section>
  );
}
