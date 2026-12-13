import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, MousePointer2 } from "lucide-react";
import {
  clampPointerPosition,
  useAssistantPointer,
  workflowTabForPane,
  type PointerPoint,
  type PointerTargetKind,
} from "./assistantPointer";
import "./assistantPointer.css";

type Box = { left: number; top: number; width: number; height: number };

function usableBox(el: Element | null | undefined, minSize = 24): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < minSize || r.height < minSize) return null;
  if (r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) return null;
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

function firstUsable(selectors: string[], minSize = 24): Box | null {
  for (const selector of selectors) {
    const nodes = document.querySelectorAll(selector);
    for (const node of nodes) {
      const box = usableBox(node, minSize);
      if (box) return box;
    }
  }
  return null;
}

function findNavTabBox(pane: string | null): Box | null {
  const tabLabel = workflowTabForPane(pane);
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(".workflow-nav button"));
  if (tabLabel) {
    const match = buttons.find((btn) => (btn.textContent || "").trim().toLowerCase() === tabLabel.toLowerCase());
    const box = usableBox(match, 20);
    if (box) return box;
  }
  return firstUsable([".workflow-nav .workflow-main-tabs", ".workflow-nav"], 24);
}

/**
 * Avoid parking the cursor underneath an open floating Live Assistant panel
 * when targeting the general workspace area.
 */
function carveClearOfAssistant(box: Box): Box {
  const panel = usableBox(document.getElementById("live-assistant-panel"), 120);
  if (!panel) return box;
  // If panel occupies the right side of the box, trim the box to the clear area to its left.
  if (panel.left > box.left + 160 && panel.left < box.left + box.width) {
    return { ...box, width: Math.max(120, panel.left - box.left - 12) };
  }
  return box;
}

function resolveTargetBox(target: PointerTargetKind, targetPane: string | null): { box: Box; showHalo: boolean } {
  let found: Box | null = null;
  let showHalo = true;

  switch (target) {
    case "nav-tab":
      found = findNavTabBox(targetPane);
      break;
    case "design-2d":
      found = firstUsable([
        ".architect-2d canvas",
        ".architect-stage svg",
        ".architect-stage canvas",
        "[data-tour-id='architect-canvas']",
        ".studio-main svg",
        ".studio-main canvas",
        ".studio-main",
      ]);
      break;
    case "viewer-3d":
      found = firstUsable([
        "[data-tour-id='model-viewer'] canvas",
        ".architect-3d canvas",
        ".ov-canvas",
        ".studio-main canvas",
        "[data-tour-id='model-viewer']",
        ".studio-main",
      ]);
      break;
    case "takeoff":
      found = firstUsable([
        ".measure-stage canvas",
        ".measure-canvas",
        "[data-tour-id='measure-tools']",
        "[data-tour-id='quantities-panel']",
        ".studio-main canvas",
        ".studio-main",
      ]);
      break;
    case "drawings":
      found = firstUsable([
        ".sheet-canvas",
        ".studio-main canvas",
        "[data-tour-id='open-drawing']",
        ".studio-main",
      ]);
      break;
    case "estimate":
      found = firstUsable(["[data-tour-id='industry-worksheets']", ".studio-main"]);
      break;
    case "checks":
      found = firstUsable(["[data-tour-id='review-checks']", ".studio-main"]);
      break;
    case "render":
      found = firstUsable(["[data-tour-id='render-studio'] canvas", "[data-tour-id='render-studio']", ".studio-main"]);
      break;
    case "header":
      found = firstUsable([".studio-header", "header"]);
      break;
    default:
      found = firstUsable([".studio-main canvas", ".studio-main svg", ".studio-main"]);
      showHalo = false;
      break;
  }

  if (!found) {
    showHalo = false;
    found = {
      left: Math.round(window.innerWidth * 0.14),
      top: Math.round(window.innerHeight * 0.2),
      width: Math.max(160, Math.round(window.innerWidth * 0.56)),
      height: Math.max(160, Math.round(window.innerHeight * 0.56)),
    };
  }

  const clearBox = target === "nav-tab" || target === "header" ? found : carveClearOfAssistant(found);
  return { box: clearBox, showHalo };
}

function pointInBox(box: Box, pt: PointerPoint) {
  return {
    x: box.left + box.width * pt.x,
    y: box.top + box.height * pt.y,
  };
}

/**
 * Renders the Live Assistant's visible on-screen cursor whenever it is actively
 * working, plus a compact floating Hide/Show toggle pill when working with the
 * chat panel collapsed or on wide screens.
 */
export function AssistantPointerOverlay({ panelOpen }: { panelOpen: boolean }) {
  const visible = useAssistantPointer((s) => s.visible);
  const active = useAssistantPointer((s) => s.active);
  const phase = useAssistantPointer((s) => s.phase);
  const providerLabel = useAssistantPointer((s) => s.providerLabel);
  const label = useAssistantPointer((s) => s.label);
  const target = useAssistantPointer((s) => s.target);
  const targetPane = useAssistantPointer((s) => s.targetPane);
  const waypoints = useAssistantPointer((s) => s.waypoints);
  const clickNonce = useAssistantPointer((s) => s.clickNonce);
  const actionNonce = useAssistantPointer((s) => s.actionNonce);
  const toggleVisible = useAssistantPointer((s) => s.toggleVisible);

  const [stepIndex, setStepIndex] = useState(0);
  const [coords, setCoords] = useState<{ x: number; y: number; flipX: boolean; flipY: boolean }>({
    x: 420,
    y: 280,
    flipX: false,
    flipY: false,
  });
  const [halo, setHalo] = useState<Box | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));

  // Reset waypoint index whenever a new action starts.
  useEffect(() => {
    setStepIndex(0);
  }, [actionNonce]);

  // Smoothly walk through the active action's real waypoints while working.
  useEffect(() => {
    if (!active || !visible || phase === "done" || waypoints.length <= 1) return;
    const intervalMs = phase === "tool" ? 560 : 1250;
    const timer = window.setInterval(() => {
      setStepIndex((i) => (i + 1) % waypoints.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [active, visible, phase, waypoints.length, actionNonce]);

  // Recompute screen coordinates whenever the target, waypoint, or viewport changes.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => {
      setViewportWidth(window.innerWidth);
      if (!active || !visible) return;
      const { box, showHalo } = resolveTargetBox(target, targetPane);
      const pt = waypoints[stepIndex % Math.max(1, waypoints.length)] ?? { x: 0.5, y: 0.5 };
      const raw = pointInBox(box, pt);
      setCoords(clampPointerPosition(raw.x, raw.y, window.innerWidth, window.innerHeight));
      setHalo(phase === "tool" && showHalo ? box : null);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [active, visible, phase, target, targetPane, waypoints, stepIndex, actionNonce]);

  if (typeof document === "undefined" || !active) return null;

  // Show the floating quick-hide pill when working with the panel collapsed, or on wide desktop screens.
  const showQuickPill = !panelOpen || viewportWidth >= 960;

  return createPortal(
    <>
      {visible && (
        <div className="assistant-pointer-layer" aria-hidden="true" data-testid="assistant-pointer-layer">
          {halo && (
            <div
              className="assistant-pointer-spotlight"
              style={{
                transform: `translate3d(${Math.round(halo.left)}px, ${Math.round(halo.top)}px, 0)`,
                width: `${Math.round(halo.width)}px`,
                height: `${Math.round(halo.height)}px`,
              }}
            />
          )}
          <div
            className={`assistant-pointer-cursor is-${phase}${coords.flipX ? " is-flip-x" : ""}${coords.flipY ? " is-flip-y" : ""}`}
            data-testid="assistant-pointer-cursor"
            data-phase={phase}
            data-target={target}
            style={{ transform: `translate3d(${coords.x}px, ${coords.y}px, 0)` }}
          >
            {clickNonce > 0 && <span key={clickNonce} className="assistant-pointer-ripple" />}
            <svg
              className="assistant-pointer-arrow"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4.2 2.8L20.4 10.6L13.1 12.9L10.3 20.1L4.2 2.8Z"
                fill="#1a1815"
                stroke="#ffffff"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M4.2 2.8L20.4 10.6L13.1 12.9L10.3 20.1L4.2 2.8Z"
                fill="#1a1815"
                stroke="#f59e0b"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            <div className="assistant-pointer-tag">
              <span className="assistant-pointer-dot" />
              <span className="assistant-pointer-provider">{providerLabel}</span>
              <span className="assistant-pointer-label">{label || "Working…"}</span>
            </div>
          </div>
        </div>
      )}
      {showQuickPill && (
        <button
          type="button"
          className={`assistant-pointer-quick-pill${visible ? "" : " is-hidden"}`}
          data-testid="assistant-pointer-quick-toggle"
          aria-pressed={visible}
          aria-label={visible ? "Hide assistant mouse" : "Show assistant mouse"}
          title={visible ? "Hide the live assistant's on-screen mouse" : "Show the live assistant's on-screen mouse"}
          onClick={toggleVisible}
        >
          <span className="assistant-pointer-quick-pill-dot" aria-hidden="true" />
          <MousePointer2 size={13} aria-hidden="true" />
          <span>{visible ? "Hide AI mouse" : "Show AI mouse"}</span>
          {visible ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
        </button>
      )}
    </>,
    document.body,
  );
}
