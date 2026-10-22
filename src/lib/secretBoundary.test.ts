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
