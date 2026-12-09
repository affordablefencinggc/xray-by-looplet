import { createHash } from "node:crypto";

/**
 * X-10: the server-side secret boundary. Provider keys live only in server environment variables and only ever leave in an
 * Authorization header to their own provider. A reply from that provider is untrusted: a compromised or hostile upstream
 * that knows the key can echo it back inside a message, an error string or a tool argument. Everything that goes back to
 * the browser is therefore checked against every configured key and refused or redacted before it leaves the server.
 *
 * Three layers, cheapest first:
 *  1. Exact spellings: the key plain and in the common re-encodings (URL, JSON, base64, hex, reversed, case-changed).
 *  2. Loose match: the reply and every spelling are reduced to lower-case letters and digits (spaces, dashes, line breaks,
 *     zero-width characters, padding and base64 variants disappear), and every field of a structured reply is read as one
 *     stream, so a key cut across fields, spaced out or wrapped is still found. Spellings include two layers of the common
 *     encodings (base64, hex, base32, URL, reversed, ROT13) and digests of the key (a fingerprint of a key is refused too).
 *  3. Fragments: any run of FRAGMENT_LENGTH characters of any spelling, so half a key, or a key cut in two and sent in the
 *     other order, is refused.
 * What this cannot see is a transform that is not in that set (encryption, a custom alphabet, a key interleaved with other
 * text, pieces shorter than a fragment sent out of order). The upstream already holds the key, so the real protection is
 * which upstream is configured; this is the last check on what reaches the browser.
 */
export const SECRET_ENV_NAMES = ["GEMINI_API_KEY", "GOOGLE_API_KEY", "MINIMAX_API_KEY", "XRAY_MINIMAX_EDGE_TOKEN", "FIRECRAWL_API_KEY"] as const;
const MIN_SECRET_LENGTH = 6;
/** Shortest reduced spelling that is matched loosely. Below this, plain spellings would collide with ordinary words. */
const MIN_LOOSE_LENGTH = 12;
/** Run of reduced characters that counts as a piece of a key. Only spellings at least FRAGMENT_LENGTH + 4 long are matched by pieces. */
export const FRAGMENT_LENGTH = 12;
type Environment = Record<string, string | undefined>;

const hasBuffer = typeof Buffer !== "undefined";
const utf8Base64 = (value: string) => hasBuffer ? Buffer.from(value, "utf8").toString("base64") : btoa(value);
const utf8Hex = (value: string) => hasBuffer ? Buffer.from(value, "utf8").toString("hex") : [...new TextEncoder().encode(value)].map(b => b.toString(16).padStart(2, "0")).join("");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const utf8Base32 = (value: string) => {
  let bits = "", out = "";
  for (const byte of new TextEncoder().encode(value)) bits += byte.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
};
const rot13 = (value: string) => value.replace(/[A-Za-z]/g, c => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const reversed = (value: string) => [...value].reverse().join("");

/**
 * The key inside a LONGER text that is then base64 or base32 encoded. The encoding of the key alone is the encoding of that text only when the key
 * starts on a three-byte (base64) or five-byte (base32) boundary; at every other byte offset the key's bytes fall across different character
 * groups and the encoded text carries different characters. So the characters that depend only on the key's own bytes are listed for each offset:
 * character i of an encoding with `bits` bits per character covers bits [bits*i, bits*i + bits), which lie inside the key when bits*i >= 8*offset
 * and bits*i + bits <= 8*(offset + length). The bytes around the key are filler and never reach the characters kept.
 * The same is done for each single-layer spelling of the key (hex, base64, base32, URL-encoded, reversed, ROT13), which can sit at any byte offset inside a longer
 * text just as the key can. Two layers at an offset are not listed.
 */
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const encodeBits = (bytes: Uint8Array, bits: number, alphabet: string) => {
  let acc = 0, held = 0, out = "";
  for (const byte of bytes) { acc = (acc << 8) | byte; held += 8; while (held >= bits) { held -= bits; out += alphabet[(acc >> held) & ((1 << bits) - 1)]; } acc &= (1 << held) - 1; }
  if (held > 0) out += alphabet[(acc << (bits - held)) & ((1 << bits) - 1)];
  return out;
};
/** Byte offsets other than zero (zero is the plain spelling above): base64 repeats every 3 bytes, base32 every 5. */
const OFFSET_ENCODINGS: ReadonlyArray<{ bits: number; alphabet: string; offsets: readonly number[] }> = [
  { bits: 6, alphabet: BASE64_ALPHABET, offsets: [1, 2] },
  { bits: 5, alphabet: BASE32, offsets: [1, 2, 3, 4] },
];
export function offsetSpellings(value: string, alsoAligned = false): string[] {
  const body = new TextEncoder().encode(value), out: string[] = [];
  for (const { bits, alphabet, offsets } of OFFSET_ENCODINGS) {
    for (const offset of alsoAligned ? [0, ...offsets] : offsets) {
      const padded = new Uint8Array(offset + body.length + 5);
      padded.set(body, offset);
      const first = Math.ceil(8 * offset / bits), last = Math.floor(8 * (offset + body.length) / bits);
      if (last > first) out.push(encodeBits(padded, bits, alphabet).slice(first, last));
    }
  }
  return out;
}
/** One layer of re-encoding a hostile reply might apply. Applied once or twice, in any order, to every key. */
const LAYERS: ReadonlyArray<(value: string) => string> = [utf8Base64, utf8Hex, utf8Base32, encodeURIComponent, reversed, rot13];
const DIGESTS = ["sha256", "sha1", "md5", "sha512"] as const;

/** Lower-case letters and digits only, after folding look-alike characters (full-width letters) to their plain form. */
export const reduceToAlphanumerics = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Every spelling of every configured key that a reply could carry verbatim. */
export function secretForms(env: Environment): string[] {
  const forms = new Set<string>();
  for (const name of SECRET_ENV_NAMES) {
    const value = env[name];
    if (!value || value.length < MIN_SECRET_LENGTH) continue;
    forms.add(value);
    forms.add(encodeURIComponent(value));
    forms.add(JSON.stringify(value).slice(1, -1));
    const base64 = utf8Base64(value);
    forms.add(base64);
    forms.add(base64.replace(/=+$/, ""));
    forms.add(reversed(value));
    const hex = utf8Hex(value);
    forms.add(hex);
    forms.add(hex.toUpperCase());
    forms.add(value.toLowerCase());
    forms.add(value.toUpperCase());
  }
  return [...forms].filter(form => form.length >= MIN_SECRET_LENGTH);
}

type Material = { exact: string[]; whole: Set<string>; pieces: Set<string> };
let cached: { signature: string; material: Material } | null = null;

/** The reduced spellings to match loosely, and the pieces of them to match as fragments. Rebuilt only when the keys change. */
function secretMaterial(env: Environment): Material {
  const keys = SECRET_ENV_NAMES.map(name => env[name]).filter((value): value is string => !!value && value.length >= MIN_SECRET_LENGTH);
  const signature = JSON.stringify(keys);
  if (cached?.signature === signature) return cached.material;
  const spellings = new Set<string>(), pieceSources = new Set<string>();
  for (const key of keys) {
    const layerOne = LAYERS.map(layer => layer(key));
    // Pieces come only from the key and its single-layer spellings: in a second layer a 12-character window can stand for as few
    // as three characters of the key (hex of hex is all digits), and ordinary dimensions such as 3631 fall in exactly that band.
    for (const spelling of [key, ...layerOne]) pieceSources.add(spelling);
    for (const first of [key, ...layerOne]) {
      spellings.add(first);
      for (const layer of LAYERS) spellings.add(layer(first));
    }
    for (const algorithm of DIGESTS) for (const encoding of ["hex", "base64"] as const) spellings.add(createHash(algorithm).update(key).digest(encoding));
    // The key, and each single-layer spelling of it, inside a longer base64 or base32 text at each byte offset: matched whole and by pieces, like the aligned spellings.
    // A single-layer spelling is also listed at offset 0: it is two layers when its own encoding wraps it from the start, and then the plain two-layer spelling (whole, no pieces) misses it as soon as text
    // follows it, because the last partial character group of the encoding changes. (One layer only: a second layer at an offset, and the transforms named as not detected, stay unlisted.)
    for (const spelling of offsetSpellings(key)) { spellings.add(spelling); pieceSources.add(spelling); }
    for (const source of layerOne) for (const spelling of offsetSpellings(source, true)) { spellings.add(spelling); pieceSources.add(spelling); }
  }
  const whole = new Set<string>(), pieces = new Set<string>();
  for (const spelling of spellings) {
    const reducedSpelling = reduceToAlphanumerics(spelling);
    if (reducedSpelling.length < MIN_LOOSE_LENGTH) continue;
    whole.add(reducedSpelling);
    if (reducedSpelling.length < FRAGMENT_LENGTH + 4 || !pieceSources.has(spelling)) continue;
    for (let i = 0; i + FRAGMENT_LENGTH <= reducedSpelling.length; i++) {
      const piece = reducedSpelling.slice(i, i + FRAGMENT_LENGTH);
      // A run of digits alone is a number in ordinary text far more often than it is a piece of a key.
      if (/[a-z]/.test(piece)) pieces.add(piece);
    }
  }
  const material = { exact: secretForms(env), whole, pieces };
  cached = { signature, material };
  return material;
}

/**
 * The string values of a structure in document order, its key names in document order, both interleaved, and the values of
 * each field name gathered together (every "title" of a list of results, every entry of one "assumptions" list), each joined
 * with nothing between. A reply that cuts a key across fields, or deals its pieces round-robin into the same field of
 * several records, is a plain run of the key in at least one of these, whatever the other fields hold.
 */
function readAsStreams(value: unknown): string[] {
  const values: string[] = [], names: string[] = [], both: string[] = [], byField = new Map<string, string[]>(), seen = new Set<object>();
  const visit = (item: unknown, depth: number, field: string) => {
    if (typeof item === "string") {
      values.push(item); both.push(item);
      const group = byField.get(field); if (group) group.push(item); else byField.set(field, [item]);
      return;
    }
    if (item === null || typeof item !== "object" || depth > 64 || seen.has(item)) return;
    seen.add(item);
    if (Array.isArray(item)) { for (const entry of item) visit(entry, depth + 1, field); }
    else for (const [name, entry] of Object.entries(item)) { names.push(name); both.push(name); visit(entry, depth + 1, name); }
    seen.delete(item);
  };
  visit(value, 0, "");
  return [values.join(""), names.join(""), both.join(""), ...[...byField.values()].map(group => group.join(""))];
}

function looseMatch(text: string, material: Material): boolean {
  const reducedText = reduceToAlphanumerics(text);
  if (reducedText.length < MIN_LOOSE_LENGTH) return false;
  for (const spelling of material.whole) if (reducedText.includes(spelling)) return true;
  if (!material.pieces.size) return false;
  for (let i = 0; i + FRAGMENT_LENGTH <= reducedText.length; i++) if (material.pieces.has(reducedText.slice(i, i + FRAGMENT_LENGTH))) return true;
  return false;
}

/**
 * True when the text, or any field of the structure, carries a configured key in an exact spelling, loosely, or as a
 * fragment. A structure is read both as its JSON text (exact spellings) and as one stream of its fields (loose and fragments).
 */
export function containsSecret(input: unknown, env: Environment = process.env): boolean {
  const material = secretMaterial(env);
  if (!material.exact.length) return false;
  const text = typeof input === "string" ? input : (() => { try { return JSON.stringify(input) ?? ""; } catch { return ""; } })();
  if (material.exact.some(form => text.includes(form))) return true;
  return (typeof input === "string" ? [input] : readAsStreams(input)).some(stream => looseMatch(stream, material));
}

/**
 * Replaces every exact spelling of every configured key, longest first, so a longer form is never left half-redacted.
 * If disguised key material is still present afterwards (spaced out, re-encoded, in pieces), the whole text is replaced:
 * a message that carries a key in any form is not worth showing.
 */
export function redactSecrets(text: string, env: Environment = process.env): string {
  let out = text;
  for (const form of secretForms(env).sort((a, b) => b.length - a.length)) out = out.split(form).join("[redacted]");
  return containsSecret(out, env) ? "[redacted: the provider's message carried key material]" : out;
}
