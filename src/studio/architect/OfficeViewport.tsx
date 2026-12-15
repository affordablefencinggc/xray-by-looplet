import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { locations, type Location, type WalkHudState } from "./officeWalk.ts";
import {
  Building2,
  DoorClosed,
  DoorOpen,
  Moon,
  MousePointerClick,
  Tags,
  Sun,
  Armchair,
  Footprints,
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
  type OfficePhaseLike,
  type Trade,
} from "./officeScene.ts";
import { serviceTrades } from "./serviceRouting.ts";
import { ServiceCards, Leaders } from "./officeCallouts.tsx";
import "./officeViewport.css";
import "./officeNight.css";

type View = "auto" | "tower" | "floor";
const floors = [8, 7, 6, 5, 4, 3, 2, 1];
const toMm = (n: number) => n.toLocaleString("en-AU") + " mm";
const orbitHelp =
  "Drag to orbit, right-drag to pan, scroll or pinch to zoom. Arrow keys rotate, + and − zoom, Home resets.";
type Props = {
  level: number;
  select: (n: number) => void;
  phase?: OfficePhaseLike;
  revisionLabel?: string;
  sourceLabel?: string;
  children: ReactNode;
};

export function OfficeViewport({ level, select, phase, revisionLabel = "Rev B", sourceLabel, children }: Props) {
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
  const [walk, setWalk] = useState(false);
  const [dusk, setDusk] = useState(true);
  const [labels, setLabels] = useState(true);
  const [furnished, setFurnished] = useState(true);
  const [shell, setShell] = useState(true);
  const [focus, setFocus] = useState<Trade | null>(null);
  const [large, setLarge] = useState(false);
  const [walkHud, setWalkHud] = useState<WalkHudState>({
    doorOpen: false,
    nearDoor: false,
    pointerLocked: false,
  });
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
      if (panel.clientHeight <= scroller.clientHeight) {
        slot.style.height = "100%";
        slot.style.top = "0px";
        return;
      }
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
      scene.current = createOfficeScene(
        el,
        tower.current,
        floor.current,
        select,
        setFocus,
        setWalkHud,
      );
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
    scene.current?.update({ level, shell, focus, dusk, furnished, walk, phase });
  }, [level, shell, focus, select, mode, large, wide, dusk, furnished, walk, labels, phase]);
  if (!surface || failed)
    return (
      <div className="ov-fallback">
        {children}
        <span role="status">Static view · Interactive 3D requires WebGL 2</span>
      </div>
    );

  const toggle = (id: Trade) => setFocus((t) => (t === id ? null : id));
  const active = levelRuns(level, phase).find((r) => r.trade === focus);
  const view = walk ? "floor" : mode === "auto" && !wide ? "tower" : mode;
  const walkButton = (
    <button
      type="button"
      className="ov-walk"
      aria-label={walk ? "Exit walk" : "Step inside"}
      title={walk ? "Return to cutaway" : "Step inside this level"}
      aria-pressed={walk}
      onClick={() => {
        if (!walk) {
          setShell(true);
          setFocus(null);
          scene.current?.go("Studio");
        }
        setWalk(!walk);
      }}
    >
      <Footprints />
      <span>{walk ? "Exit walk" : "Step inside"}</span>
    </button>
  );
  const labelButton = !walk && view !== "tower" && (
    <button
      type="button"
      aria-pressed={labels}
      aria-label="Service labels"
      title="Show or hide service labels"
      onClick={() => setLabels(!labels)}
    >
      <Tags />
      <span>Labels</span>
    </button>
  );
  const obstacle = obstacleAt(level, phase);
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
        <div
          className="ov-layout"
          data-view={view}
          data-walk={walk}
          data-dusk={dusk}
          data-shell={shell}
          data-trade={focus ?? "all"}
        >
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
                    aria-pressed={!walk && view === id}
                    onClick={() => {
                      setWalk(false);
                      setMode(id);
                    }}
                  >
                    <Icon />
                    <span>{name}</span>
                  </button>
                ))}
            </div>
            <span className="ov-hint">
              <Building2 size={18} /> Office study <i>/</i> Building services <i>/</i>{" "}
              <b>Level {String(level).padStart(2, "0")}</b>
              <em>{revisionLabel}{sourceLabel ? ` · ${sourceLabel}` : ""}</em>
            </span>
            <div className="ov-tools">
              <button
                type="button"
                title={dusk ? "Switch to daylight" : "Switch to New York night"}
                aria-pressed={dusk}
                aria-label="Night lighting"
                onClick={() => setDusk(!dusk)}
              >
                {dusk ? <Moon /> : <Sun />}
              </button>
              <button
                type="button"
                title={shell && furnished ? "Hide furniture" : "Show furnished cutaway"}
                aria-label="Office furniture"
                aria-pressed={shell && furnished}
                onClick={() => {
                  setFurnished(!shell || !furnished);
                  setShell(true);
                }}
              >
                <Armchair />
              </button>
              <button
                type="button"
                title="Illustrative architectural shell"
                aria-label="Illustrative architectural shell"
                aria-pressed={shell}
                onClick={() => {
                  setWalk(false);
                  setShell(!shell);
                }}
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
            {!walk && view !== "tower" && (
              <ServiceCards level={level} focus={focus} toggle={toggle} phase={phase} />
            )}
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
                walk
                  ? "Interior. Drag to look, WASD or scroll to move, arrows to turn. Select a viewpoint below."
                  : levelName(level) + " 3D services. Tap a route to isolate it. " + orbitHelp
              }
              role="group"
            >
              {walk ? (
                walkHud.nearDoor && (
                  <button
                    type="button"
                    className="ov-door-prompt"
                    data-testid="office-door-prompt"
                    aria-pressed={walkHud.doorOpen}
                    onClick={() => scene.current?.toggleDoor()}
                  >
                    {walkHud.doorOpen ? <DoorOpen /> : <DoorClosed />}
                    <span>
                      <kbd>E</kbd> {walkHud.doorOpen ? "Close" : "Open"} meeting room door
                    </span>
                  </button>
                )
              ) : labels ? (
                <Leaders level={level} focus={focus} toggle={toggle} phase={phase} />
              ) : active && active.lengthMm !== null ? (
                <span data-route="" style={{ borderColor: trades[active.trade as Trade] }}>
                  {active.id} · {toMm(active.lengthMm)}
                </span>
              ) : (
                issue && <span data-obstacle={issue}>{issue}</span>
              )}
            </div>
            {!wide && (
              <div className="ov-tools ov-walk-compact">
                {walkButton}
                {labelButton}
              </div>
            )}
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
            {walk ? (
              <div className="ov-trades ov-places" role="group" aria-label="Interior viewpoints">
                {(Object.keys(locations) as Location[]).map((place) => (
                  <button
                    type="button"
                    key={place}
                    onClick={() => {
                      scene.current?.go(place);
                      floor.current?.focus({ preventScroll: true });
                    }}
                  >
                    {place}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="office-door-toggle"
                  aria-pressed={walkHud.doorOpen}
                  title="Open or close the meeting room glass door (E)"
                  onClick={() => {
                    scene.current?.toggleDoor();
                    floor.current?.focus({ preventScroll: true });
                  }}
                >
                  {walkHud.doorOpen ? <DoorOpen /> : <DoorClosed />}
                  <span>{walkHud.doorOpen ? "Close door (E)" : "Open door (E)"}</span>
                </button>
                <button
                  type="button"
                  data-testid="office-freelook-toggle"
                  aria-pressed={walkHud.pointerLocked}
                  title="Capture mouse for free look (Esc to release)"
                  onClick={() => scene.current?.requestFreeLook()}
                >
                  <MousePointerClick />
                  <span>{walkHud.pointerLocked ? "Release mouse (Esc)" : "Free look"}</span>
                </button>
              </div>
            ) : (
              <div className="ov-trades" role="group" aria-label="Isolate service">
                {(Object.keys(trades) as Trade[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={"Isolate " + serviceTrades[id]}
                    aria-pressed={focus === id}
                    title={focus === id ? "Show all services" : "Isolate " + serviceTrades[id]}
                    onClick={() => toggle(id)}
                  >
                    <i style={{ backgroundColor: trades[id] }} />
                    {serviceTrades[id]}
                  </button>
                ))}
              </div>
            )}
            {wide && (
              <div className="ov-tools">
                {walkButton}
                {labelButton}
              </div>
            )}
            <div className="ov-readout">
              <span aria-live="polite">
                {walk
                  ? levelName(level) +
                    (walkHud.pointerLocked
                      ? " · Mouse look · WASD move · Shift faster · E door · Esc releases mouse"
                      : " · WASD move · Shift faster · Drag to look · E opens doors")
                  : active
                    ? active.label +
                      " · " +
                      (active.lengthMm === null ? "Blocked" : toMm(active.lengthMm))
                    : "Riser reservation · " + toMm(riser.lengthMm!)}
              </span>
              <span>
                {shell
                  ? furnished
                    ? "Illustrative fit-out"
                    : "Illustrative shell"
                  : "Routes & obstacles"}
              </span>
              {dusk && (walk || view !== "floor") && (
                <small className="on-byline">
                  <a
                    href="https://commons.wikimedia.org/wiki/File:NYC_Panorama_with_Empire_State_Building_at_night.jpg"
                    target="_blank"
                    rel="noreferrer"
                    title="New York night panorama, cropped and mirrored"
                  >
                    NYC · Bruno_53
                  </a>{" "}
                  ·{" "}
                  <a
                    href="https://creativecommons.org/licenses/by/2.0/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    CC BY 2.0
                  </a>
                </small>
              )}
            </div>
          </div>
        </div>,
        surface,
      )}
    </div>
  );
}
