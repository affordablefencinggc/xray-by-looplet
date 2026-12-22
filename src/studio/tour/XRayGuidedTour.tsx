import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, PlayCircle, X } from "lucide-react";
import type { Pane } from "../store";
import {
  TRADE_DEFINITIONS,
  type TradeId,
} from "../industries/tradeFilter";
import {
  getTourCategoriesForTrade,
  getTourStepsForTrade,
  type TourCategoryId,
  type XRayTourStep,
} from "./tourSteps";
import { useGuidedTour } from "./tourState";
import "./tour.css";

export const TOUR_ESC_LABEL = "(Press ESC)";

export interface XRayGuidedTourProps {
  open: boolean;
  onClose: () => void;
  trade: TradeId;
  onTradeChange?: (trade: TradeId) => void;
  activePane: Pane;
  onNavigatePane: (pane: Pane) => void;
  onPlayStageVideo?: (videoId: string, step: XRayTourStep) => void;
  initialCategory?: TourCategoryId | "all";
  initialShowAll?: boolean;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  /** The highlighted control is inside the tour's own dock, so the ring has to be drawn over the dock. */
  onDock?: boolean;
}

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest("[hidden]")) return false;
  // Never match controls hidden inside a collapsed <details> body (Chromium uses content-visibility: hidden).
  const closedDetails = el.closest("details:not([open])");
  if (closedDetails && !el.closest("summary")) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
}

function findScrollableAncestor(el: HTMLElement): HTMLElement | null {
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    if ((style.overflowY === "auto" || style.overflowY === "scroll") && cur.scrollHeight > cur.clientHeight + 2) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}

function sameRect(a: SpotlightRect | null, b: SpotlightRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height && a.onDock === b.onDock;
}

function findTargetElement(selectors: readonly string[]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const selector of selectors) {
    try {
      const candidates = document.querySelectorAll(selector);
      for (const candidate of candidates) {
        if (isElementVisible(candidate)) return candidate;
      }
    } catch {
      // Ignore malformed selectors
    }
  }
  return null;
}

function measureRect(el: HTMLElement, padding = 5): SpotlightRect {
  const r = el.getBoundingClientRect();
  const top = Math.max(4, Math.round(r.top - padding));
  const left = Math.max(4, Math.round(r.left - padding));
  const right = Math.min(window.innerWidth - 4, Math.round(r.right + padding));
  const bottom = Math.min(window.innerHeight - 4, Math.round(r.bottom + padding));
  return {
    top,
    left,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
    onDock: el.closest(".xray-tour-bottom-dock") !== null,
  };
}

/**
 * Places the compact Step callout right beside the highlighted button (never on top of it,
 * always above the stationary bottom dock, and never overlapping an open Live Assistant rail).
 */
function computeCalloutPosition(
  spotlight: SpotlightRect | null,
  calloutWidth: number,
  calloutHeight: number,
  dockHeight: number,
): { top: number; left: number; side: "right" | "left" | "below" | "above" | "center"; isMobile: boolean } {
  const vw = typeof window === "undefined" ? 1280 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const bottomSafe = Math.max(84, dockHeight + 18);

  if (vw <= 640) {
    return {
      top: Math.max(12, vh - bottomSafe - calloutHeight - 8),
      left: 10,
      side: "center",
      isMobile: true,
    };
  }

  // Respect an open Live Assistant panel on the right so the callout never covers playing videos.
  let rightBound = vw - 14;
  if (typeof document !== "undefined") {
    const assistant = document.querySelector(".live-assistant-drawer, .assistant-panel, [data-live-assistant-open='true']");
    if (assistant instanceof HTMLElement) {
      const ar = assistant.getBoundingClientRect();
      if (ar.width > 120 && ar.left > vw * 0.45 && ar.left < rightBound) {
        rightBound = Math.max(340, Math.round(ar.left - 12));
      }
    }
  }

  const margin = 14;
  const gap = 14;
  const w = Math.min(calloutWidth, rightBound - margin);
  const h = Math.min(calloutHeight, vh - bottomSafe - margin);
  const maxTop = Math.max(margin, vh - bottomSafe - h);

  if (!spotlight) {
    return {
      top: Math.max(margin, Math.min(maxTop, Math.round((vh - bottomSafe - h) / 2))),
      left: Math.max(margin, Math.round((rightBound - w) / 2)),
      side: "center",
      isMobile: false,
    };
  }

  const clampTop = (y: number) => Math.max(margin, Math.min(maxTop, Math.round(y)));
  const clampLeft = (x: number) => Math.max(margin, Math.min(rightBound - w, Math.round(x)));

  // 0. Prefer directly ABOVE the highlighted button ("Step N — Drag your plans in here"),
  //    or directly BELOW if the button is near the top edge of the screen!
  if (spotlight.top - gap - h >= margin) {
    return {
      top: Math.round(spotlight.top - gap - h),
      left: clampLeft(spotlight.left),
      side: "above",
      isMobile: false,
    };
  }

  // 1. Directly below the button (keeps all adjacent top-header buttons 100% uncovered)
  if (spotlight.top + spotlight.height + gap + h <= vh - bottomSafe) {
    return {
      top: Math.round(spotlight.top + spotlight.height + gap + 4),
      left: clampLeft(spotlight.left),
      side: "below",
      isMobile: false,
    };
  }

  // 2. Fallback to right or left
  if (spotlight.left + spotlight.width + gap + w <= rightBound) {
    return {
      top: clampTop(spotlight.top),
      left: Math.round(spotlight.left + spotlight.width + gap),
      side: "right",
      isMobile: false,
    };
  }

  return {
    top: clampTop(spotlight.top),
    left: clampLeft(spotlight.left - gap - w),
    side: "left",
    isMobile: false,
  };
}

export function XRayGuidedTour({
  open,
  onClose,
  trade,
  onTradeChange,
  activePane,
  onNavigatePane,
  onPlayStageVideo,
}: XRayGuidedTourProps) {
  const categoryFilter = useGuidedTour((t) => t.categoryFilter);
  const setCategoryFilter = useGuidedTour((t) => t.setCategoryFilter);
  const showAll = useGuidedTour((t) => t.showAll);
  const setShowAll = useGuidedTour((t) => t.setShowAll);
  const stepIndex = useGuidedTour((t) => t.stepIndex);
  const setStepIndex = useGuidedTour((t) => t.setStepIndex);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [targetFound, setTargetFound] = useState<boolean>(false);
  const [targetDisabled, setTargetDisabled] = useState<boolean>(false);
  const [clickArmedFlash, setClickArmedFlash] = useState<boolean>(false);
  const [awaitingIntroPick, setAwaitingIntroPick] = useState<boolean>(false);
  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setAwaitingIntroPick(true);
    } else if (!open) {
      setAwaitingIntroPick(false);
    }
    wasOpenRef.current = open;
  }, [open]);

  const calloutRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [bannerHeight, setBannerHeight] = useState<number>(0);
  const targetRef = useRef<HTMLElement | null>(null);
  const [calloutDims, setCalloutDims] = useState<{ width: number; height: number }>({ width: 340, height: 42 });
  const [dockHeight, setDockHeight] = useState<number>(86);
  const dockHeightRef = useRef<number>(86);
  dockHeightRef.current = dockHeight;

  const categories = useMemo(
    () => getTourCategoriesForTrade(trade, showAll),
    [trade, showAll],
  );

  const steps = useMemo(
    () => getTourStepsForTrade(trade, { category: categoryFilter, showAll }),
    [trade, categoryFilter, showAll],
  );

  const currentStep = steps[stepIndex] ?? steps[0] ?? null;
  const tradeOnStepRef = useRef<TradeId>(trade);
  const lastStepAdvanceRef = useRef<{ stepId: string; at: number }>({ stepId: "", at: 0 });

  const advanceFromStep = useCallback(
    (expectedStepId: string) => {
      const now = Date.now();
      if (
        lastStepAdvanceRef.current.stepId === expectedStepId &&
        now - lastStepAdvanceRef.current.at < 400
      ) {
        return;
      }
      lastStepAdvanceRef.current = { stepId: expectedStepId, at: now };
      setAwaitingIntroPick(false);
      setClickArmedFlash(true);
      const curIdx = useGuidedTour.getState().stepIndex;
      const nextIdx = curIdx + 1;
      window.setTimeout(() => {
        setClickArmedFlash(false);
        const st = useGuidedTour.getState();
        if (!st.open || st.stepIndex !== curIdx) return;
        const latestSteps = getTourStepsForTrade(tradeOnStepRef.current, {
          category: st.categoryFilter,
          showAll: st.showAll,
        });
        if (nextIdx >= latestSteps.length) {
          st.closeTour();
        } else {
          st.setStepIndex(nextIdx);
        }
      }, 140);
    },
    [],
  );

  // When on Step 2 ("select-industry-trade"), ANY trade change (top-bar dropdown, bottom dock dropdown, or keyboard)
  // reliably advances the tour to Step 3.
  useEffect(() => {
    const prevTrade = tradeOnStepRef.current;
    tradeOnStepRef.current = trade;
    if (open && currentStep?.id === "select-industry-trade" && trade !== prevTrade) {
      advanceFromStep("select-industry-trade");
    }
  }, [open, trade, currentStep?.id, advanceFromStep]);

  useEffect(() => {
    if (!open) return;
    setStepIndex((idx) => Math.min(idx, Math.max(0, steps.length - 1)));
  }, [open, steps.length, setStepIndex]);

  // #140: Tour stays open until explicit Exit button, Done, or Esc — never closes on window blur, focus loss, or outside clicks.
  // Global ESC key handler — exits immediately from anywhere in the app.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  const goNext = useCallback(() => {
    setAwaitingIntroPick(false);
    if (steps.length === 0) {
      onClose();
      return;
    }
    if (stepIndex + 1 >= steps.length) {
      onClose();
      return;
    }
    setStepIndex((idx) => Math.min(steps.length - 1, idx + 1));
  }, [stepIndex, steps.length, onClose]);

  const goNextRef = useRef(goNext);
  goNextRef.current = goNext;

  const goPrev = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  // Auto-switch workspace pane whenever the active tour step targets another pane.
  useEffect(() => {
    if (!open || !currentStep) return;
    if (currentStep.pane !== activePane) {
      onNavigatePane(currentStep.pane);
    }
    if (currentStep.id === "design-sketch-3d") {
      window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
      window.dispatchEvent(new CustomEvent("xray:expand-top-row", { detail: "design-tools" }));
    }
  }, [open, currentStep, activePane, onNavigatePane]);

  // Locate the exact button DOM target, highlight it with a slow-flashing outline,
  // and automatically advance to the next step when the user physically clicks (or changes) it.
  useEffect(() => {
    if (!open || !currentStep) {
      targetRef.current = null;
      setSpotlight(null);
      setTargetFound(false);
      setTargetDisabled(false);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let resizeObserver: ResizeObserver | null = null;
    let boundTarget: HTMLElement | null = null;
    let boundEvent: "click" | "change" = currentStep.advanceOnEvent ?? "click";
    let timerId = 0;
    let lastArchitectSwitchAt = 0;
    let lastDrawingStudioSwitchAt = 0;
    let paddedScrollHost: { el: HTMLElement; prevPaddingBottom: string } | null = null;

    const restoreScrollPadding = () => {
      if (paddedScrollHost) {
        paddedScrollHost.el.style.paddingBottom = paddedScrollHost.prevPaddingBottom;
        paddedScrollHost = null;
      }
    };

    const syncSpotlightRect = (el: HTMLElement) => {
      const next = measureRect(el);
      setSpotlight((prev) => (sameRect(prev, next) ? prev : next));
    };

    const scrollTargetClearOfDock = (el: HTMLElement) => {
      const dockReserve = Math.max(108, dockHeightRef.current + 28);
      const safeBottom = window.innerHeight - dockReserve;
      try {
        el.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
      } catch {
        // Ignore scrollIntoView errors in non-standard environments
      }
      const rect = el.getBoundingClientRect();
      if (rect.bottom > safeBottom) {
        const scrollHost = findScrollableAncestor(el);
        if (scrollHost) {
          if (!paddedScrollHost || paddedScrollHost.el !== scrollHost) {
            restoreScrollPadding();
            paddedScrollHost = { el: scrollHost, prevPaddingBottom: scrollHost.style.paddingBottom };
            scrollHost.style.paddingBottom = `${dockReserve + 48}px`;
          }
          scrollHost.scrollTop += Math.ceil(rect.bottom - safeBottom) + 28;
        } else {
          window.scrollBy(0, Math.ceil(rect.bottom - safeBottom) + 28);
        }
      }
    };

    // Ensure Step "design-sketch-3d" ("Click Wall to draw in 2D & live 3D") always opens Architectural
    // workspace + Drawing studio + expanded Drawing tools — even when a PDF is loaded and SketchPane
    // defaulted to Source annotations. Keep retrying cleanly on every poll tick until button[data-tool="wall"] mounts.
    const findSketchArchitectTab = (): HTMLButtonElement | null => {
      const explicit = document.querySelector<HTMLButtonElement>('button[data-sketch-tab="architect"]');
      if (explicit) return explicit;
      const first = document.querySelector<HTMLButtonElement>('nav[aria-label="Sketch workspaces"] button:first-child');
      if (first) return first;
      const candidates = document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Sketch workspaces"] button');
      for (const btn of candidates) {
        if (/architectural workspace/i.test(btn.textContent ?? "")) return btn;
      }
      return null;
    };

    const prepareStepTargets = (): boolean => {
      if (currentStep.id === "design-sketch-3d" && activePane === "sketch") {
        window.dispatchEvent(new CustomEvent("xray:expand-top-row", { detail: "design-tools" }));
        const wallBtn = findTargetElement(['button[data-tool="wall"]', '.arch-toolbar button:not(:disabled)']);
        if (!wallBtn) {
          const now = Date.now();
          window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
          const archTab = findSketchArchitectTab();
          if (archTab && archTab.getAttribute("aria-pressed") !== "true") {
            if (now - lastArchitectSwitchAt >= 150) {
              lastArchitectSwitchAt = now;
              archTab.click();
            }
            if (attempts < 12) return true;
          }
          // If Architectural workspace is mounted on another sub-tab (e.g. Sheets/3D/Materials), switch to Drawing studio.
          const drawTab =
            document.querySelector<HTMLButtonElement>('nav[aria-label="Architectural views"] button:first-child') ??
            Array.from(document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Architectural views"] button')).find(
              (btn) => /drawing studio/i.test(btn.textContent ?? ""),
            ) ??
            null;
          if (drawTab && drawTab.getAttribute("aria-pressed") !== "true") {
            if (now - lastDrawingStudioSwitchAt >= 150) {
              lastDrawingStudioSwitchAt = now;
              drawTab.click();
            }
            if (attempts < 12) return true;
          }
          // While Architectural workspace is lazy-loading right after switching tabs, wait briefly before binding fallback.
          if (lastArchitectSwitchAt > 0 && attempts < 12) {
            return true;
          }
        }
      }
      if (currentStep.id === "measure-runs-areas" && activePane === "measure") {
        window.dispatchEvent(new CustomEvent("xray:expand-top-row", { detail: "measure-tools" }));
      }
      return false;
    };

    let selectEnterKeyHandler: ((ev: KeyboardEvent) => void) | null = null;

    const handleTargetInteract = (event: Event) => {
      if (cancelled || currentStep.advanceOnTargetClick === false) return;
      const node = event.target as Node | null;
      if (node && (calloutRef.current?.contains(node) || dockRef.current?.contains(node))) return;
      // Advance directly via module store so even if clicking a button remounts Studio (e.g. '+' new project tab),
      // the tour stays open and seamlessly lands on the next step!
      advanceFromStep(currentStep.id);
    };

    const detachTarget = () => {
      if (boundTarget) {
        boundTarget.removeEventListener(boundEvent, handleTargetInteract, true);
        if (boundEvent === "change") {
          boundTarget.removeEventListener("input", handleTargetInteract, true);
        }
        if (selectEnterKeyHandler) {
          boundTarget.removeEventListener("keydown", selectEnterKeyHandler, true);
          selectEnterKeyHandler = null;
        }
        boundTarget = null;
      }
      resizeObserver?.disconnect();
      resizeObserver = null;
    };

    const bindAndMeasure = () => {
      if (cancelled) return;
      if (prepareStepTargets()) {
        return;
      }
      const found = findTargetElement(currentStep.targetSelectors);
      if (found) {
        let isDisabled = false;
        try {
          isDisabled =
            found.matches(":disabled") ||
            ((found instanceof HTMLButtonElement || found instanceof HTMLSelectElement || found instanceof HTMLInputElement) &&
              found.disabled);
        } catch {
          isDisabled =
            (found instanceof HTMLButtonElement || found instanceof HTMLSelectElement || found instanceof HTMLInputElement) &&
            found.disabled;
        }
        setTargetDisabled(isDisabled);
        if (boundTarget !== found) {
          detachTarget();
          boundTarget = found;
          boundEvent =
            currentStep.advanceOnEvent ??
            (found.tagName === "SELECT" ? "change" : "click");
          targetRef.current = found;
          scrollTargetClearOfDock(found);
          found.addEventListener(boundEvent, handleTargetInteract, true);
          if (boundEvent === "change") {
            found.addEventListener("input", handleTargetInteract, true);
            selectEnterKeyHandler = (ev: KeyboardEvent) => {
              if (ev.key === "Enter") {
                advanceFromStep(currentStep.id);
              }
            };
            found.addEventListener("keydown", selectEnterKeyHandler, true);
          }
          if (typeof ResizeObserver !== "undefined") {
            resizeObserver = new ResizeObserver(() => {
              if (!cancelled && targetRef.current) {
                syncSpotlightRect(targetRef.current);
              }
            });
            resizeObserver.observe(found);
          }
          window.requestAnimationFrame(() => {
            if (!cancelled && targetRef.current === found) {
              scrollTargetClearOfDock(found);
              syncSpotlightRect(found);
            }
          });
        }
        syncSpotlightRect(found);
        setTargetFound(true);
      } else {
        targetRef.current = null;
        setSpotlight(null);
        setTargetFound(false);
        setTargetDisabled(false);
      }
    };

    // Keep retrying while lazy-loaded panes mount after onNavigatePane, and also re-acquire if target detaches
    // or a higher-priority selector (like button[data-tool="wall"] on Step 7) mounts slightly later.
    const pollForTarget = () => {
      if (cancelled) return;
      bindAndMeasure();
      const preferredTarget = currentStep.targetSelectors[0]
        ? findTargetElement([currentStep.targetSelectors[0]])
        : null;
      const needsBetterTarget =
        !targetRef.current ||
        !targetRef.current.isConnected ||
        (attempts < 25 && !preferredTarget);
      if (needsBetterTarget) {
        attempts += 1;
        timerId = window.setTimeout(pollForTarget, attempts < 35 ? 100 : 400);
      }
    };

    pollForTarget();

    const onViewportChange = () => {
      if (targetRef.current && targetRef.current.isConnected && isElementVisible(targetRef.current)) {
        syncSpotlightRect(targetRef.current);
      }
    };

    // Track position changes even when target width/height stays constant (e.g. pane/header reflow on Step 8),
    // and keep upgrading design-sketch-3d until button[data-tool="wall"] is mounted and spotlighted.
    const positionSyncId = window.setInterval(() => {
      if (cancelled) return;
      const waitingForWall =
        currentStep.id === "design-sketch-3d" &&
        activePane === "sketch" &&
        (!targetRef.current || !targetRef.current.matches('button[data-tool="wall"]'));
      if (waitingForWall || !targetRef.current || !targetRef.current.isConnected || !isElementVisible(targetRef.current)) {
        bindAndMeasure();
        return;
      }
      syncSpotlightRect(targetRef.current);
    }, 120);

    // Observe main workspace layout reflows (e.g. Live Assistant opening/closing on the right)
    // so the spotlight ring stays pixel-locked to its target button even when horizontal flex columns shift.
    let layoutObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      layoutObserver = new ResizeObserver(onViewportChange);
      const layoutEl = document.querySelector(".studio-layout, .studio-main") ?? document.body;
      layoutObserver.observe(layoutEl);
    }

    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      window.clearInterval(positionSyncId);
      layoutObserver?.disconnect();
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      detachTarget();
      restoreScrollPadding();
    };
  }, [open, currentStep, activePane, advanceFromStep]);

  // Measure compact callout & stationary bottom dock so callout never overlaps dock or target.
  useEffect(() => {
    if (!open) return;
    if (calloutRef.current) {
      const rect = calloutRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCalloutDims({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    }
    if (dockRef.current) {
      const dr = dockRef.current.getBoundingClientRect();
      if (dr.height > 0) setDockHeight(Math.round(dr.height));
    }
    setBannerHeight(Math.round(bannerRef.current?.getBoundingClientRect().height ?? 0));
  }, [open, currentStep?.id, categoryFilter, trade, showAll, awaitingIntroPick]);

  if (!open || !currentStep || typeof document === "undefined") return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;
  // The intro banner sits just above the dock, so the callout has to clear it as well.
  const reserved = dockHeight + (awaitingIntroPick && bannerHeight ? bannerHeight + 14 : 0);
  const placement = computeCalloutPosition(spotlight, calloutDims.width, calloutDims.height, reserved);

  return createPortal(
    <div
      className="xray-tour-overlay"
      role="presentation"
      data-testid="xray-guided-tour"
      data-tour-step-id={currentStep.id}
    >
      {/* Slowly-flashing glowing outline right around the exact button to press — click passes straight through */}
      {spotlight && (
        <div
          className={`xray-tour-spotlight ${clickArmedFlash ? "is-advancing" : ""} ${spotlight.onDock ? "is-on-dock" : ""}`}
          data-testid="xray-tour-spotlight"
          aria-hidden="true"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
        />
      )}

      {/* Clean, single-line floating step pill right above/below the highlighted button (e.g. "Step 3 — Drag your plans in here") */}
      <aside
        ref={calloutRef}
        role="dialog"
        aria-modal="false"
        aria-label={`Step ${stepIndex + 1} of ${steps.length}: ${currentStep.title}`}
        className={`xray-tour-callout is-${placement.side} ${placement.isMobile ? "is-mobile" : ""}`}
        data-testid="xray-tour-callout"
        style={
          placement.isMobile
            ? { bottom: `${reserved + 12}px` }
            : { top: placement.top, left: placement.left }
        }
      >
        <span className={`xray-tour-step-pill ${clickArmedFlash ? "is-advancing" : ""}`}>
          {clickArmedFlash ? `Step ${stepIndex + 1} ✓` : `Step ${stepIndex + 1}`}
        </span>
        <span className="xray-tour-callout-line">
          {targetDisabled ? `${currentStep.title} (press Next below)` : currentStep.actionHint}
        </span>
        {currentStep.videoId && onPlayStageVideo && (
          <button
            type="button"
            className="xray-tour-video-chip"
            data-tour-play-video={currentStep.videoId}
            title="Play walkthrough video in Live Assistant chat"
            onClick={() => {
              onPlayStageVideo(currentStep.videoId!, currentStep);
              window.setTimeout(() => {
                if (targetRef.current) setSpotlight(measureRect(targetRef.current));
              }, 120);
              window.setTimeout(() => {
                if (targetRef.current) setSpotlight(measureRect(targetRef.current));
              }, 360);
            }}
          >
            <PlayCircle size={13} aria-hidden="true" />
            <span>Video</span>
          </button>
        )}
      </aside>

      {/* Stationary bottom dock: Stages, Trade filter, Back/Next & Exit tour (Press ESC) — stays still & never overlaps top buttons */}
      {awaitingIntroPick && (
        <div
          ref={bannerRef}
          className="xray-tour-dock-intro-banner"
          data-testid="xray-tour-dock-intro-banner"
          role="status"
          style={{ bottom: `${dockHeight + 18}px` }}
        >
          <span>Pick your trade or stage below to start that demo — or press Next for Step 1</span>
        </div>
      )}
      <div
        ref={dockRef}
        className={`xray-tour-bottom-dock ${awaitingIntroPick ? "is-intro-flash" : ""}`}
        data-testid="xray-tour-bottom-dock"
        data-intro-flash={awaitingIntroPick ? "true" : "false"}
        role="region"
        aria-label="Guided tour stages and exit controls"
      >
        <div className="xray-tour-dock-left">
          <span className="xray-tour-badge">Guided Tour</span>
          <span className="xray-tour-dock-counter">
            {stepIndex + 1} / {steps.length}
          </span>
          {onTradeChange && (
            <label className={`xray-tour-dock-trade ${awaitingIntroPick ? "is-pick-flash" : ""}`}>
              <span className="sr-only">Filter tour by industry or trade</span>
              <select
                aria-label="Filter tour by industry or trade"
                value={trade}
                onChange={(e) => {
                  setAwaitingIntroPick(false);
                  onTradeChange(e.target.value as TradeId);
                }}
              >
                {TRADE_DEFINITIONS.map((def) => (
                  <option key={def.id} value={def.id}>
                    {def.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className={`xray-tour-dock-toggle ${showAll ? "is-active" : ""}`}
            aria-pressed={showAll}
            onClick={() => {
              setAwaitingIntroPick(false);
              setShowAll((v) => !v);
            }}
          >
            {showAll ? "Filtered" : "All steps"}
          </button>
        </div>

        {/* Stationary stage selector pills — stays put at the bottom while button highlights jump to each step */}
        <nav
          className={`xray-tour-dock-stages ${awaitingIntroPick ? "is-pick-flash" : ""}`}
          aria-label="Tour stages"
        >
          {categories.map((cat) => {
            const active = currentStep.category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`xray-tour-dock-stage-btn ${active ? "is-active" : ""}`}
                aria-current={active ? "step" : undefined}
                onClick={() => {
                  setAwaitingIntroPick(false);
                  const idx = steps.findIndex((s) => s.category === cat.id);
                  if (idx >= 0) {
                    setStepIndex(idx);
                  } else {
                    setCategoryFilter("all");
                    const fallbackIdx = getTourStepsForTrade(trade, { showAll }).findIndex(
                      (s) => s.category === cat.id,
                    );
                    if (fallbackIdx >= 0) setStepIndex(fallbackIdx);
                  }
                }}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </nav>

        <div className="xray-tour-dock-right">
          <button
            type="button"
            className="xray-tour-dock-nav-btn"
            disabled={isFirst}
            onClick={goPrev}
            aria-label="Previous tour step"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back</span>
          </button>
          <button
            type="button"
            className="xray-tour-dock-nav-btn is-primary"
            data-tour-next="true"
            onClick={goNext}
          >
            <span>{isLast ? "Done" : "Next"}</span>
            {isLast ? <Check size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="xray-tour-esc-btn"
            data-tour-escape="true"
            onClick={onClose}
            aria-label="Exit guided tour (Press ESC)"
          >
            <X size={15} aria-hidden="true" />
            <span>Exit {TOUR_ESC_LABEL}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
