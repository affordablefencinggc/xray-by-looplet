import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Building2,
  Columns2,
  Focus,
  Layers3,
  Maximize2,
  Minimize2,
  PanelsTopLeft,
  ScanLine,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  createOfficeScene,
  levelName,
  levelRuns,
  obstacleAt,
  riser,
  trades,
  type Trade,
} from "./officeScene.ts";
import { serviceTrades } from "./serviceRouting.ts";
import "./officeViewport.css";

type View = "auto" | "tower" | "floor";
const floors = [8, 7, 6, 5, 4, 3, 2, 1];
const toMm = (n: number) => n.toLocaleString("en-AU") + " mm";
const orbitHelp =
  "Drag to orbit, right-drag to pan, scroll or pinch to zoom. Arrow keys rotate, + and − zoom, Home resets.";
type Props = { level: number; select: (n: number) => void; children: ReactNode };

export function OfficeViewport({ level, select, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tower = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const inline = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const scene = useRef<ReturnType<typeof createOfficeScene> | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<View>("auto");
  const [wide, setWide] = useState(false);
  const [shell, setShell] = useState(true);
  const [focus, setFocus] = useState<Trade | null>(null);
  const [large, setLarge] = useState(false);
  // Keep the same WebGL context, both cameras and the active selection through fullscreen.
  const [surface] = useState(() =>
    typeof document === "undefined" ? null : document.createElement("div"),
  );
  useLayoutEffect(() => {
    const dialog = modal.current;
    if (!dialog || !inline.current || !surface || failed) return;
    surface.className = "ov-surface";
    if (large) {
      dialog.appendChild(surface);
      dialog.showModal();
      expand.current?.focus({ preventScroll: true });
    } else {
      const restore = dialog.open;
      dialog.close();
      inline.current.appendChild(surface);
      if (restore) expand.current?.focus({ preventScroll: true });
    }
    return () => surface.remove();
  }, [large, surface, failed]);

  // A tall comparison table can scroll under the workspace bars. Keep both tool strips
  // reachable without changing that table, its scroll position, or the surrounding grid.
  useLayoutEffect(() => {
    const slot = inline.current,
      panel = slot?.parentElement;
    const scroller = panel?.closest(".workspace-central-content");
    if (!slot || !panel || !scroller || failed) return;
    const position = () => {
      const height = Math.min(panel.clientHeight, Math.max(432, scroller.clientHeight - 36));
      const top = scroller.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      slot.style.height = height + "px";
      slot.style.top = Math.max(0, Math.min(panel.clientHeight - height, top + 18)) + "px";
    };
    const resize = new ResizeObserver(position);
    resize.observe(panel);
    resize.observe(scroller);
    scroller.addEventListener("scroll", position, { passive: true });
    position();
    return () => {
      resize.disconnect();
      scroller.removeEventListener("scroll", position);
    };
  }, [failed]);
  useLayoutEffect(() => {
    if (!surface || failed) return;
    const layout = () =>
      setWide(surface.clientWidth >= 670 && surface.clientWidth >= surface.clientHeight * 0.86);
    const observer = new ResizeObserver(layout);
    observer.observe(surface);
    layout();
    return () => observer.disconnect();
  }, [surface, failed, large]);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !floor.current || !tower.current || failed) return;
    const lost = () => setFailed(true);
    try {
      scene.current = createOfficeScene(el, tower.current, floor.current, select, setFocus);
    } catch {
      lost();
      return;
    }
    el.addEventListener("webglcontextlost", lost);
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [select, failed]);
  useEffect(() => {
    scene.current?.update({ level, shell, focus });
  }, [level, shell, focus, select, mode, large, wide]);
  if (!surface || failed)
    return (
      <div className="ov-fallback">
        {children}
        <span role="status">Static view · Interactive 3D requires WebGL 2</span>
      </div>
    );

  const active = levelRuns(level).find((r) => r.trade === focus);
  const view = mode === "auto" && !wide ? "tower" : mode;
  const obstacle = obstacleAt(level);
  const issue = !obstacle ? "" : obstacle.id.endsWith("Beam") ? "Beam" : "Blocked";
  return (
    <div className="ov-panel">
      <div ref={inline} className="ov-inline" />
      <dialog
        ref={modal}
        aria-label="Office coordination 3D"
        className="ov-dialog"
        onCancel={(e) => {
          e.preventDefault();
          setLarge(false);
        }}
        onKeyDown={(e) => e.stopPropagation()}
      />
      {createPortal(
        <div className="ov-layout" data-view={view} data-shell={shell} data-trade={focus ?? "all"}>
          <div className="ov-header">
            <div className="ov-tools" role="group" aria-label="3D view">
              {(
                [
                  ["auto", "Split", Columns2],
                  ["tower", "Tower", Building2],
                  ["floor", "Level", Layers3],
                ] as const
              )
                .filter(([id]) => wide || id !== "auto")
                .map(([id, name, Icon]) => (
                  <button
                    key={id}
                    className={"ov-" + id + "-button"}
                    type="button"
                    title={name + " view"}
                    aria-label={name + " view"}
                    aria-pressed={view === id}
                    onClick={() => setMode(id)}
                  >
                    <Icon />
                    <span>{name}</span>
                  </button>
                ))}
            </div>
            <span className="ov-hint">Drag to orbit · Scroll to zoom</span>
            <div className="ov-tools">
              <button
                type="button"
                title="Illustrative architectural shell"
                aria-label="Illustrative architectural shell"
                aria-pressed={shell}
                onClick={() => setShell(!shell)}
              >
                {shell ? <PanelsTopLeft /> : <ScanLine />}
              </button>
              <button
                type="button"
                title="Fit both cameras (Home)"
                aria-label="Reset 3D view"
                onClick={() => scene.current?.reset()}
              >
                <Focus />
              </button>
              <button
                type="button"
                ref={expand}
                aria-label={large ? "Exit full screen" : "Expand 3D view"}
                title={large ? "Exit full screen (Esc)" : "Expand 3D view"}
                onClick={() => setLarge(!large)}
              >
                {large ? <Minimize2 /> : <Maximize2 />}
              </button>
            </div>
          </div>
          <div className="ov-scene">
            <canvas aria-hidden="true" ref={canvas} />
            <div
              ref={tower}
              tabIndex={0}
              className="ov-tower"
              aria-label={"Eight-storey 3D tower. Select a floor. " + orbitHelp}
              role="group"
            >
              {floors.map((n) => (
                <span key={n} data-plate={n} data-active={n === level}>
                  {levelName(n)}
                </span>
              ))}
            </div>
            <div
              ref={floor}
              tabIndex={0}
              className="ov-level"
              aria-label={
                levelName(level) + " 3D services. Tap a route to isolate it. " + orbitHelp
              }
              role="group"
            >
              {active && active.lengthMm !== null ? (
                <span data-route="" style={{ borderColor: trades[active.trade as Trade] }}>
                  {active.id} · {toMm(active.lengthMm)}
                </span>
              ) : (
                issue && <span data-obstacle={issue}>{issue}</span>
              )}
            </div>
            <div className="ov-stepper" role="group" aria-label="Inspect floor">
              <button
                type="button"
                disabled={level === 8}
                title="Level up"
                aria-label="Level up"
                onClick={() => select(level + 1)}
              >
                <ChevronUp />
              </button>
              <strong>{levelName(level)}</strong>
              <button
                type="button"
                disabled={level === 1}
                title="Level down"
                aria-label="Level down"
                onClick={() => select(level - 1)}
              >
                <ChevronDown />
              </button>
            </div>
          </div>
          <div className="ov-footer">
            <div className="ov-trades" role="group" aria-label="Isolate service">
              {(Object.keys(trades) as Trade[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={"Isolate " + serviceTrades[id]}
                  aria-pressed={focus === id}
                  title={focus === id ? "Show all services" : "Isolate " + serviceTrades[id]}
                  onClick={() => setFocus(focus === id ? null : id)}
                >
                  <i style={{ backgroundColor: trades[id] }} />
                  {serviceTrades[id]}
                </button>
              ))}
            </div>
            <div className="ov-readout">
              <span aria-live="polite">
                {active
                  ? active.label +
                    " · " +
                    (active.lengthMm === null ? "Blocked" : toMm(active.lengthMm))
                  : "Riser reservation · " + toMm(riser.lengthMm!)}
              </span>
              <span>{shell ? "Illustrative shell" : "Routes & obstacles"}</span>
            </div>
          </div>
        </div>,
        surface,
      )}
    </div>
  );
}
