import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { DEFAULT_LAYOUT, LIST_BOUNDS, PLAN_BOUNDS, clampSize, effectivePlanHeight, getSheetsLayout, limitHint, planBarBounds, setSheetsLayout, sizeForKey, subscribeSheetsLayout, usablePlanBoxHeight, type SizeBounds } from "./sheetsLayout";
import "./sheetsLayout.css";

export function useSheetsLayout() {
  return useSyncExternalStore(subscribeSheetsLayout, getSheetsLayout, () => DEFAULT_LAYOUT);
}

/** A bar under a box that makes the box taller or shorter: drag it, or focus it and use the arrow keys. Double-click puts the size back. */
export function SizeHandle({ label, value, bounds, onChange, maxLabel = "largest size" }: { label: string; value: number; bounds: SizeBounds; onChange: (size: number) => void; maxLabel?: string }) {
  const limit = limitHint(value, bounds, maxLabel);
  const drag = useRef<{ startY: number; startSize: number } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    drag.current = { startY: event.clientY, startSize: value };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.dragging = "true";
    event.preventDefault();
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onChange(clampSize(drag.current.startSize + event.clientY - drag.current.startY, bounds));
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = sizeForKey(value, event.key, event.shiftKey, bounds);
    if (next === null) return;
    event.preventDefault();
    onChange(next);
  };
  return <div className="size-handle" role="separator" aria-orientation="horizontal" aria-label={label} aria-valuemin={bounds.min} aria-valuemax={bounds.max} aria-valuenow={value}
    tabIndex={0} title="Drag to resize. Arrow keys also work. Double-click to reset." data-size-handle
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end} onKeyDown={onKeyDown} onDoubleClick={() => onChange(bounds.fallback)}>
    <span className="size-handle-grip" aria-hidden="true" />
    <span className="size-handle-hint" data-limit={limit ?? undefined}>{limit ? `Drag to resize · ${limit}` : "Drag to resize"}</span>
  </div>;
}

/**
 * The plan preview with a handle under it. The plan always re-fits the box, width first, so a box taller than the plan can use only adds
 * blank space: the bar stops there, and a larger saved size is kept but not applied (a wider window uses it again).
 */
export function ResizablePlan({ children }: { children: ReactNode }) {
  const { planHeight } = useSheetsLayout();
  const boxRef = useRef<HTMLDivElement>(null);
  const [usable, setUsable] = useState<number>(PLAN_BOUNDS.max);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const viewport = box.querySelector<HTMLElement>(".document-preview-viewport");
      const image = box.querySelector<HTMLElement>("img.document-source-page");
      const caption = box.querySelector<HTMLElement>(".document-preview-caption");
      // The preview sets the plan's exact width and height in px (whatever the box height), so the shape is read from those, not from the
      // rounded layout size, which shifts by a pixel with the box and would make the limit flicker.
      const width = image ? Number.parseFloat(image.style.width) : Number.NaN, height = image ? Number.parseFloat(image.style.height) : Number.NaN;
      const ready = viewport && width > 0 && height > 0;
      setUsable(usablePlanBoxHeight(ready ? { viewportWidth: viewport.clientWidth, aspect: width / height, captionHeight: caption?.offsetHeight ?? 0 } : null));
    };
    measure();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    resize?.observe(box);
    const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(measure);
    mutations?.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "src"] });
    return () => { resize?.disconnect(); mutations?.disconnect(); };
  }, []);
  const bounds = planBarBounds(usable);
  const height = effectivePlanHeight(planHeight, usable);
  return <div ref={boxRef} className="sheets-plan-box" style={{ ["--sheets-plan-height" as string]: height + "px" }}>
    {children}
    <SizeHandle label="Resize the plan" value={height} bounds={bounds} maxLabel="largest the plan can use" onChange={size => setSheetsLayout({ planHeight: size })} />
  </div>;
}

/** The handle that goes under the sheet list. */
export function SheetListHandle() {
  const { listHeight } = useSheetsLayout();
  return <SizeHandle label="Resize the sheet list" value={listHeight} bounds={LIST_BOUNDS} onChange={size => setSheetsLayout({ listHeight: size })} />;
}

const MEASURE_PLAN_HEIGHT_KEY = "xray:measure-plan-height:v1";
export const MEASURE_PLAN_BOUNDS: SizeBounds = { min: 240, max: 1600, fallback: 560, step: 24, bigStep: 96 };

/** Takeoff > Measure central drawing box with a full-width draggable bottom edge. */
export function ResizableMeasurePlan({ children }: { children: ReactNode }) {
  const [height, setHeight] = useState<number>(MEASURE_PLAN_BOUNDS.fallback);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(MEASURE_PLAN_HEIGHT_KEY);
      if (saved !== null) setHeight(clampSize(Number(saved), MEASURE_PLAN_BOUNDS));
    } catch { /* session layout remains usable */ }
  }, []);
  function updateHeight(next: number) {
    const clamped = clampSize(next, MEASURE_PLAN_BOUNDS);
    setHeight(clamped);
    try { localStorage.setItem(MEASURE_PLAN_HEIGHT_KEY, String(clamped)); } catch { /* session layout remains usable */ }
  }
  return (
    <div
      className="measure-plan-box"
      data-testid="resizable-measure-plan"
      style={{ ["--measure-plan-height" as string]: `${height}px` }}
    >
      {children}
      <SizeHandle
        label="Resize the measurement plan"
        value={height}
        bounds={MEASURE_PLAN_BOUNDS}
        maxLabel="largest size"
        onChange={updateHeight}
      />
    </div>
  );
}
