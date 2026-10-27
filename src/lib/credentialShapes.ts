/**
 * Defence in depth for text that came back from a server or a provider, or was thrown by the app, and is about to be shown or
 * stored as an error or a diagnostic line. The server already removes the exact secrets it holds (src/lib/secretBoundary.ts);
 * the browser holds none, so it can only recognise the shapes credentials have. Anything shaped like a private key block, a
 * user:password URL, a cookie or authorisation header, a provider-prefixed key, a JWT, a credential in a query string, a
 * labelled secret, or a long random token is replaced before it reaches the screen or a saved record.
 *
 * What it cannot do: a credential with an unusual shape (short, low-entropy, hex only, no label and no known prefix) passes
 * through. A false positive replaces a long random-looking identifier that was not a credential; the message stays readable.
 */
export const REDACTED = "[redacted]";

const LABELS = "api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key|session[_-]?(?:id|token)|secret|password|passwd|authorization|token";
const VALUE = "[A-Za-z0-9._~+/=-]{8,}";
const QUERY_NAMES = "api[_-]?key|key|token|access[_-]?token|auth|secret|password|signature|sig|x-goog-api-key";

type Rule = readonly [RegExp, string];
/** Applied in this order; each rule keeps the words around the secret. */
const RULES: readonly Rule[] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, REDACTED],
  [/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+:[^/\s@]+@/gi, `$1${REDACTED}@`],
  [/\b(set-cookie|cookie)(\s*:\s*)[^\r\n]+/gi, `$1$2${REDACTED}`],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${REDACTED}`],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, REDACTED],
  [/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/g, REDACTED],
  [/\bAIza[0-9A-Za-z_-]{20,}/g, REDACTED],
  [/\bfc-[A-Za-z0-9]{16,}/g, REDACTED],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/g, REDACTED],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, REDACTED],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, REDACTED],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/g, REDACTED],
  [/\bya29\.[A-Za-z0-9_-]{20,}/g, REDACTED],
  [/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]*/g, REDACTED],
  [new RegExp(`([?&](?:${QUERY_NAMES})=)[^&\\s"'#]+`, "gi"), `$1${REDACTED}`],
  [new RegExp(`\\b(${LABELS})\\b(["']?\\s*[:=]\\s*["']?)${VALUE}`, "gi"), `$1$2${REDACTED}`],
];

/** Long, mixed-case, digit-bearing and high-entropy: how a random token reads when nothing labels it. Identifiers and hashes do not. */
const LONG_TOKEN = /(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{32,}(?![A-Za-z0-9_-])/g;
const MIN_TOKEN_ENTROPY = 4.2;
function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let bits = 0;
  for (const count of counts.values()) { const p = count / value.length; bits -= p * Math.log2(p); }
  return bits;
}
const looksRandom = (token: string) => /[a-z]/.test(token) && /[A-Z]/.test(token) && /[0-9]/.test(token) && entropy(token) >= MIN_TOKEN_ENTROPY;

export function redactCredentialShapes(text: string): string {
  let out = String(text ?? "");
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out.replace(LONG_TOKEN, token => looksRandom(token) ? REDACTED : token);
}

/** An error message safe to show: the given text with credential shapes removed. */
export function safeErrorText(text: unknown, fallback: string): string {
  const value = typeof text === "string" && text.trim() ? text : fallback;
  return redactCredentialShapes(value);
}
