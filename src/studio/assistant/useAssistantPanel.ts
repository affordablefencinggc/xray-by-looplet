import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type KeyboardEvent,
} from "react";
import {
  changeAssistantRect,
  defaultAssistantRect,
  fitAssistantRect,
  readAssistantRect,
  type AssistantRect,
} from "./panelGeometry";
import { resizeAssistantRectFromCorner, type Corner } from "./panelCorners";
import { ASSISTANT_RAIL_MIN_VIEWPORT } from "../assistantRailMode";
// A new layout version restores the requested right-side default once. Keep the
// previous key intact; subsequent user drag/resize choices persist in v2.
const STORAGE = "xray:assistant-panel:v2";
/**
 * #251: the bottom of the app's top rows. Below the rail width the panel floats, so it must start under
 * the navigation instead of painting over it. The rows' own layout box is the authority; the published
 * custom property is the fallback when no layout is mounted yet.
 */
const topRowsBottom = (): number => {
  if (typeof document === "undefined") return 0;
  const layout = document.querySelector<HTMLElement>(".studio-layout");
  if (layout) {
    const top = layout.getBoundingClientRect().top;
    if (Number.isFinite(top) && top > 0) return Math.round(top);
  }
  const published = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--assistant-column-top"),
  );
  return Number.isFinite(published) && published > 0 ? Math.round(published) : 0;
};
const viewport = () => ({
  width: window.innerWidth,
  height: window.innerHeight,
  topInset: window.innerWidth < ASSISTANT_RAIL_MIN_VIEWPORT ? topRowsBottom() : 0,
});
/** Header drag moves the panel; any of the four corners pinches it (panelCorners.ts). */
export type PanelGestureMode = "move" | Corner;
const applyGesture = (rect: AssistantRect, dx: number, dy: number, mode: PanelGestureMode) =>
  mode === "move"
    ? changeAssistantRect(rect, dx, dy, "move", viewport())
    : resizeAssistantRectFromCorner(rect, mode, dx, dy, viewport());
export function useAssistantPanel() {
  const [rect, setRect] = useState<AssistantRect | null>(null),
    [gesturing, setGesturing] = useState(false);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    rect: AssistantRect;
    mode: PanelGestureMode;
  } | null>(null);
  useEffect(() => {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE);
    } catch {
      // Storage unavailable (private mode, blocked): fall back to the default rect.
    }
    setRect(readAssistantRect(saved, viewport()));
    // Re-fit only when the fitted box differs, so an observer firing without a real change costs nothing.
    const refit = () =>
      setRect((old) => {
        const next = old ? fitAssistantRect(old, viewport()) : defaultAssistantRect(viewport());
        return old && next.x === old.x && next.y === old.y && next.width === old.width && next.height === old.height ? old : next;
      });
    window.addEventListener("resize", refit);
    // #251: the top rows move when they collapse, expand or the pane changes, without the window resizing.
    const layout = document.querySelector<HTMLElement>(".studio-layout");
    const sizeObserver = layout ? new ResizeObserver(refit) : null;
    sizeObserver?.observe(layout!);
    const rootObserver = new MutationObserver(refit);
    rootObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
    return () => {
      window.removeEventListener("resize", refit);
      sizeObserver?.disconnect();
      rootObserver.disconnect();
    };
  }, []);
  useEffect(() => {
    if (rect && !gesturing)
      try {
        localStorage.setItem(STORAGE, JSON.stringify(rect));
      } catch {
        // Persisting the layout is best-effort.
      }
  }, [rect, gesturing]);
  const reset = () => setRect(defaultAssistantRect(viewport()));
  const pointerDown = (event: PointerEvent<HTMLElement>, mode: PanelGestureMode) => {
    if (!rect || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rect, mode };
    setGesturing(true);
  };
  const pointerMove = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    setRect(applyGesture(g.rect, event.clientX - g.x, event.clientY - g.y, g.mode));
  };
  const pointerUp = () => {
    gesture.current = null;
    setGesturing(false);
  };
  const keyboard = (event: KeyboardEvent<HTMLElement>, mode: PanelGestureMode) => {
    if (event.key === "Home") {
      event.preventDefault();
      reset();
      return;
    }
    const amount = event.shiftKey ? 32 : 12,
      dx = event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0,
      dy = event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0;
    if (dx || dy) {
      event.preventDefault();
      event.stopPropagation();
      setRect((old) => (old ? applyGesture(old, dx, dy, mode) : old));
    }
  };
  return { rect, gesturing, reset, pointerDown, pointerMove, pointerUp, keyboard };
}

// Rail mode (SC-14): WorkspaceRails stamps data-assistant-rail="true" on <html> while the panel is
// docked into the right menu. The header dock/undock button reads it live through a MutationObserver.
const RAIL_ATTRIBUTE = "data-assistant-rail";
const subscribeRail = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [RAIL_ATTRIBUTE] });
  return () => observer.disconnect();
};
const readRail = () => document.documentElement.getAttribute(RAIL_ATTRIBUTE) === "true";
const railOnServer = () => false;
/** True while the live assistant is docked into the right menu (`html[data-assistant-rail="true"]`). */
export function useAssistantRailDocked(): boolean {
  return useSyncExternalStore(subscribeRail, readRail, railOnServer);
}
