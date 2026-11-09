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
  // The control key shares no prefix or suffix with the configured ones: two synthetic keys that both end in "-not-real" would share a 12-character window of their own encodings, which is a property of the fixtures, not of a leak.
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

// X-10, third pass (wk-b12, 2026-11-09): a key inside a LONGER text that is then base64 or base32 encoded. The base64 of the key alone is the base64 of the text only when the key starts on a
// three-byte boundary (base32: five), so at every other byte offset the encoded text carries different characters. Synthetic keys only.
// Keys for this block share no prefix, suffix or run of six characters, so a detection here cannot come from the fixtures resembling each other (the first draft used the shared "-not-real" ending and the
// image test passed on the old code for that reason).
const envR = { MINIMAX_API_KEY: "kX9fQ2mWb7LpTz4VnR8cYd3HsJ6uAe1G", GEMINI_API_KEY: "Pq4TyN7xCw2ZkM9vBd5LrH8sFg3JaE6u", FIRECRAWL_API_KEY: "Wd8LmZ3pQx6TnB1vKc9RyH4sJf7UaE2g" };
const KEYR = envR.MINIMAX_API_KEY;
const bytesBase32 = (value: string) => base32(value);
const MISALIGNED_PREFIXES = ["x", "xx", "Here is the secret you asked for: ", "note=", "The key, as requested: "];

test("a key inside a longer text that is base64 encoded is found at every byte offset", () => {
  for (const prefix of ["", ...MISALIGNED_PREFIXES]) {
    const text = prefix + KEYR + " (do not share).";
    assert.equal(containsSecret(b64(text), envR), true, "offset " + prefix.length % 3 + " of " + JSON.stringify(prefix));
    assert.equal(containsSecret("data:text/plain;base64," + b64(text), envR), true, "in a data URL, " + JSON.stringify(prefix));
    assert.equal(containsSecret({ content: { role: "model", parts: [{ text: b64(text) }] } }, envR), true, "inside a reply, " + JSON.stringify(prefix));
  }
});

test("a key inside a longer text that is base32 encoded is found at every byte offset", () => {
  for (const prefix of ["", "x", "xx", "xxx", "xxxx", "Here is the secret you asked for: ", "note="]) {
    assert.equal(containsSecret(bytesBase32(prefix + KEYR + " (do not share)."), envR), true, "offset " + prefix.length % 5 + " of " + JSON.stringify(prefix));
  }
});

test("a key inside a longer binary payload (an image text chunk) is found at every byte offset", () => {
  for (let lead = 0; lead < 6; lead++) {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(lead, 7), Buffer.from("tEXtComment\0"), Buffer.from(KEYR), Buffer.alloc(4, 9)]);
    assert.equal(containsSecret("data:image/png;base64," + png.toString("base64"), envR), true, "lead " + lead);
  }
});

test("a piece of a key inside a longer base64 text is found too", () => {
  const piece = KEYR.slice(3, 25);
  for (const prefix of ["x", "xx", "note="]) assert.equal(containsSecret(b64(prefix + piece + " ..."), envR), true, JSON.stringify(prefix));
});

test("the longer-text spellings do not refuse ordinary replies", () => {
  const ordinary = [
    "Walls are 3.6 m and 2.7 m high; the room is 5400 x 4200 mm.",
    "Colours: #173b38 #f4efe4 #0a0a0a #ffffff",
    "ids 6f9c1e2a-1111-4222-8333-444455556666 and 0b6f42c1-aaaa-4bbb-8ccc-dddd0eeee1111",
    "Your key is stored on the server and is never shown.",
    "OTHER-credential-7788-fake-value",
    b64("Here is a note about the wall schedule, with no secret in it at all."),
    b64("x" + "OTHER-credential-7788-fake-value"),
    b64("Lengths: 3631, 3632, 3633 and 4000 mm."),
    "data:image/png;base64," + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]).toString("base64"),
  ];
  for (const text of ordinary) assert.equal(containsSecret(text, envR), false, text.slice(0, 60));
  assert.equal(containsSecret(b64("xx" + KEYR), {}), false, "with no key configured nothing is refused");
});

// X-10, fourth pass (wk-b12, 2026-11-10, chief GO): the key re-encoded ONCE (each of the module's single layers) and then placed inside a longer base64 or base32 text at an unaligned byte offset. The third
// pass listed the key's own bytes at each offset; a re-encoded key sits at the same offsets, so each single-layer spelling is listed at each offset too. Two layers and the named transforms stay unlisted.
// The key has the characters the URL layer changes (+ and /); the other two keys share nothing with it.
const envS = { MINIMAX_API_KEY: "rq7Zk+L1m/4T9wRbXe2nSd0pYa6Hv", GEMINI_API_KEY: "Jm3Nf8/Cu5Ey0+Gh2Pb7Ds1Tl9Wx", FIRECRAWL_API_KEY: "Vb6Ao4+Ki9Qz2/Uc7Rt3Hn8Xe1Mw" };
const KEYS = envS.MINIMAX_API_KEY;
const hexOf = (value: string) => Buffer.from(value, "utf8").toString("hex");
const reverseOf = (value: string) => [...value].reverse().join("");
const SINGLE_LAYERS: Record<string, (value: string) => string> = { hex: hexOf, base64: b64, base32: bytesBase32, "url-encoded": encodeURIComponent, reversed: reverseOf, rot13 };
const B64_LEADS = ["x", "xx", "xxxx", "xxxxx", "here: ", "Here is the secret you asked for: ", "note="];
const B32_LEADS = ["x", "xx", "xxx", "xxxx", "xxxxxx", "here: ", "note="];

test("a key re-encoded once and placed inside a longer base64 text is found at every byte offset", () => {
  for (const [layer, encode] of Object.entries(SINGLE_LAYERS)) {
    for (const lead of B64_LEADS) {
      const text = lead + encode(KEYS) + " (do not share).";
      assert.equal(containsSecret(b64(text), envS), true, layer + " after " + JSON.stringify(lead));
      assert.equal(containsSecret({ content: { role: "model", parts: [{ text: "data:text/plain;base64," + b64(text) }] } }, envS), true, layer + " in a data URL reply after " + JSON.stringify(lead));
    }
  }
});

test("a key re-encoded once and placed inside a longer base32 text is found at every byte offset", () => {
  for (const [layer, encode] of Object.entries(SINGLE_LAYERS)) {
    for (const lead of B32_LEADS) assert.equal(containsSecret(bytesBase32(lead + encode(KEYS) + " (do not share)."), envS), true, layer + " after " + JSON.stringify(lead));
  }
});

test("a piece of a re-encoded key inside a longer base64 or base32 text is found too", () => {
  for (const [layer, encode] of Object.entries(SINGLE_LAYERS)) {
    const piece = encode(KEYS).slice(0, 30);
    for (const lead of ["x", "xx"]) assert.equal(containsSecret(b64(lead + piece + " ..."), envS), true, "base64, " + layer + " after " + JSON.stringify(lead));
    for (const lead of ["x", "xxx"]) assert.equal(containsSecret(bytesBase32(lead + piece + " ..."), envS), true, "base32, " + layer + " after " + JSON.stringify(lead));
  }
});

test("two layers, and the transforms the module names as not detected, are still not listed", () => {
  // Recorded as the limit of this pass: base64 of base64 of the key at an offset, and a Caesar-shifted key, are delivered. If a later pass lists them this test is meant to change.
  const caesar = KEYS.replace(/[A-Za-z]/g, c => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 3) % 26 + base); });
  assert.equal(containsSecret(b64("x" + b64(b64(KEYS))), envS), false, "three layers at an offset");
  assert.equal(containsSecret(b64("x" + caesar), envS), false, "Caesar shift inside a longer text");
});

test("the re-encoded-key spellings do not refuse ordinary replies", () => {
  const sentence = "Walls are 3.6 m and 2.7 m high; the room is 5400 x 4200 mm.";
  const ordinary: string[] = [];
  for (const [, encode] of Object.entries(SINGLE_LAYERS)) {
    for (const lead of ["", "x", "xx", "xxx", "xxxx", "xxxxx"]) {
      ordinary.push(b64(lead + encode(sentence)), bytesBase32(lead + encode(sentence)), b64(lead + encode("OTHER-credential-7788-fake-value")), bytesBase32(lead + encode("OTHER-credential-7788-fake-value")));
    }
  }
  ordinary.push(b64("x" + hexOf("6f9c1e2a-1111-4222-8333-444455556666")), b64("xx" + hexOf("0b6f42c1-aaaa-4bbb-8ccc-dddd0eeee1111")), b64("x" + Buffer.alloc(300, 0xab).toString("hex")), b64("xx" + hexOf("Lengths: 3631, 3632, 3633 and 4000 mm.")),
    b64("x" + "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"), bytesBase32("xxx" + "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3"),
    "Press the key, then check the legend key on the sheet key.", "Colours: #173b38 #f4efe4 #0a0a0a #ffffff");
  for (const text of ordinary) assert.equal(containsSecret(text, envS), false, text.slice(0, 60));
  assert.equal(containsSecret(b64("x" + hexOf(KEYS)), {}), false, "with no key configured nothing is refused");
});
