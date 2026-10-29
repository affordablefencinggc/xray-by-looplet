// X-11: a cap on reported tokens also bounds the next request: its answer may not use more of the cap than is left after the tokens
// already reported and the request's own estimated input, and a request that would leave too little is not sent.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boundOutputToCap, MIN_CAPPED_OUTPUT_TOKENS } from "./usageCost.ts";

test("with no cap the request keeps its own output limit", () => {
  assert.deepEqual(boundOutputToCap({ cap: null, reported: 0, estimatedInput: 12_000, maxOutput: 32_768 }), { send: true, maxOutputTokens: 32_768, bounded: false });
});

test("the first request of a task is bounded too: the answer may use only what the cap leaves after the estimated input", () => {
  assert.deepEqual(boundOutputToCap({ cap: 20_000, reported: 0, estimatedInput: 12_000, maxOutput: 32_768 }), { send: true, maxOutputTokens: 8_000, bounded: true });
  assert.deepEqual(boundOutputToCap({ cap: 100_000, reported: 0, estimatedInput: 12_000, maxOutput: 32_768 }), { send: true, maxOutputTokens: 32_768, bounded: false });
});

test("later requests subtract what the provider has already reported", () => {
  assert.deepEqual(boundOutputToCap({ cap: 30_000, reported: 14_000, estimatedInput: 12_000, maxOutput: 32_768 }), { send: true, maxOutputTokens: 4_000, bounded: true });
});

test("a request that would leave fewer than the minimum answer allowance is not sent, and says why in numbers", () => {
  const result = boundOutputToCap({ cap: 20_000, reported: 7_500, estimatedInput: 12_000, maxOutput: 32_768 });
  assert.equal(result.send, false);
  assert.equal(MIN_CAPPED_OUTPUT_TOKENS, 1024);
  assert.equal(!result.send && result.reason, "this request is estimated at 12,000 input tokens; with the 7,500 tokens the provider has already reported for this task, that leaves 500 of your cap of 20,000 for the answer, fewer than the 1,024 an answer needs");
  assert.equal(boundOutputToCap({ cap: 20_000, reported: 20_000, estimatedInput: 0, maxOutput: 32_768 }).send, false);
});

test("the runtime bounds every provider request to the cap and saves the bound in the task record", () => {
  const runtime = readFileSync(new URL("./workPacketRuntime.ts", import.meta.url), "utf8");
  const chat = readFileSync(new URL("./useAssistantChat.ts", import.meta.url), "utf8");
  assert.match(runtime, /const bound = boundOutputToCap\(\{ cap: cap \?\? null, reported: packet\.tokenUsage\?\.total \?\? 0, estimatedInput: estimatedInputTokens\(contents\), maxOutput: execution\.maxOutputTokens \}\);/);
  assert.match(runtime, /await write\('usage-cap-bound', \{ cap, reportedTokens: packet\.tokenUsage\?\.total \?\? 0, estimatedInputTokens: estimatedInputTokens\(contents\), maxOutputTokens: bound\.maxOutputTokens \}\);/);
  assert.match(chat, /const prepared = await governed!\.prepare\(request, readReportedTokenCap\(localStorage\)\);/);
});
