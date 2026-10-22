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
  assert.match(read("../studio/assistant/transport.ts"), /throw Error\(safeErrorText\(data\.error,/);
  assert.match(read("../studio/architect/layoutTransport.ts"), /throw Error\(safeErrorText\(body\.error,/);
  assert.match(read("../studio/materialAiTransport.ts"), /throw Error\(safeErrorText\(data\.error,/);
});
