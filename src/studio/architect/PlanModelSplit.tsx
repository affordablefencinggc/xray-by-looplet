import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SizeHandle } from '../SheetsResize';
import { clampSize, type SizeBounds } from '../sheetsLayout';

const KEY = 'xray:plan-model-split:v1';
const HEIGHT_KEY = 'xray:arch-canvases-height:v1';
const ARCH_HEIGHT_BOUNDS: SizeBounds = { min: 280, max: 1400, fallback: 560, step: 24, bigStep: 96 };

export function clampPlanSplit(value: number) { return Number.isFinite(value) ? Math.min(75, Math.max(25, value)) : 52; }

export function PlanModelSplit({ plan, model }: { plan: ReactNode; model: ReactNode }) {
  const [split, setSplit] = useState(52);
  const [height, setHeight] = useState<number | null>(null);
  const [measuredHeight, setMeasuredHeight] = useState(ARCH_HEIGHT_BOUNDS.fallback);
  const canvasesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved !== null) setSplit(clampPlanSplit(Number(saved)));
      const savedHeight = localStorage.getItem(HEIGHT_KEY);
      if (savedHeight !== null) setHeight(clampSize(Number(savedHeight), ARCH_HEIGHT_BOUNDS));
    } catch { /* session layout remains usable */ }
  }, []);
  useEffect(() => {
    const node = canvasesRef.current;
    if (!node) return;
    const sync = () => {
      const h = Math.round(node.getBoundingClientRect().height);
      if (h >= ARCH_HEIGHT_BOUNDS.min) setMeasuredHeight(clampSize(h, ARCH_HEIGHT_BOUNDS));
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  function update(value: number) {
    const next = clampPlanSplit(value); setSplit(next);
    try { localStorage.setItem(KEY, String(next)); } catch { /* session layout remains usable */ }
  }
  function updateHeight(value: number) {
    const next = clampSize(value, ARCH_HEIGHT_BOUNDS);
    setHeight(next);
    try { localStorage.setItem(HEIGHT_KEY, String(next)); } catch { /* session layout remains usable */ }
  }
  return <div className="arch-canvases-shell" data-testid="resizable-arch-canvases" style={height !== null ? { '--arch-canvases-height': `${height}px` } as CSSProperties : undefined}>
    <div ref={canvasesRef} className={`arch-canvases ${model ? 'with-three' : ''}`} style={{ '--plan-split': `${split}fr`, '--model-split': `${100 - split}fr` } as CSSProperties}>
      {plan}
      {model && <><div className="arch-view-divider" role="separator" aria-label="Resize plan and 3D view" aria-orientation="vertical" aria-valuemin={25} aria-valuemax={75} aria-valuenow={split} tabIndex={0}
        onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) return; const box = event.currentTarget.parentElement!.getBoundingClientRect(); update((event.clientX - box.left) / box.width * 100); }}
        onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) { event.preventDefault(); update(event.key === 'Home' ? 52 : split + (event.key === 'ArrowLeft' ? -2 : 2)); } }}
        title="Drag left or right to resize. Arrow keys adjust; Home resets." />{model}</>}
    </div>
    <SizeHandle
      label="Resize the design canvas"
      value={height ?? measuredHeight}
      bounds={ARCH_HEIGHT_BOUNDS}
      maxLabel="largest size"
      onChange={updateHeight}
    />
  </div>;
}
