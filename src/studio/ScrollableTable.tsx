import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A table that scrolls sideways inside its column. While columns are hidden to the right it says so, in words and with an edge
 * shadow, so a table that stops part-way is not mistaken for a complete one. The cue goes away once the last column has been
 * scrolled into view, and it is not shown at all when the table fits. The wrapper stays keyboard focusable and labelled.
 */
export function ScrollableTable({ wrapClass, hintClass, label, children }: { wrapClass: string; hintClass: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setMore(el.scrollWidth > el.clientWidth + 1 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    const table = el.querySelector("table");
    if (table) observer?.observe(table);
    return () => { el.removeEventListener("scroll", measure); observer?.disconnect(); };
  }, [children]);
  return <>
    <div ref={ref} className={wrapClass} data-more-columns={more ? "right" : undefined} tabIndex={0} role="region" aria-label={label}>{children}</div>
    {more && <p className={hintClass} data-scroll-hint role="note">More columns to the right. Scroll sideways to see them.</p>}
  </>;
}
