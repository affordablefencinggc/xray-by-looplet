import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A result table that scrolls sideways inside its column. While columns are hidden to the right it says so, in words and with
 * an edge shadow, so a table that stops at "Within maximum" is not mistaken for a complete one. The cue goes away once the
 * last column has been scrolled into view, and it is not shown at all when the table fits.
 */
export function ScrollTable({ children }: { children: ReactNode }) {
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
    <div ref={ref} className="industry-table-wrap" data-more-columns={more ? "right" : undefined} tabIndex={0} role="region" aria-label="Scrollable table">{children}</div>
    {more && <p className="industry-scroll-hint" data-scroll-hint role="note">More columns to the right. Scroll sideways to see them.</p>}
  </>;
}
