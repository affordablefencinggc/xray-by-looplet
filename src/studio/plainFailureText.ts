/**
 * #255: a library name, an exception class, a file path or a code fragment never reaches a screen or an
 * assistant tool row. Anything carrying one of those is replaced by the caller's plain words; anything that
 * carries none is kept, so a refusal that was already written for a person still reads as it was written.
 */
const RAW_FAILURE_MARKERS =
  /pdfium|pypdfium2|python|\b[A-Za-z]*error\b|\b[A-Za-z]*exception\b|traceback|site-packages|node_modules|\.(py|ts|tsx|mjs|js|wasm|json)\b|[{}]|https?:\/\/|[A-Za-z]:\\/i;

/** What the 3D trace says when the reason cannot be shown in plain words. */
export const PLAN_TRACE_UNAVAILABLE_TEXT =
  "This PDF can't be traced automatically, and no model was made. Measure it in Takeoff instead, or choose one plan sheet in Source page.";

/** The same, for the 2D source lines drawn under the trace. */
export const SOURCE_LINES_UNAVAILABLE_TEXT =
  "This sheet's drawing lines could not be read. The drawing itself still opens in Drawings.";

/** What an assistant tool row says when the reason cannot be shown in plain words. */
export const PLAIN_STEP_FAILED = "This step failed.";

/**
 * The plain words for a failure, or the fallback when the raw text names a library, an exception class,
 * a file path or a code fragment (or is missing, overlong or structured).
 */
export function plainFailureText(raw: unknown, fallback: string): string {
  const text = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!text || text.length > 400 || RAW_FAILURE_MARKERS.test(text)) return fallback;
  return text;
}

/** True when the text must not be shown as it is. Exported for the assistant tool rows, which keep their own wording. */
export function isRawFailureText(raw: unknown): boolean {
  const text = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  return !text || text.length > 400 || RAW_FAILURE_MARKERS.test(text);
}
