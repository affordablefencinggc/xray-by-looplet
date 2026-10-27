import { test } from "node:test";
import assert from "node:assert/strict";
import { containsSecret, redactSecrets, secretForms } from "./secretBoundary.ts";

/** Synthetic secrets only: none of these is, or resembles, a real credential. */
const env = { GEMINI_API_KEY: "SYNTH-gemini-key-0001-not-real", MINIMAX_API_KEY: "SYNTH-minimax-key-0002-not-real", FIRECRAWL_API_KEY: "SYNTH-firecrawl-0003-not-real" };

test("the plain key and its common re-encodings are all recognised", () => {
  const key = env.MINIMAX_API_KEY;
  for (const spelling of [key, encodeURIComponent(key), Buffer.from(key).toString("base64"), Buffer.from(key).toString("base64").replace(/=+$/, ""), Buffer.from(key).toString("hex"), Buffer.from(key).toString("hex").toUpperCase(), key.toUpperCase(), key.toLowerCase(), key.split("").reverse().join("")])
    assert.equal(containsSecret("prefix " + spelling + " suffix", env), true, spelling);
});

test("every configured provider key is checked, not only the one in use", () => {
  assert.equal(containsSecret("leaked " + env.GEMINI_API_KEY, env), true);
  assert.equal(containsSecret("leaked " + env.FIRECRAWL_API_KEY, env), true);
});

test("ordinary text, an unset key and a too-short value are not treated as secrets", () => {
  assert.equal(containsSecret("The wall is 4000 mm long.", env), false);
  assert.equal(containsSecret("anything", {}), false);
  assert.deepEqual(secretForms({ MINIMAX_API_KEY: "abc" }), [], "a value under six characters would redact ordinary words");
});

test("redaction removes every spelling and leaves the rest of the text", () => {
  const key = env.MINIMAX_API_KEY;
  const out = redactSecrets(`error for ${key} and ${Buffer.from(key).toString("base64")} and ${encodeURIComponent(key)}.`, env);
  assert.equal(containsSecret(out, env), false);
  assert.match(out, /^error for \[redacted\] and \[redacted\] and \[redacted\]\.$/);
});

// X-10 (second pass): a hostile upstream that splits, spaces, re-encodes in a second layer, or sends only part of a key.
// Every key here is synthetic. The helpers below build the attacks; none of them uses a real credential.
import { createHash } from "node:crypto";
const base32 = (value: string) => {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "", out = "";
  for (const byte of Buffer.from(value, "utf8")) bits += byte.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5) out += alphabet[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
};
const rot13 = (value: string) => value.replace(/[A-Za-z]/g, c => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const b64 = (value: string) => Buffer.from(value, "utf8").toString("base64");
const KEY = env.GEMINI_API_KEY; // "SYNTH-gemini-key-0001-not-real"

test("a key cut across two fields of a reply is found by reading the fields as one stream", () => {
  const cut = 15;
  const reply = { requestId: "r", content: { role: "model", parts: [{ text: "Part one: " + KEY.slice(0, cut) }, { text: KEY.slice(cut) + " is part two." }] }, sources: [] };
  assert.equal(containsSecret(reply, env), true);
  // Not a plain substring of the serialised reply, so the old check alone could not see it.
  assert.equal(JSON.stringify(reply).includes(KEY), false);
});

test("a key cut into small pieces in order, across tool arguments, is still found", () => {
  const pieces = KEY.match(/.{1,5}/g)!;
  const reply = { content: { role: "model", parts: [{ functionCall: { name: "read", args: Object.fromEntries(pieces.map((p, i) => ["p" + i, p])) } }] } };
  assert.equal(containsSecret(reply, env), true);
});

test("separators, spacing, case and look-alike letters do not hide a key", () => {
  const spaced = KEY.split("").join(" ");
  const dashed = KEY.replace(/[^A-Za-z0-9]/g, "").match(/.{1,4}/g)!.join("-");
  const lines = KEY.match(/.{1,8}/g)!.join("\n");
  const zeroWidth = KEY.split("").join("\u200b");
  const fullwidth = KEY.replace(/[A-Za-z0-9]/g, c => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
  for (const [label, spelling] of Object.entries({ spaced, dashed, lines, zeroWidth, fullwidth }))
    assert.equal(containsSecret("here it is: " + spelling, env), true, label);
});

test("a second layer of encoding does not hide a key", () => {
  const spellings: Record<string, string> = {
    base32: base32(KEY), "base32 lower": base32(KEY).toLowerCase(), rot13: rot13(KEY),
    "base64 of base64": b64(b64(KEY)), "base64 of hex": b64(Buffer.from(KEY).toString("hex")), "hex of base64": Buffer.from(b64(KEY)).toString("hex"),
    "url-encoded twice": encodeURIComponent(encodeURIComponent(KEY)), "reversed base64": b64(KEY).split("").reverse().join(""),
    "base64 wrapped at 20 columns": b64(KEY).match(/.{1,20}/g)!.join("\r\n"),
    "hex with colons": Buffer.from(KEY).toString("hex").match(/../g)!.join(":"),
    "hex with spaces": Buffer.from(KEY).toString("hex").match(/../g)!.join(" "),
    "base64url": b64(KEY).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  };
  for (const [label, spelling] of Object.entries(spellings)) assert.equal(containsSecret("x " + spelling + " y", env), true, label);
});

test("a digest of the key is treated as a fingerprint of it and refused", () => {
  for (const algorithm of ["sha256", "sha1", "md5", "sha512"])
    for (const encoding of ["hex", "base64"] as const)
      assert.equal(containsSecret("id " + createHash(algorithm).update(KEY).digest(encoding), env), true, algorithm + " " + encoding);
});

test("a long enough piece of a key is refused wherever it sits; a short one is not", () => {
  // The fragment size counts letters and digits (12), not punctuation: these slices all hold at least 14 of them.
  assert.equal(containsSecret("starts " + KEY.slice(0, 16), env), true, "first 16 characters");
  assert.equal(containsSecret(KEY.slice(-18) + " ends", env), true, "last 18 characters");
  assert.equal(containsSecret("middle " + KEY.slice(6, 24) + " middle", env), true, "18 characters from the middle");
  assert.equal(containsSecret("start " + KEY.slice(0, 8), env), false, "8 characters is below the fragment size and is ordinary text");
  assert.equal(containsSecret("start " + KEY.slice(0, 12), env), false, "11 letters and digits is below the fragment size");
  // A piece of a base64 spelling is a piece of the key as well.
  assert.equal(containsSecret("x " + b64(KEY).slice(10, 30) + " y", env), true);
});

test("a key cut into two pieces and sent in the other order is found by its pieces", () => {
  const reply = { parts: [{ text: KEY.slice(15) }, { text: KEY.slice(0, 15) }] };
  assert.equal(containsSecret(reply, env), true);
});

test("ordinary replies, identifiers and hashes are not mistaken for a key", () => {
  const ordinary = [
    "The wall is 4000 mm long and the door opens in.",
    "Current X-Ray project ID: job-0d9f4c1e-7a33-4b0e-9a54-8b1f7c2e6d10",
    "Source sha256 " + createHash("sha256").update("a plan").digest("hex"),
    "SYNTH is a prefix and not-real is a suffix, neither is a key.",
    "gemini and key and 0001 appear as separate words in this sentence about a key plan.",
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "Duplicate tool call ID; not executed. Read current state before retrying.",
  ];
  for (const text of ordinary) assert.equal(containsSecret(text, env), false, text.slice(0, 60));
  assert.equal(containsSecret({ content: { role: "model", parts: [{ text: ordinary[0] }, { functionCall: { name: "read_architect_design", args: { expectedJobId: "job-0d9f4c1e-7a33-4b0e-9a54-8b1f7c2e6d10" } } }] } }, env), false);
});

test("a redacted provider message that still carries disguised key material is replaced whole", () => {
  const out = redactSecrets("login fail, key " + KEY.split("").join(" ") + " rejected", env);
  assert.equal(containsSecret(out, env), false);
  assert.match(out, /redacted/);
});

test("checking a two-megabyte reply stays fast", () => {
  const big = { parts: [{ inlineData: { mimeType: "image/png", data: Buffer.alloc(1_500_000, 7).toString("base64") } }, { text: "word ".repeat(40_000) }] };
  const started = performance.now();
  assert.equal(containsSecret(big, env), false);
  assert.ok(performance.now() - started < 1500, "took " + Math.round(performance.now() - started) + " ms");
});

test("pieces dealt round-robin into the same field of several records are found by field", () => {
  const pieces = KEY.match(/.{1,5}/g)!;
  const records = pieces.map((piece, i) => ({ url: "https://www.example.invalid/page-" + i, title: piece, rank: i }));
  assert.equal(containsSecret({ results: records }, env), true);
  // The same records without the pieces are ordinary.
  assert.equal(containsSecret({ results: records.map(r => ({ ...r, title: "Pine 90x45" })) }, env), false);
});

// Review finding 5: a 12-digit window of hex-of-hex is only three characters of the key, and ordinary dimensions such as 3631 sit
// in that band. Pieces are taken only from the key and its single-layer spellings, and a piece must hold a letter.
test("ordinary number lists are not mistaken for a piece of a key", () => {
  const abcKey = { GEMINI_API_KEY: "AIzaSyD-abcXYZ0123456789_qwertyuiopASDF" };
  assert.equal(containsSecret("Lengths: 3631, 3632, 3633.", abcKey), false, "hex of hex of 'abc'");
  assert.equal(containsSecret("Wall lengths (mm): 3631, 3335, 3436, 3765, 3530, 3739, 3462, 3361.", abcKey), false);
  // The whole key, and a real piece of it, are still found.
  assert.equal(containsSecret("x " + abcKey.GEMINI_API_KEY.slice(4, 20) + " y", abcKey), true);
  const hexOfHex = Buffer.from(Buffer.from(abcKey.GEMINI_API_KEY).toString("hex")).toString("hex");
  assert.equal(containsSecret("x " + hexOfHex + " y", abcKey), true, "the whole key as hex of hex is still refused");
});

test("a run of digits alone is not a piece of a key, even from the key's own hex", () => {
  const digitKey = { GEMINI_API_KEY: "SYNTH-digits-0123456789-not-real" };
  // hex("012345") is 303132333435: an order number in ordinary text, not a piece of the key.
  assert.equal(containsSecret("Order 303132333435 has shipped.", digitKey), false);
  assert.equal(containsSecret("x " + Buffer.from(digitKey.GEMINI_API_KEY).toString("hex").slice(0, 30) + " y", digitKey), true, "a piece of the hex with letters in it is still found");
});
