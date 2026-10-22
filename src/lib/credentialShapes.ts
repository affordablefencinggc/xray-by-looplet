/**
 * Defence in depth for text that came back from a server or a provider and is about to be shown or stored as an error. The server already
 * removes the exact secrets it holds (src/lib/secretBoundary.ts); the browser holds none, so it can only recognise the shapes credentials
 * have. Anything shaped like a bearer token, a provider key or a key=value pair is replaced before it reaches the screen or a saved record.
 */
const SHAPES: readonly RegExp[] = [
  /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bfc-[A-Za-z0-9]{16,}/g,
  /\b(api[_-]?key|access[_-]?token|secret|password|authorization)\b(["']?\s*[:=]\s*["']?)[A-Za-z0-9._~+/=-]{8,}/gi,
];

export const REDACTED = "[redacted]";

export function redactCredentialShapes(text: string): string {
  let out = String(text ?? "");
  out = out.replace(SHAPES[0], (_m, scheme: string) => `${scheme} ${REDACTED}`);
  out = out.replace(SHAPES[1], REDACTED).replace(SHAPES[2], REDACTED).replace(SHAPES[3], REDACTED);
  out = out.replace(SHAPES[4], (_m, name: string, sep: string) => `${name}${sep}${REDACTED}`);
  return out;
}

/** An error message safe to show: the given text with credential shapes removed. */
export function safeErrorText(text: unknown, fallback: string): string {
  const value = typeof text === "string" && text.trim() ? text : fallback;
  return redactCredentialShapes(value);
}
