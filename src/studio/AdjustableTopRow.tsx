import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useStudio } from "./store";
import { resolveCollapsed, topRowStorageKey } from "./topRowPersistence";
import "./adjustableTopRow.css";

/** Shared chrome for top menus. Keep content mounted while its row is collapsed. */
export function AdjustableTopRow({ id, label, minHeight, compact = false, defaultCollapsed = false, contains, children }: {
  id: string; label: string; minHeight: number; compact?: boolean; defaultCollapsed?: boolean; /** What is inside, shown on the collapsed bar so a hidden control is not mistaken for a missing one. */ contains?: string; children: ReactNode;
}) {
  const projectId = useStudio(state => state.job.id);
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const expandedMinimum = minHeight;
  const key = topRowStorageKey(projectId, id);
  useEffect(() => {
    let nextCollapsed = defaultCollapsed;
    let nextHeight: number | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      nextCollapsed = resolveCollapsed(saved, defaultCollapsed);
      if (typeof saved?.height === "number" && Number.isFinite(saved.height)) {
        // Remove the former arrow gutter once, retaining the user's resize above it.
        nextHeight = Math.max(expandedMinimum, Math.min(240, saved.height - (compact && !saved.compact ? 18 : 0)));
      }
    } catch { /* Invalid or unavailable storage uses the natural row size. */ }
    setCollapsed(nextCollapsed);
    setHeight(nextHeight);
    setHydratedKey(key);
  // defaultCollapsed is only the starting point when nothing is saved; a later change to it does not re-read the saved layout.
  }, [key, expandedMinimum, compact]);
  useEffect(() => {
    if (hydratedKey !== key) return;
    try { localStorage.setItem(key, JSON.stringify({ collapsed, height, compact })); } catch { /* Storage unavailable. */ }
  }, [key, collapsed, height, hydratedKey, compact]);
  useEffect(() => {
    const expand = (event: Event) => { if ((event as CustomEvent).detail === id) setCollapsed(false); };
    window.addEventListener("xray:expand-top-row", expand);
    return () => window.removeEventListener("xray:expand-top-row", expand);
  }, [id]);
  const resize = (value: number) => {
    setCollapsed(false);
    setHeight(Math.max(expandedMinimum, Math.min(240, value)));
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  // A project switch renders the default row until its own saved value is read.
  // This prevents one frame of Project A's collapsed/height state appearing in Project B.
  const projectStateReady = hydratedKey === key;
  const visibleCollapsed = projectStateReady && collapsed;
  const visibleHeight = projectStateReady ? height : null;
  return <div ref={row} className="adjustable-top-row" data-top-row={id} data-collapsed={visibleCollapsed} data-compact={compact}
    style={{ height: visibleCollapsed ? 28 : "auto", minHeight: visibleCollapsed ? 28 : "max-content" }}>
    <div id={`top-row-${id}`} className="adjustable-top-content" hidden={visibleCollapsed}
      style={{ minHeight: visibleCollapsed ? undefined : Math.max(expandedMinimum, visibleHeight ?? 0) }}>{children}</div>
    {visibleCollapsed ? <button type="button" className="top-row-expand" aria-label={`Expand ${label.toLowerCase()}`}
      aria-expanded={false} aria-controls={`top-row-${id}`} aria-description={contains ? `Holds ${contains}` : undefined} onClick={() => setCollapsed(false)}>
      <span className="top-row-caption">{label}{contains ? <span className="top-row-contains" data-testid="top-row-contains"> · {contains}</span> : null}</span><ChevronDown className="top-row-chevron" size={12} />
    </button> : <button type="button" className="top-row-toggle" aria-label={`Collapse ${label.toLowerCase()}`}
      aria-expanded={true} aria-controls={`top-row-${id}`} title={`Collapse ${label.toLowerCase()}`}
      onClick={() => setCollapsed(true)}><ChevronUp size={12} /></button>}
    {!visibleCollapsed && <div role="separator" tabIndex={0} className="top-row-resizer" aria-label={`Resize ${label.toLowerCase()}`}
      aria-orientation="horizontal" aria-valuemin={expandedMinimum} aria-valuemax={240} aria-valuenow={visibleHeight ?? expandedMinimum}
      title="Drag to resize · arrow keys adjust · double-click resets"
      onDoubleClick={() => setHeight(null)}
      onKeyDown={event => {
        if (!["ArrowUp", "ArrowDown", "Home"].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.key === "Home") setHeight(null);
        else resize((row.current?.getBoundingClientRect().height ?? expandedMinimum) + (event.key === "ArrowDown" ? 8 : -8));
      }}
      onPointerDown={event => {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current = { y: event.clientY, height: row.current?.getBoundingClientRect().height ?? expandedMinimum };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId)) resize(drag.current.height + event.clientY - drag.current.y);
      }}
      onPointerUp={end} onPointerCancel={end} />}
  </div>;
}
