import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, PlayCircle, X } from "lucide-react";
import { LoopletMark } from "../LoopletMark";
import type { Pane } from "../store";
import {
  TRADE_DEFINITIONS,
  formatTradeLabel,
  type TradeId,
} from "../industries/tradeFilter";
import {
  getTourCategoriesForTrade,
  getTourStepsForTrade,
  type TourCategoryId,
  type XRayTourStep,
} from "./tourSteps";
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
}

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  const style = window.getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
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

function measureRect(el: HTMLElement, padding = 6): SpotlightRect {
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
  };
}

function computeCardPosition(
  spotlight: SpotlightRect | null,
  cardWidth: number,
  cardHeight: number,
): { top: number; left: number; isMobileSheet: boolean; sheetTop: boolean } {
  const vw = typeof window === "undefined" ? 1280 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  if (vw <= 640) {
    const targetLowerHalf = spotlight ? spotlight.top + spotlight.height / 2 > vh / 2 : false;
    return { top: 0, left: 0, isMobileSheet: true, sheetTop: targetLowerHalf };
  }

  const margin = 16;
  const w = Math.min(cardWidth, vw - margin * 2);
  const h = Math.min(cardHeight, vh - margin * 2);

  if (!spotlight) {
    return {
      top: Math.max(margin, Math.round((vh - h) / 2)),
      left: Math.max(margin, Math.round((vw - w) / 2)),
      isMobileSheet: false,
      sheetTop: false,
    };
  }

  // Prefer below target, else above, else right/left, clamped inside viewport.
  const spaceBelow = vh - (spotlight.top + spotlight.height + margin);
  const spaceAbove = spotlight.top - margin;
  let top: number;
  if (spaceBelow >= h + 12) {
    top = spotlight.top + spotlight.height + 12;
  } else if (spaceAbove >= h + 12) {
    top = spotlight.top - h - 12;
  } else {
    top = Math.max(margin, Math.min(vh - h - margin, spotlight.top));
  }

  let left = spotlight.left;
  if (left + w > vw - margin) {
    left = vw - w - margin;
  }
  if (left < margin) {
    left = margin;
  }

  // If the card still overlaps the spotlight horizontally & vertically, try placing it beside the spotlight.
  const overlapsY = top < spotlight.top + spotlight.height && top + h > spotlight.top;
  const overlapsX = left < spotlight.left + spotlight.width && left + w > spotlight.left;
  if (overlapsX && overlapsY) {
    const spaceRight = vw - (spotlight.left + spotlight.width + margin);
    const spaceLeft = spotlight.left - margin;
    if (spaceRight >= w + 12) {
      left = spotlight.left + spotlight.width + 12;
    } else if (spaceLeft >= w + 12) {
      left = spotlight.left - w - 12;
    }
  }

  return {
    top: Math.max(margin, Math.min(vh - h - margin, Math.round(top))),
    left: Math.max(margin, Math.min(vw - w - margin, Math.round(left))),
    isMobileSheet: false,
    sheetTop: false,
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
  initialCategory = "all",
  initialShowAll = false,
}: XRayGuidedTourProps) {
  const [categoryFilter, setCategoryFilter] = useState<TourCategoryId | "all">(initialCategory);
  const [showAll, setShowAll] = useState<boolean>(initialShowAll);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [targetFound, setTargetFound] = useState<boolean>(false);
  const [clickArmedFlash, setClickArmedFlash] = useState<boolean>(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const [cardDims, setCardDims] = useState<{ width: number; height: number }>({ width: 410, height: 340 });

  const categories = useMemo(
    () => getTourCategoriesForTrade(trade, showAll),
    [trade, showAll],
  );

  const steps = useMemo(
    () => getTourStepsForTrade(trade, { category: categoryFilter, showAll }),
    [trade, categoryFilter, showAll],
  );

  const currentStep = steps[stepIndex] ?? steps[0] ?? null;

  // Reset step index when tour opens or trade/category changes cleanly.
  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
  }, [open, trade, categoryFilter, showAll]);

  useEffect(() => {
    if (!open) return;
    setCategoryFilter(initialCategory);
  }, [open, initialCategory]);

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

  const goPrev = useCallback(() => {
    setStepIndex((idx) => Math.max(0, idx - 1));
  }, []);

  // Auto-switch workspace pane whenever the active tour step targets another pane.
  useEffect(() => {
    if (!open || !currentStep) return;
    if (currentStep.pane !== activePane) {
      onNavigatePane(currentStep.pane);
    }
  }, [open, currentStep, activePane, onNavigatePane]);

  // Locate target DOM element, scroll it into view, measure spotlight, and wire Highlight -> Click -> Next.
  useEffect(() => {
    if (!open || !currentStep) {
      targetRef.current = null;
      setSpotlight(null);
      setTargetFound(false);
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let resizeObserver: ResizeObserver | null = null;
    let boundTarget: HTMLElement | null = null;
    let rafId = 0;

    const handleTargetClick = (event: MouseEvent) => {
      if (cancelled || currentStep.advanceOnTargetClick === false) return;
      const clicked = event.target as Node | null;
      if (clicked && cardRef.current?.contains(clicked)) return;
      setClickArmedFlash(true);
      window.setTimeout(() => {
        if (!cancelled) {
          setClickArmedFlash(false);
          goNext();
        }
      }, 140);
    };

    const bindAndMeasure = () => {
      if (cancelled) return;
      const found = findTargetElement(currentStep.targetSelectors);
      if (found) {
        if (boundTarget !== found) {
          if (boundTarget) {
            boundTarget.removeEventListener("click", handleTargetClick, true);
          }
          resizeObserver?.disconnect();
          boundTarget = found;
          targetRef.current = found;
          try {
            found.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
          } catch {
            // Ignore scrollIntoView errors in non-standard environments
          }
          found.addEventListener("click", handleTargetClick, true);
          if (typeof ResizeObserver !== "undefined") {
            resizeObserver = new ResizeObserver(() => {
              if (!cancelled && targetRef.current) {
                setSpotlight(measureRect(targetRef.current));
              }
            });
            resizeObserver.observe(found);
          }
        }
        setSpotlight(measureRect(found));
        setTargetFound(true);
      } else {
        targetRef.current = null;
        setSpotlight(null);
        setTargetFound(false);
      }
    };

    // Keep retrying while lazy-loaded panes mount after onNavigatePane.
    const pollForTarget = () => {
      if (cancelled) return;
      bindAndMeasure();
      if (!targetRef.current) {
        attempts += 1;
        rafId = window.setTimeout(pollForTarget, attempts < 35 ? 100 : 400);
      }
    };

    pollForTarget();

    const onViewportChange = () => {
      if (targetRef.current) {
        setSpotlight(measureRect(targetRef.current));
      }
    };

    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);

    return () => {
      cancelled = true;
      window.clearTimeout(rafId);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      resizeObserver?.disconnect();
      if (boundTarget) {
        boundTarget.removeEventListener("click", handleTargetClick, true);
      }
    };
  }, [open, currentStep, activePane, goNext]);

  // Measure the card dimensions so placement stays inside viewport bounds.
  useEffect(() => {
    if (!open || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardDims({ width: Math.round(rect.width), height: Math.round(rect.height) });
    }
  }, [open, currentStep?.id, categoryFilter, trade]);

  if (!open || !currentStep || typeof document === "undefined") return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;
  const placement = computeCardPosition(spotlight, cardDims.width, cardDims.height);
  const currentCategory = categories.find((c) => c.id === currentStep.category);

  return createPortal(
    <div
      className="xray-tour-overlay"
      role="presentation"
      data-testid="xray-guided-tour"
      data-tour-step-id={currentStep.id}
    >
      {/* Top exit bar with prominent (Press ESC) button; shifts to bottom when a header button is spotlighted so it never overlaps */}
      <div className={`xray-tour-top-bar ${spotlight && spotlight.top < 110 ? "is-bottom" : ""}`}>
        <div className="xray-tour-top-meta">
          <span className="xray-tour-badge">Guided Tour</span>
          <span className="xray-tour-trade-chip">
            {showAll ? "All trades (showing all)" : formatTradeLabel(trade)}
          </span>
          {currentCategory && (
            <span className="xray-tour-category-chip">{currentCategory.label}</span>
          )}
        </div>
        <button
          type="button"
          className="xray-tour-esc-btn"
          data-tour-escape="true"
          onClick={onClose}
          aria-label="Exit guided tour (Press ESC)"
        >
          <X size={15} aria-hidden="true" />
          <span>Exit tour {TOUR_ESC_LABEL}</span>
        </button>
      </div>

      {/* Backdrop or spotlight hole */}
      {spotlight ? (
        <div
          className={`xray-tour-spotlight ${clickArmedFlash ? "is-advancing" : ""}`}
          data-testid="xray-tour-spotlight"
          aria-hidden="true"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
        >
          <span
            className={`xray-tour-spotlight-badge ${spotlight.top < 78 ? "is-below" : ""}`}
          >
            {clickArmedFlash
              ? "Opening next step..."
              : currentStep.advanceOnTargetClick !== false
                ? "Click this control"
                : "Look here"}
          </span>
        </div>
      ) : (
        <div className="xray-tour-backdrop" aria-hidden="true" />
      )}

      {/* Guided tour card */}
      <section
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={`Guided tour step ${stepIndex + 1} of ${steps.length}: ${currentStep.title}`}
        className={`xray-tour-card ${
          placement.isMobileSheet
            ? placement.sheetTop
              ? "is-sheet-top"
              : "is-sheet-bottom"
            : ""
        }`}
        style={
          placement.isMobileSheet
            ? undefined
            : { top: placement.top, left: placement.left }
        }
      >
        {/* Card header with Looplet mark, step counter, and top (Press ESC) button */}
        <header className="xray-tour-card-header">
          <div className="xray-tour-mark-wrap" aria-hidden="true">
            <LoopletMark size={26} spinning />
          </div>
          <div className="xray-tour-heading">
            <p className="xray-tour-progress">
              Step {stepIndex + 1} / {steps.length}
              {currentCategory ? ` · ${currentCategory.shortLabel}` : ""}
            </p>
            <h2>{currentStep.title}</h2>
          </div>
          <button
            type="button"
            className="xray-tour-card-close"
            data-tour-card-escape="true"
            onClick={onClose}
            aria-label="Close guided tour (Press ESC)"
            title="Close guided tour (Press ESC)"
          >
            <span className="xray-tour-esc-hint">{TOUR_ESC_LABEL}</span>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        {/* Trade selector + Show all toggle right inside the tour */}
        <div className="xray-tour-controls-row">
          {onTradeChange && (
            <label className="xray-tour-trade-select">
              <span className="sr-only">Filter tour by industry or trade</span>
              <select
                aria-label="Filter tour by industry or trade"
                value={trade}
                onChange={(e) => onTradeChange(e.target.value as TradeId)}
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
            className={`xray-tour-show-all-btn ${showAll ? "is-active" : ""}`}
            aria-pressed={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? "Filtered view" : "Show all"}
          </button>
        </div>

        {/* Chronological stage pills (clicking a stage jumps to it and optionally plays its video) */}
        <nav className="xray-tour-stages" aria-label="Tour stages">
          {categories.map((cat) => {
            const active = currentStep.category === cat.id;
            return (
              <div key={cat.id} className={`xray-tour-stage-item ${active ? "is-active" : ""}`}>
                <button
                  type="button"
                  className="xray-tour-stage-btn"
                  aria-current={active ? "step" : undefined}
                  onClick={() => {
                    const idx = steps.findIndex((s) => s.category === cat.id);
                    if (idx >= 0) setStepIndex(idx);
                    else {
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
                {cat.videoId && onPlayStageVideo && (
                  <button
                    type="button"
                    className="xray-tour-stage-video-btn"
                    title={`Watch ${cat.shortLabel} walkthrough video in Live Assistant`}
                    aria-label={`Watch ${cat.shortLabel} walkthrough video`}
                    onClick={() => {
                      onPlayStageVideo(cat.videoId!, currentStep);
                      onClose();
                    }}
                  >
                    <PlayCircle size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </nav>

        {/* Plain-English instruction & Highlight -> Click -> Next cue */}
        <div className="xray-tour-body">
          <p className="xray-tour-instruction">{currentStep.instruction}</p>
          <p className="xray-tour-action-hint">
            <span className={`xray-tour-target-dot ${targetFound ? "is-live" : ""}`} aria-hidden="true" />
            <span>
              {targetFound && currentStep.advanceOnTargetClick !== false
                ? `Highlight → Click → Next: ${currentStep.actionHint}`
                : currentStep.actionHint}
            </span>
          </p>
        </div>

        {/* Stage walkthrough video action */}
        {currentStep.videoId && onPlayStageVideo && (
          <div className="xray-tour-video-cta">
            <button
              type="button"
              className="xray-tour-watch-video-btn"
              data-tour-play-video={currentStep.videoId}
              onClick={() => {
                onPlayStageVideo(currentStep.videoId!, currentStep);
                onClose();
              }}
            >
              <PlayCircle size={16} aria-hidden="true" />
              <span>{currentStep.videoLabel ?? "Watch walkthrough video in Live Assistant"}</span>
            </button>
          </div>
        )}

        {/* Footer navigation */}
        <footer className="xray-tour-footer">
          <button
            type="button"
            className="xray-tour-btn xray-tour-btn-ghost"
            onClick={onClose}
          >
            Skip tour
          </button>
          <div className="xray-tour-nav-group">
            <button
              type="button"
              className="xray-tour-btn xray-tour-btn-secondary"
              disabled={isFirst}
              onClick={goPrev}
              aria-label="Previous tour step"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back</span>
            </button>
            <button
              type="button"
              className="xray-tour-btn xray-tour-btn-primary"
              data-tour-next="true"
              onClick={goNext}
            >
              <span>{isLast ? "Done" : "Next"}</span>
              {isLast ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <ArrowRight size={14} aria-hidden="true" />
              )}
            </button>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
