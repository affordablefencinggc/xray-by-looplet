import { useRef, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { DEFAULT_LAYOUT, LIST_BOUNDS, PLAN_BOUNDS, clampSize, getSheetsLayout, setSheetsLayout, sizeForKey, subscribeSheetsLayout, type SizeBounds } from "./sheetsLayout";
import "./sheetsLayout.css";

export function useSheetsLayout() {
  return useSyncExternalStore(subscribeSheetsLayout, getSheetsLayout, () => DEFAULT_LAYOUT);
}

/** A bar under a box that makes the box taller or shorter: drag it, or focus it and use the arrow keys. Double-click puts the size back. */
export function SizeHandle({ label, value, bounds, onChange }: { label: string; value: number; bounds: SizeBounds; onChange: (size: number) => void }) {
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
    <span className="size-handle-hint">Drag to resize</span>
  </div>;
}

/** The plan preview with a handle under it. The plan always re-fits the box, so a taller box shows a larger plan. */
export function ResizablePlan({ children }: { children: ReactNode }) {
  const { planHeight } = useSheetsLayout();
  return <div className="sheets-plan-box" style={{ ["--sheets-plan-height" as string]: `${planHeight}px` }}>
    {children}
    <SizeHandle label="Resize the plan" value={planHeight} bounds={PLAN_BOUNDS} onChange={size => setSheetsLayout({ planHeight: size })} />
  </div>;
}

/** The handle that goes under the sheet list. */
export function SheetListHandle() {
  const { listHeight } = useSheetsLayout();
  return <SizeHandle label="Resize the sheet list" value={listHeight} bounds={LIST_BOUNDS} onChange={size => setSheetsLayout({ listHeight: size })} />;
}
