import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, MousePointer2 } from "lucide-react";
import { drawScopeReticle } from "../precisionScope";
import {
  clampPointerPosition,
  useAssistantPointer,
  workflowTabForPane,
  type DraftingToolName,
  type PointerPoint,
  type PointerTargetKind,
} from "./assistantPointer";
import "./assistantPointer.css";

type Box = { left: number; top: number; width: number; height: number };
export type PointerCoords = { x: number; y: number; flipX: boolean; flipY: boolean };
export type PointerHalo = { box: Box; isButton: boolean; isFormField?: boolean; isTyping?: boolean };

function AssistantPrecisionScope({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const diameter = 168;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixels = Math.round(diameter * dpr);
    canvas.width = pixels;
    canvas.height = pixels;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, diameter, diameter);
    // Subtle neutral glass tint — zero blue inside the scope
    ctx.save();
    ctx.beginPath();
    ctx.arc(diameter / 2, diameter / 2, diameter / 2 - 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.restore();
    // Canonical three-post reticle: blue outer rim (#0078d4), thin charcoal/neutral inner posts (zero blue inside)
    drawScopeReticle(ctx, diameter, 4, "#20262d", "#0078d4", "#eef1f3");
  }, []);
  return (
    <canvas
      ref={canvasRef}
      className={`assistant-pointer-crosshair${active ? " is-active-scope" : ""}`}
      data-plan-scope="true"
      data-reticle="three-post"
      aria-hidden="true"
    />
  );
}

export function samePointerCoords(a: PointerCoords, b: PointerCoords): boolean {
  return a.x === b.x && a.y === b.y && a.flipX === b.flipX && a.flipY === b.flipY;
}

export function samePointerHalo(a: PointerHalo | null, b: PointerHalo | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.isButton === b.isButton &&
    Boolean(a.isFormField) === Boolean(b.isFormField) &&
    Boolean(a.isTyping) === Boolean(b.isTyping) &&
    Math.round(a.box.left) === Math.round(b.box.left) &&
    Math.round(a.box.top) === Math.round(b.box.top) &&
    Math.round(a.box.width) === Math.round(b.box.width) &&
    Math.round(a.box.height) === Math.round(b.box.height)
  );
}

function usableBox(el: Element | null | undefined, minSize = 20): Box | null {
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

function findFormControlBox(selector: string): Box | null {
  try {
    const nodes = document.querySelectorAll(selector);
    for (const node of nodes) {
      if (node instanceof HTMLElement) {
        const style = window.getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;
      }
      const raw = node.getBoundingClientRect();
      if (raw.width < 12 || raw.height < 12) continue;
      if (raw.bottom <= 0 || raw.top >= window.innerHeight) {
        node.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
      const box = usableBox(node, 12);
      if (box) return box;
    }
  } catch {
    return null;
  }
  return null;
}

function findArchitectToolBox(tool: DraftingToolName): Box | null {
  const btn = document.querySelector<HTMLButtonElement>(`.arch-toolbar button[data-tool="${tool}"]`);
  return usableBox(btn, 18);
}

function projectPlanPointToScreen(worldPt: readonly [number, number]): { x: number; y: number } | null {
  const svgEl = document.querySelector<SVGSVGElement>("svg.architect-plan");
  if (!svgEl) return null;
  const rect = svgEl.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 24) return null;
  const ctm = svgEl.getScreenCTM();
  if (!ctm) return null;
  const mapped = new DOMPoint(worldPt[0], worldPt[1]).matrixTransform(ctm);
  if (!Number.isFinite(mapped.x) || !Number.isFinite(mapped.y)) return null;
  // Clamp strictly inside the visible 2D SVG canvas above the bottom status bar so the CAD scope never leaks off-canvas.
  const maxY = Math.min(rect.bottom, window.innerHeight - 64) - 18;
  const minY = Math.max(rect.top, 0) + 18;
  const maxX = Math.min(rect.right, window.innerWidth) - 18;
  const minX = Math.max(rect.left, 0) + 18;
  const x = Math.max(minX, Math.min(maxX, mapped.x));
  const y = Math.max(minY, Math.min(Math.max(minY, maxY), mapped.y));
  return { x, y };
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

function findButtonMatching(selectors: string[], pattern: RegExp): Box | null {
  for (const sel of selectors) {
    const btns = Array.from(document.querySelectorAll<HTMLButtonElement>(sel));
    const match = btns.find((btn) => pattern.test((btn.textContent || btn.getAttribute("aria-label") || btn.title || "").trim()));
    const box = usableBox(match, 20);
    if (box) return box;
  }
  return null;
}

/**
 * Parks the cursor calmly next to the Live Assistant panel edge while waiting for the LLM,
 * eliminating distracting left-to-right roaming across the active drawing or 3D viewport.
 */
function resolveThinkingDock(): { x: number; y: number } {
  const panel = usableBox(document.getElementById("live-assistant-panel"), 120);
  if (panel) {
    const x = panel.left > 140 ? panel.left - 34 : Math.min(window.innerWidth - 42, panel.left + panel.width + 24);
    const y = Math.max(76, Math.min(window.innerHeight - 110, panel.top + 88));
    return { x, y };
  }
  return {
    x: Math.max(48, window.innerWidth - 54),
    y: 82,
  };
}

/**
 * Resolves an exact interactive button/tab on screen for browser-extension style clicking.
 */
function resolveActionButtonBox(
  toolName: string | null,
  target: PointerTargetKind,
  targetPane: string | null,
  preClickTool: DraftingToolName | null,
): Box | null {
  if (toolName === "navigate_workspace" || target === "nav-tab") {
    return findNavTabBox(targetPane);
  }
  if (preClickTool && (toolName === "draw_architect_elements" || toolName === "edit_architect_elements" || toolName === "build_design_from_plan_trace")) {
    const btn = findArchitectToolBox(preClickTool);
    if (btn) return btn;
  }
  if (toolName === "show_design_in_model") {
    return (
      firstUsable(['[data-testid="open-in-rich-3d-btn"]'], 20) ??
      findNavTabBox("model")
    );
  }
  if (toolName === "capture_workspace_image") {
    return (
      firstUsable(['[data-testid="present-capture-still-btn"]', '[data-testid="building-4k-btn"]'], 20) ??
      findButtonMatching([".arch-3d-tools button", ".building-top-bar button", ".present-bar button"], /^(png|4k|capture)/i)
    );
  }
  if (toolName === "save_project") {
    return findButtonMatching([".studio-header button", "header button"], /^save\b/i);
  }
  if (toolName === "capture_project_backup") {
    return findButtonMatching([".studio-header button", "header button"], /backup/i);
  }
  if (toolName === "undo_architect_change") {
    return findButtonMatching([".arch-toolbar button", ".studio-header button"], /undo/i);
  }
  if (toolName === "export_design_file") {
    return findButtonMatching([".arch-toolbar button", ".studio-header button", "main button"], /export|dxf|ifc/i);
  }
  return null;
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
        "svg.architect-plan",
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
      found = firstUsable([".studio-main svg", ".studio-main canvas", ".studio-main"]);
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
 * working: clicks real workspace tabs & Architect CAD toolbar buttons and tracks
 * exact SVG world-mm drafting strokes at 60 fps, with a Hide/Show toggle pill.
 */
export function AssistantPointerOverlay({ panelOpen }: { panelOpen: boolean }) {
  const visible = useAssistantPointer((s) => s.visible);
  const active = useAssistantPointer((s) => s.active);
  const phase = useAssistantPointer((s) => s.phase);
  const providerLabel = useAssistantPointer((s) => s.providerLabel);
  const toolName = useAssistantPointer((s) => s.toolName);
  const label = useAssistantPointer((s) => s.label);
  const target = useAssistantPointer((s) => s.target);
  const targetPane = useAssistantPointer((s) => s.targetPane);
  const preClickTool = useAssistantPointer((s) => s.preClickTool);
  const waypoints = useAssistantPointer((s) => s.waypoints);
  const clicking = useAssistantPointer((s) => s.clicking);
  const clickNonce = useAssistantPointer((s) => s.clickNonce);
  const actionNonce = useAssistantPointer((s) => s.actionNonce);
  const drafting = useAssistantPointer((s) => s.drafting);
  const formAction = useAssistantPointer((s) => s.formAction);
  const actionFeed = useAssistantPointer((s) => s.actionFeed);
  const toggleVisible = useAssistantPointer((s) => s.toggleVisible);

  const [stepIndex, setStepIndex] = useState(0);
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const coordsRef = useRef<PointerCoords>({
    x: 420,
    y: 280,
    flipX: false,
    flipY: false,
  });
  const [halo, setHalo] = useState<PointerHalo | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() => (typeof window === "undefined" ? 1280 : window.innerWidth));

  // Track viewport width only on real resize events (never inside the 60fps drafting effect).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportWidth(window.innerWidth);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Reset waypoint index whenever a new action starts.
  useEffect(() => {
    setStepIndex((prev) => (prev === 0 ? prev : 0));
  }, [actionNonce]);

  // Only step through explicit tool waypoints (never wander aimlessly while thinking).
  useEffect(() => {
    if (!active || !visible || phase !== "tool" || drafting || waypoints.length <= 1) return;
    const timer = window.setInterval(() => {
      setStepIndex((i) => (i + 1) % waypoints.length);
    }, 520);
    return () => window.clearInterval(timer);
  }, [active, visible, phase, drafting, waypoints.length, actionNonce]);

  // Recompute exact screen coordinates whenever live drafting state, target, waypoint, or viewport changes.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const applyCoords = (next: PointerCoords) => {
      if (samePointerCoords(coordsRef.current, next)) return;
      coordsRef.current = next;
      const el = cursorRef.current;
      if (el) {
        el.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
        el.classList.toggle("is-flip-x", next.flipX);
        el.classList.toggle("is-flip-y", next.flipY);
      }
    };
    const applyHalo = (next: PointerHalo | null) => {
      setHalo((prev) => (samePointerHalo(prev, next) ? prev : next));
    };
    const update = () => {
      if (!active || !visible) {
        applyHalo(null);
        return;
      }

      // Priority 1: Live stroke-by-stroke CAD drafting choreography (exact toolbar button or exact SVG CTM coordinate).
      if (drafting) {
        if (drafting.toolbarClickTool) {
          const toolBox = findArchitectToolBox(drafting.toolbarClickTool);
          if (toolBox) {
            const cx = toolBox.left + toolBox.width * 0.5;
            const cy = toolBox.top + toolBox.height * 0.55;
            applyCoords(clampPointerPosition(cx, cy, window.innerWidth, window.innerHeight));
            applyHalo({ box: toolBox, isButton: true });
            return;
          }
        }
        if (drafting.worldCursor) {
          const mapped = projectPlanPointToScreen(drafting.worldCursor);
          if (mapped) {
            applyCoords(clampPointerPosition(mapped.x, mapped.y, window.innerWidth, window.innerHeight));
            applyHalo(null);
            return;
          }
        }
      }

      // Priority 1.5: Active form-field glide/click/typing choreography (exact input, select, checkbox, textarea, or submit button).
      if (formAction) {
        const fieldBox = findFormControlBox(formAction.selector);
        if (fieldBox) {
          const isTextEntry = formAction.kind === "type";
          const cx = isTextEntry
            ? fieldBox.left + Math.min(34, fieldBox.width * 0.22)
            : fieldBox.left + fieldBox.width * 0.5;
          const cy = fieldBox.top + fieldBox.height * 0.54;
          applyCoords(clampPointerPosition(cx, cy, window.innerWidth, window.innerHeight));
          applyHalo({
            box: fieldBox,
            isButton: formAction.kind === "click" || formAction.kind === "submit",
            isFormField: true,
            isTyping: formAction.typing,
          });
          return;
        }
      }

      // Priority 2: Calmly dock next to the Live Assistant panel while waiting for the model (no left-to-right drift!).
      if (phase === "thinking") {
        const dock = resolveThinkingDock();
        applyCoords(clampPointerPosition(dock.x, dock.y, window.innerWidth, window.innerHeight));
        applyHalo(null);
        return;
      }

      // Priority 3: Exact interactive DOM button / tab click target (browser-extension style).
      if (phase === "tool") {
        const actionBtn = resolveActionButtonBox(toolName, target, targetPane, preClickTool);
        if (actionBtn) {
          const cx = actionBtn.left + actionBtn.width * 0.5;
          const cy = actionBtn.top + actionBtn.height * 0.54;
          applyCoords(clampPointerPosition(cx, cy, window.innerWidth, window.innerHeight));
          applyHalo({ box: actionBtn, isButton: true });
          return;
        }
      }

      // Priority 4: Standard workspace surface (3D viewer canvas, drawings sheet, takeoff, etc.)
      const { box, showHalo } = resolveTargetBox(target, targetPane);
      const pt = waypoints[stepIndex % Math.max(1, waypoints.length)] ?? { x: 0.5, y: 0.5 };
      const raw = pointInBox(box, pt);
      applyCoords(clampPointerPosition(raw.x, raw.y, window.innerWidth, window.innerHeight));
      applyHalo(phase === "tool" && showHalo ? { box, isButton: false } : null);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [active, visible, phase, toolName, target, targetPane, preClickTool, waypoints, stepIndex, actionNonce, drafting, formAction]);

  if (typeof document === "undefined" || !active) return null;

  // Show the floating quick-hide pill when working with the panel collapsed, or on wide desktop screens.
  const showQuickPill = !panelOpen || viewportWidth >= 960;
  const has2dCanvas = Boolean(document.querySelector("svg.architect-plan"));
  const isCadCrosshair = Boolean(drafting?.worldCursor && !drafting.toolbarClickTool && phase !== "done" && has2dCanvas);
  const cadCoordText = isCadCrosshair && drafting?.worldCursor
    ? `${Math.round(drafting.worldCursor[0]).toLocaleString("en-US")} · ${Math.round(drafting.worldCursor[1]).toLocaleString("en-US")} mm`
    : null;
  const cursorModeClass = drafting
    ? drafting.tracking
      ? " is-tracking is-cad-crosshair"
      : isCadCrosshair
        ? " is-drafting-glide is-cad-crosshair"
        : " is-drafting-glide"
    : formAction
      ? " is-form-glide"
      : "";

  return createPortal(
    <>
      {visible && (
        <div className="assistant-pointer-layer" aria-hidden="true" data-testid="assistant-pointer-layer">
          {halo && (
            <div
              className={`assistant-pointer-spotlight${halo.isButton ? " is-tool-button" : ""}${halo.isFormField ? " is-form-field" : ""}${halo.isTyping ? " is-typing" : ""}${clicking ? " is-clicking" : ""}`}
              data-testid="assistant-pointer-spotlight"
              style={{
                transform: `translate3d(${Math.round(halo.box.left)}px, ${Math.round(halo.box.top)}px, 0)`,
                width: `${Math.round(halo.box.width)}px`,
                height: `${Math.round(halo.box.height)}px`,
              }}
            />
          )}
          <div
            ref={cursorRef}
            className={`assistant-pointer-cursor is-${phase}${cursorModeClass}${clicking ? " is-clicking" : ""}${formAction?.typing ? " is-typing" : ""}${coordsRef.current.flipX ? " is-flip-x" : ""}${coordsRef.current.flipY ? " is-flip-y" : ""}`}
            data-testid="assistant-pointer-cursor"
            data-phase={phase}
            data-target={target}
            data-clicking={clicking ? "true" : "false"}
            data-drafting-tool={drafting?.activeTool ?? ""}
            data-drafting-tracking={drafting?.tracking ? "true" : "false"}
            data-cad-crosshair={isCadCrosshair ? "true" : "false"}
            data-cad-coords={cadCoordText ?? ""}
            data-form-kind={formAction?.kind ?? ""}
            data-form-typing={formAction?.typing ? "true" : "false"}
            style={{ transform: `translate3d(${coordsRef.current.x}px, ${coordsRef.current.y}px, 0)` }}
          >
            {clickNonce > 0 && <span key={clickNonce} className="assistant-pointer-ripple" />}
            {isCadCrosshair ? (
              <AssistantPrecisionScope active={Boolean(drafting?.tracking)} />
            ) : (
              <svg
                className="assistant-pointer-arrow"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4.2 2.8L20.4 10.6L13.1 12.9L10.3 20.1L4.2 2.8Z"
                  fill="#1a1815"
                  stroke="#0078d4"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M4.2 2.8L20.4 10.6L13.1 12.9L10.3 20.1L4.2 2.8Z"
                  fill="#1a1815"
                  stroke="#ffffff"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        </div>
      )}
      {showQuickPill && (
        <aside
          className={`assistant-pointer-dock${visible ? "" : " is-hidden"}`}
          data-testid="assistant-pointer-feed"
          aria-label="Live assistant actions"
        >
          <div className="assistant-pointer-dock-head">
            <span className="assistant-pointer-dock-title">
              <span className="assistant-pointer-quick-pill-dot" aria-hidden="true" />
              <MousePointer2 size={12} aria-hidden="true" />
              <span>{visible ? `${providerLabel} · Live actions` : "AI mouse hidden"}</span>
            </span>
            <button
              type="button"
              className="assistant-pointer-dock-toggle"
              data-testid="assistant-pointer-quick-toggle"
              aria-pressed={visible}
              aria-label={visible ? "Hide assistant mouse" : "Show assistant mouse"}
              title={visible ? "Hide the live assistant's on-screen mouse" : "Show the live assistant's on-screen mouse"}
              onClick={toggleVisible}
            >
              <span>{visible ? "Hide" : "Show"}</span>
              {visible ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
            </button>
          </div>
          {visible && (actionFeed.length > 0 || label) && (
            <ul className="assistant-pointer-feed-list">
              {(actionFeed.length > 0
                ? actionFeed
                : [{ id: 0, label: label || "Working…", coords: cadCoordText ?? undefined, status: "active" as const }]
              ).map((item, idx, list) => {
                const isLatestActive = item.status === "active" && idx === list.length - 1;
                const displayCoords = item.coords ?? (isLatestActive ? cadCoordText ?? undefined : undefined);
                return (
                  <li key={item.id} className={`assistant-pointer-feed-item is-${item.status}`}>
                    <span className="assistant-pointer-feed-bullet" />
                    <span className="assistant-pointer-feed-text">{item.label}</span>
                    {displayCoords && <span className="assistant-pointer-feed-coords">{displayCoords}</span>}
                    {isLatestActive && formAction?.typing && <span className="assistant-pointer-typing-caret" aria-hidden="true" />}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      )}
    </>,
    document.body,
  );
}
