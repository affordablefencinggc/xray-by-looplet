import { test } from "node:test";
import assert from "node:assert/strict";
import { captureConsole, createDiagnosticBuffer, diagnosticText } from "./diagnosticsBuffer.ts";

test("diagnostics bound entries and message bytes without retaining source objects", () => {
  const buffer = createDiagnosticBuffer(3), source = { value: "original" };
  buffer.append("info", "workspace", [source]); source.value = "changed";
  assert.match(buffer.snapshot()[0].message, /original/);
  for (let index = 0; index < 10; index++) buffer.append("log", "console", ["x".repeat(9000)]);
  assert.equal(buffer.snapshot().length, 3); assert.equal(buffer.snapshot()[0].message.length, 2000);
  buffer.clear(); assert.deepEqual(buffer.snapshot(), []);
  assert.throws(() => createDiagnosticBuffer(0)); assert.throws(() => createDiagnosticBuffer(201));
});
test("serialization does not execute getters or toJSON and handles cycles", () => {
  let calls = 0; const input: Record<string, unknown> = { toJSON() { calls++; } };
  Object.defineProperty(input, "secret", { enumerable: true, get() { calls++; throw Error("getter"); } });
  input.self = input; const result = diagnosticText([input]);
  assert.equal(calls, 0); assert.match(result, /Accessor/); assert.match(result, /Circular/);
  assert.match(diagnosticText([new Error("real failure")]), /real failure/);
});
test("console forwarding, nested capture and restoration preserve other wrappers", () => {
  const originalCalls: unknown[][] = [], captured: unknown[] = [];
  const original = (...args: unknown[]) => { originalCalls.push(args); };
  const target = { log: original, info: original, warn: original, error: original };
  const stop = captureConsole(target, (level, args) => { captured.push([level, ...args]); });
  target.error("actual error"); assert.deepEqual(originalCalls, [["actual error"]]); assert.equal(captured.length, 1);
  const own = target.log, later = (...args: unknown[]) => own(...args); target.log = later;
  stop(); assert.equal(target.log, later); assert.equal(target.error, original);
  target.log("after cleanup"); assert.equal(captured.length, 1); assert.equal(originalCalls.length, 2);
});
test("diagnostic recording cannot swallow original console exceptions", () => {
  const failure = Error("console failure"); const original = () => { throw failure; };
  const target = { log: original, info: original, warn: original, error: original };
  const stop = captureConsole(target, () => { throw Error("observer failure"); });
  assert.throws(() => target.log(), error => error === failure); stop();
});
test("a recorder logging again cannot recursively capture itself", () => {
  let forwarded = 0, captured = 0; const original = () => { forwarded++; };
  const target = { log: original, info: original, warn: original, error: original };
  const stop = captureConsole(target, () => { captured++; target.info(); });
  target.warn(); assert.equal(captured, 1); assert.equal(forwarded, 2); stop();
});

// Z-08: the diagnostics drawer is the one place the app collects its own errors, console lines and unhandled rejections.
// Whatever writes to it, a credential-shaped string never reaches the stored line or the screen.
const BEARER = "Authorization: Bearer abcDEF1234567890xyz";
const PROVIDER_KEY = ["sk", "-SYNTHETICKEY0123456789abcdefABCDEF"].join("");
test("a credential in a console line, an error object or a rejection reason is replaced before it is stored", () => {
  const buffer = createDiagnosticBuffer();
  buffer.append("error", "console", ["upstream failure", BEARER, "and key", PROVIDER_KEY]);
  buffer.append("error", "window", ["Unhandled promise rejection", new Error("Request failed: " + BEARER)]);
  buffer.append("error", "console", [{ detail: { url: "https://api.example.invalid/v1?api_key=ZZtop123456789", cookie: "x" } }]);
  const lines = buffer.snapshot().map(entry => entry.message);
  for (const line of lines) {
    assert.equal(/abcDEF1234567890xyz|SYNTHETICKEY0123456789|ZZtop123456789/.test(line), false, line);
    assert.match(line, /\[redacted\]/);
  }
  assert.match(lines[0], /^upstream failure Authorization: Bearer \[redacted\] and key \[redacted\]$/);
  assert.match(lines[1], /Request failed: Authorization: Bearer \[redacted\]/);
});
test("a credential split across two console arguments, or running past the line limit, is still replaced", () => {
  const split = diagnosticText(["Authorization: Bearer", "abcDEF1234567890xyz"]);
  assert.equal(split.includes("abcDEF1234567890xyz"), false);
  const long = diagnosticText(["x".repeat(1990) + " Authorization: Bearer abcDEF1234567890xyzQRS"]);
  assert.equal(long.length <= 2000, true);
  assert.equal(/abcDEF/.test(long), false, "no part of the token survives the cut: " + long.slice(1960));
  assert.equal(diagnosticText(["x".repeat(9000)]).length, 2000);
});
test("a provider key that starts just before the line limit is replaced whole, not cut first and left in part", () => {
  const key = ["sk", "-Zq8Lw3Xr7Tn2Vb9Kd4Hs6Jm1Pc5Yg0Fa8Ue3Ri"].join("");
  const line = diagnosticText(["x".repeat(1985) + " key " + key]);
  assert.equal(line.includes("Zq8"), false, "no part of the key survives the cut: " + line.slice(1970));
  assert.equal(line.includes("sk-"), false);
  assert.match(line, /key \[redacted\]$/);
});
test("ordinary diagnostic lines are unchanged", () => {
  assert.equal(diagnosticText(["Persistence error: Saved work could not be written (quota exceeded)", { sheet: 3, key: "plan" }]), "Persistence error: Saved work could not be written (quota exceeded) {sheet: 3, key: plan}");
});
test("the drawer's status values and every client transport that shows server error text go through safeErrorText", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
  assert.match(read("./WorkspaceDiagnostics.tsx"), /safeErrorText/);
  assert.match(read("./McpConnectionButton.tsx"), /safeErrorText\(data\.error/);
  assert.match(read("./pricing/PricingResearchPanel.tsx"), /safeErrorText\(run\.failure\.message/);
  assert.match(read("./pricing/PricingResearchPanel.tsx"), /safeErrorText\(run\.result\.warning/);
});
test("a credential cut by the read limit after earlier redactions shortened the line is not stored in part", () => {
  const jwt = ["ey", "JhbGciOiJIUzI1NiJ9."].join("") + "A".repeat(420) + "." + "B".repeat(420);
  const key = ["AI", "zaSyD-SYNTHabcdefghij0123456789_klmno"].join("");
  const head = "request failed Authorization: Bearer " + jwt + " ";
  const line = head + "x".repeat(2580 - head.length - 5) + " key " + key;
  const stored = diagnosticText([line]);
  assert.equal(stored.includes("AIzaSyD"), false, "no part of the key: " + stored.slice(-60));
  assert.equal(stored.includes("SYNTHabc"), false);
});
