// X-11: a cap on reported tokens also bounds the next request: its answer may not use more of the cap than is left after the tokens
// already reported and the request's own input, and a request that would leave too little is not sent.
// Review finding 10 (Codex, 2026-10-29): the input was the app's estimate (about four characters a token), so a provider that counts
// more input than that could report more than the cap. The input is now an upper bound on what the provider can count: the
// provider's own count where it offers one before sending (Gemini), otherwise the request's size in UTF-8 bytes, which a byte-level
// tokenizer never exceeds, plus the declarations again and a fixed framing allowance. The basis is recorded in the task record.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// A namespace import, so on the code before finding 10 the file still loads and each test fails on what it checks.
import * as usage from "./usageCost.ts";

type Bound = { basis: string; inputTokens: number; images: number; guaranteed: boolean };
const api = usage as unknown as {
  boundOutputToCap(value: { cap: number | null; reported: number; input?: Pick<Bound, "basis" | "inputTokens">; estimatedInput?: number; maxOutput: number }): { send: true; maxOutputTokens: number; bounded: boolean } | { send: false; reason: string };
  utf8InputBound?: (request: { contents: unknown[]; declarations: unknown[] }, system: string) => Bound;
  MIN_CAPPED_OUTPUT_TOKENS: number; FRAMING_ALLOWANCE_TOKENS?: number;
};
const bytes = (text: string) => new TextEncoder().encode(text).length;
const MANUAL = "Operating manual. ".repeat(800);
const DECLARATIONS = [{ name: "read_project_context", description: "Read the project", parametersJsonSchema: { type: "object", properties: {} } }];
const requestOf = (chars: number, extra: object[] = []) => ({ contents: [{ role: "user", parts: [{ text: "x".repeat(chars) }, ...extra] }], declarations: DECLARATIONS });
/** The most a byte-level tokenizer can count for what is sent: every byte of the request and of the operating manual the route adds. */
const mostAProviderCanCount = (request: ReturnType<typeof requestOf>) => bytes(JSON.stringify(request)) + bytes(MANUAL);

test("with no cap the request keeps its own output limit", () => {
  assert.deepEqual(api.boundOutputToCap({ cap: null, reported: 0, input: { basis: "utf8-bytes", inputTokens: 12_000 }, maxOutput: 32_768 }), { send: true, maxOutputTokens: 32_768, bounded: false });
});

test("the first request of a task is bounded too, and later requests subtract what the provider has already reported", () => {
  assert.deepEqual(api.boundOutputToCap({ cap: 20_000, reported: 0, input: { basis: "provider-count", inputTokens: 12_000 }, maxOutput: 32_768 }), { send: true, maxOutputTokens: 8_000, bounded: true });
  assert.deepEqual(api.boundOutputToCap({ cap: 100_000, reported: 0, input: { basis: "provider-count", inputTokens: 12_000 }, maxOutput: 32_768 }), { send: true, maxOutputTokens: 32_768, bounded: false });
  assert.deepEqual(api.boundOutputToCap({ cap: 30_000, reported: 14_000, input: { basis: "provider-count", inputTokens: 12_000 }, maxOutput: 32_768 }), { send: true, maxOutputTokens: 4_000, bounded: true });
});

test("a request that would leave fewer than the minimum answer allowance is not sent, and says why in numbers and on what basis", () => {
  const result = api.boundOutputToCap({ cap: 20_000, reported: 7_500, input: { basis: "utf8-bytes", inputTokens: 12_000 }, maxOutput: 32_768 });
  assert.equal(api.MIN_CAPPED_OUTPUT_TOKENS, 1024);
  assert.equal(result.send, false);
  assert.equal(!result.send && result.reason, "this request's input is at most 12,000 tokens (its size in bytes, which a byte-level tokenizer never exceeds); with the 7,500 tokens the provider has already reported for this task, that leaves 500 of your cap of 20,000 for the answer, fewer than the 1,024 an answer needs");
  const counted = api.boundOutputToCap({ cap: 20_000, reported: 7_500, input: { basis: "provider-count", inputTokens: 12_000 }, maxOutput: 32_768 });
  assert.match(!counted.send ? counted.reason : "", /^this request's input is 12,000 tokens \(the provider's own count\);/);
});

test("finding 10, the review's input: estimated at 26,544 and counted at 26,545 by the provider, the cap of 30,000 still holds", () => {
  // The proof's first request: 106,176 characters of text, which the app's estimate (characters / 4) puts at 26,544 tokens.
  const request = requestOf(106_176);
  const estimate = Math.ceil(106_176 / 4);
  assert.equal(estimate, 26_544);
  // The old bound let the answer use 30,000 - 26,544 = 3,456; a provider that counts 26,545 input tokens and writes them all reports 30,001.
  assert.equal(26_545 + (30_000 - estimate), 30_001);
  const bound = api.utf8InputBound?.(request, MANUAL);
  assert.ok(bound, "an upper bound on the input the provider can count");
  assert.ok(bound.inputTokens >= mostAProviderCanCount(request), "the bound is at least the request's bytes");
  assert.ok(bound.inputTokens >= 26_545);
  const result = api.boundOutputToCap({ cap: 30_000, reported: 0, input: bound, maxOutput: 32_768 });
  assert.equal(result.send, false, "with the input bounded by its bytes, a cap of 30,000 cannot fit this request and an answer: it is not sent");
});

test("for any request that is sent, the most a byte-level tokenizer can count plus the output limit stays within the cap", () => {
  for (const [chars, cap] of [[2_000, 30_000], [10_000, 30_000], [20_000, 30_000], [106_174, 140_000], [106_174, 400_000]]) {
    const request = requestOf(chars), bound = api.utf8InputBound!(request, MANUAL);
    const result = api.boundOutputToCap({ cap, reported: 0, input: bound, maxOutput: 32_768 });
    if (!result.send) { assert.ok(bound.inputTokens + 1024 > cap, `${chars} chars, cap ${cap}: refused only when there is no room`); continue; }
    assert.ok(mostAProviderCanCount(request) + result.maxOutputTokens <= cap, `${chars} chars, cap ${cap}`);
  }
});

test("the bound counts the declarations twice and adds the framing allowance; images make it not guaranteed", () => {
  const request = requestOf(1_000), bound = api.utf8InputBound!(request, MANUAL);
  assert.equal(api.FRAMING_ALLOWANCE_TOKENS, 1024);
  assert.equal(bound.inputTokens, bytes(JSON.stringify(request)) + bytes(JSON.stringify(DECLARATIONS)) + bytes(MANUAL) + 1024);
  assert.deepEqual([bound.basis, bound.images, bound.guaranteed], ["utf8-bytes", 0, true]);
  const withImage = api.utf8InputBound!(requestOf(1_000, [{ inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } }]), MANUAL);
  assert.deepEqual([withImage.images, withImage.guaranteed], [1, false]);
});

test("the runtime bounds every capped request by the provider's count or by bytes, and saves the basis in the task record", () => {
  const runtime = readFileSync(new URL("./workPacketRuntime.ts", import.meta.url), "utf8");
  const chat = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(runtime, /const inputBound = utf8InputBound\(\{ contents, declarations: request\.declarations \}, ASSISTANT_SYSTEM_INSTRUCTION\);/);
  assert.match(runtime, /boundOutputToCap\(\{ cap: cap \?\? null, reported: packet\.tokenUsage\?\.total \?\? 0, input: inputBound, maxOutput: execution\.maxOutputTokens \}\)/);
  assert.match(runtime, /await write\('usage-cap-bound', \{ cap, reportedTokens: packet\.tokenUsage\?\.total \?\? 0, \.\.\.inputBound, maxOutputTokens: bound\.maxOutputTokens \}\);/);
  assert.match(runtime, /await write\('usage-cap-reached', \{ cap, reportedTokens: packet\.tokenUsage\?\.total \?\? 0, \.\.\.inputBound, modelRequestSent: false \}\);/);
  assert.match(runtime, /return \{ \.\.\.request, contents, usageCap: \{ remainingTokens \} \};/, "a counting route is given the tokens the cap still allows");
  assert.match(runtime, /if \(response\.capBound\) await write\('usage-cap-bound', \{ cap: capInForce, reportedTokens: reportedBefore, \.\.\.response\.capBound \}\);/);
  assert.match(chat, /const prepared = await governed!\.prepare\(request, readReportedTokenCap\(localStorage\), \{ providerCounts: providerCountsInput\(provider\) \}\);/);
});
