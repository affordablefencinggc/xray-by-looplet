import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REDACTED, redactCredentialShapes, safeErrorText } from "./credentialShapes.ts";

// Z-08: error text that came back from a server or provider never carries a credential to the screen or to a saved record.
test("bearer tokens, provider keys and key=value pairs are replaced, and ordinary text is left alone", () => {
  const cases: Array<[string, string]> = [
    ["upstream said Authorization: Bearer abcDEF1234567890xyz and stopped", "upstream said Authorization: Bearer " + REDACTED + " and stopped"],
    ["bad key sk-SYNTHETICKEY0123456789abcdefABCDEF here", "bad key " + REDACTED + " here"],
    ["key AIzaSyA1234567890abcdefghijklmnopqrstu rejected", "key " + REDACTED + " rejected"],
    ["firecrawl fc-0123456789abcdef0123 denied", "firecrawl " + REDACTED + " denied"],
    ["config api_key=abcdef1234567890 invalid", "config api_key=" + REDACTED + " invalid"],
    ['{"password": "hunter2hunter2"}', '{"password": "' + REDACTED + '"}'],
    ["Assistant request failed (502). Try again in a minute.", "Assistant request failed (502). Try again in a minute."],
    ["wall W-1 is 2700 mm and the key plan is on sheet 3", "wall W-1 is 2700 mm and the key plan is on sheet 3"],
  ];
  for (const [input, expected] of cases) assert.equal(redactCredentialShapes(input), expected, input);
});

test("safeErrorText falls back for empty or non-string input and still redacts", () => {
  assert.equal(safeErrorText(undefined, "Layout proposal failed."), "Layout proposal failed.");
  assert.equal(safeErrorText("   ", "x"), "x");
  assert.equal(safeErrorText(42, "x"), "x");
  assert.equal(safeErrorText("Bearer abcdefgh12345678", "x"), "Bearer " + REDACTED);
});

test("every transport that turns a server error into a message goes through safeErrorText", () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("../studio/assistant/transport.ts"), /throw new AssistantTransportError\(safeErrorText\(data\.error,/);
  assert.match(read("../studio/architect/layoutTransport.ts"), /throw Error\(safeErrorText\(body\.error,/);
  assert.match(read("../studio/materialAiTransport.ts"), /throw Error\(safeErrorText\(data\.error,/);
});

// Z-08 (second pass): more credential shapes, and the unlabelled long random token. Every value below is invented; the provider
// prefixes are assembled from parts so the source holds no literal that looks like a live credential to a secret scanner.
const fake = (...parts: string[]) => parts.join("");
const RANDOM_40 = "hcASkQSb5yDWxoaCXNzB3Jw2ChhrTXd9LNDkGhBt";
const RANDOM_36 = "cy1biPlMs686bueJHjMuSEZJEkY38NR6OYwh";
const RANDOM_43 = "pPzJO530wroQySel7R3VynlVOEqpXVrS6MKKVYVja7G";
const jwt = fake("ey", "Jhb", "GciOiJIUzI1NiJ9") + "." + fake("ey", "JzdWIiOiJzeW50aGV0aWMtdXNlciIsImV4cCI6MQ") + "." + "Zm9yLXRlc3RzLW9ubHktbm90LWEtcmVhbC1zaWduYXR1cmU";

test("provider-prefixed tokens, JWTs, cloud keys and bearer-like secrets are replaced wherever they sit", () => {
  const cases: Array<[string, string]> = [
    ["session " + jwt + " expired", jwt],
    ["token " + fake("gh", "p_", RANDOM_36) + " revoked", RANDOM_36],
    ["token " + fake("github", "_pat_", RANDOM_43) + " revoked", RANDOM_43],
    ["user key " + fake("AK", "IA", "QWERTYUIOP123456") + " denied", "QWERTYUIOP123456"],
    ["slack " + fake("xo", "xb-", "123456789012-abcdefghijklmnop") + " invalid", "abcdefghijklmnop"],
    ["billing " + fake("sk", "_live_", RANDOM_40.slice(0, 28)) + " declined", RANDOM_40.slice(0, 28)],
    ["oauth " + fake("ya", "29.", RANDOM_40) + " expired", RANDOM_40],
    ["anthropic-style " + fake("sk", "-ant-api03-", RANDOM_40) + " rejected", RANDOM_40],
  ];
  for (const [input, secret] of cases) {
    const out = redactCredentialShapes(input);
    assert.equal(out.includes(secret), false, "still carries the secret: " + out);
    assert.ok(out.includes(REDACTED), out);
    assert.equal(out.split(" ")[0], input.split(" ")[0], "the words around it stay: " + out);
  }
});

test("a JWT is replaced as a whole, header included, by its own shape rather than piece by piece", () => {
  assert.equal(redactCredentialShapes("session " + jwt + " expired"), "session " + REDACTED + " expired");
});

test("credentials in a URL (user info and query string) and in header lines are replaced and the rest of the line stays readable", () => {
  assert.equal(redactCredentialShapes("fetch https://svc:Hunter2Pass@host.example.invalid/v1/items failed"), "fetch https://" + REDACTED + "@host.example.invalid/v1/items failed");
  assert.equal(redactCredentialShapes("GET https://api.example.invalid/v1/search?q=pine&key=AbCdEf123456&limit=3 returned 403"), "GET https://api.example.invalid/v1/search?q=pine&key=" + REDACTED + "&limit=3 returned 403");
  assert.equal(redactCredentialShapes("https://x.example.invalid/a?access_token=abc123def456ghi&b=1"), "https://x.example.invalid/a?access_token=" + REDACTED + "&b=1");
  assert.equal(redactCredentialShapes("https://x.example.invalid/a?apikey=ZZtop12345&signature=Sig9876543&b=1"), "https://x.example.invalid/a?apikey=" + REDACTED + "&signature=" + REDACTED + "&b=1");
  assert.equal(redactCredentialShapes("sent Cookie: sid=abc123; theme=dark"), "sent Cookie: " + REDACTED);
  assert.equal(redactCredentialShapes("got Set-Cookie: sid=abc123; HttpOnly; Path=/"), "got Set-Cookie: " + REDACTED);
  assert.equal(redactCredentialShapes("headers x-api-key: abcdef123456 and more"), "headers x-api-key: " + REDACTED + " and more");
  assert.equal(redactCredentialShapes("client_secret=abcd1234efgh and refresh_token: zyxw9876vuts"), "client_secret=" + REDACTED + " and refresh_token: " + REDACTED);
  assert.equal(redactCredentialShapes('{"access_token":"abcd1234efgh","id":7}'), '{"access_token":"' + REDACTED + '","id":7}');
});

test("a private key block is replaced whole, even when it is cut off", () => {
  const body = "MIIBVgIBADANBgkqhkiG9w0BAQEFAASCAUAwggE8AgEAAkEA";
  const block = "-----BEGIN PRIVATE KEY-----\n" + body + "\n-----END PRIVATE KEY-----";
  assert.equal(redactCredentialShapes("config:\n" + block + "\nend"), "config:\n" + REDACTED + "\nend");
  const cut = redactCredentialShapes("log -----BEGIN RSA PRIVATE KEY-----\n" + body + "\nMIIB");
  assert.equal(cut.includes(body), false);
});

test("a long random token with no label is replaced; names, hashes, ids and ordinary words are not", () => {
  for (const token of [RANDOM_40, RANDOM_36, RANDOM_43]) {
    const out = redactCredentialShapes("the provider replied " + token + " and stopped");
    assert.equal(out, "the provider replied " + REDACTED + " and stopped", token);
  }
  const untouched = [
    "Source sha256 " + "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    "job-0d9f4c1e-7a33-4b0e-9a54-8b1f7c2e6d10 was saved",
    "opened SyntheticPrintedScalePlanVersion2Final for review",
    "tool getArchitectDesignRevisionFromProjectStore2 failed",
    "draw_architect_elements_with_expected_revision_3 was refused",
    "C:\\Users\\someone\\Documents\\Synthetic-Printed-Scale-Plan-2026-10-25-Final.pdf could not be opened",
    "token budget reached after 5000 tokens; tokens: 12,345,678",
    "https://www.bunnings.com.au/search/products?q=pine+90x45&page=2",
    "keyboard shortcut key=Enter on sheet 3",
    "email a.person@example.invalid about https://example.invalid:8080/a@b",
  ];
  for (const text of untouched) assert.equal(redactCredentialShapes(text), text, text);
});

test("redaction is idempotent and cheap on a very long message", () => {
  const long = ("upstream failure " + RANDOM_40 + " Authorization: Bearer abcdef1234567890 ").repeat(2000);
  const started = performance.now();
  const once = redactCredentialShapes(long);
  assert.equal(redactCredentialShapes(once), once);
  assert.equal(once.includes(RANDOM_40), false);
  assert.ok(performance.now() - started < 1500, "took " + Math.round(performance.now() - started) + " ms");
});
