/**
 * The studio page itself never scrolls: the main content panel does. So when nothing has focus,
 * PageUp, PageDown, Home and End reach the document and move nothing. This sends those four keys
 * to the main panel in that case, and only in that case: a focused field, button, list or canvas
 * keeps its own keys, a held modifier is left alone, and an event someone already handled is not
 * touched.
 */
type Box = { scrollTop: number; clientHeight: number; scrollHeight: number };
type KeyEventLike = { key: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; defaultPrevented: boolean; preventDefault: () => void };
type DocumentLike = { body: unknown; activeElement: unknown; addEventListener: (type: "keydown", listener: (event: KeyEventLike) => void) => void; removeEventListener: (type: "keydown", listener: (event: KeyEventLike) => void) => void };

/** The scrollTop a page key should move the panel to, kept inside its bounds; null for any other key. */
export function pageKeyScrollTop(key: string, box: Box): number | null {
  const max = Math.max(0, box.scrollHeight - box.clientHeight);
  // A screen less a tenth, so the line that was at the bottom is still in view at the top.
  const step = Math.round(box.clientHeight * 0.9);
  const next = key === "PageDown" ? box.scrollTop + step : key === "PageUp" ? box.scrollTop - step : key === "Home" ? 0 : key === "End" ? max : null;
  return next === null ? null : Math.min(max, Math.max(0, next));
}

/** Installs the handler and returns a function that removes it. */
export function installPageKeyScroll(doc: DocumentLike, findPanel: () => Box | null): () => void {
  const listener = (event: KeyEventLike) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (doc.activeElement !== null && doc.activeElement !== doc.body) return;
    const panel = findPanel();
    if (!panel) return;
    const top = pageKeyScrollTop(event.key, panel);
    if (top === null) return;
    event.preventDefault();
    panel.scrollTop = top;
  };
  doc.addEventListener("keydown", listener);
  return () => doc.removeEventListener("keydown", listener);
}
