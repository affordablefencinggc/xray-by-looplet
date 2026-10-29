import { test } from "node:test";
import assert from "node:assert/strict";
import { AssistantServiceError, assistantAiTurn, assistantAiStatus, allowAssistantRequest, assistantFailure, readAssistantBody } from "./assistantAi.server.ts";
import { assistantRequestSchema, ASSISTANT_LIMITS } from "../studio/assistant/contract.ts";

const env = { GEMINI_API_KEY: "private-unit-fixture-key-not-live", XRAY_AI_WEB_ENABLED: "true" };
const request = { schema: "xray.assistant-request/v1", requestId: "5c806de6-124e-4232-925b-0196c1258646", contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }], declarations: [{ name: "project.inspect", description: "Read current project", parametersJsonSchema: { type: "object", properties: {} } }], webSearch: false };
const reply = (parts: unknown[] = [{ text: "Result" }], metadata?: unknown) => Response.json({ candidates: [{ finishReason: "STOP", content: { role: "model", parts }, groundingMetadata: metadata }] });
const raw = JSON.stringify(request);

test("120 sequential provider requests have no app daily cap and honor selected output budget", async () => {
  let calls = 0;
  const execution = { maxRounds: 128, maxToolCalls: 512, maxOutputTokens: 65536, timeoutMs: 600000, contextTokens: 900000 };
  for (let i = 0; i < 120; i++) {
    const result = await assistantAiTurn(JSON.stringify({ ...request, execution }), { env, fetcher: async (_url, init) => {
      calls++;
      assert.equal(JSON.parse(String(init?.body)).generationConfig.maxOutputTokens, 65536);
      assert.ok(init?.signal && !init.signal.aborted);
      return reply();
    } });
    assert.equal(result.content.parts[0].text, 'Result');
  }
  assert.equal(calls, 120);
});

test("status keeps credentials private and web access opt-in", () => {
  assert.equal(assistantAiStatus({}).available, false);
  assert.equal(assistantAiStatus({ GEMINI_API_KEY: env.GEMINI_API_KEY }).available, false);
  assert.equal(assistantAiStatus({ ...env, XRAY_AI_MODEL: "../invalid" }).available, false);
  assert.equal(JSON.stringify(assistantAiStatus(env)).includes(env.GEMINI_API_KEY), false);
});
test("same-origin check rejects missing evidence, cross-site and sibling origins", () => {
  const req = (headers: Record<string,string>) => new Request("https://xray.test/api/assistant-ai", { method: "POST", headers });
  assert.equal(allowAssistantRequest(req({})), false);
  assert.equal(allowAssistantRequest(req({ origin: "https://other.test" })), false);
  assert.equal(allowAssistantRequest(req({ origin: "https://xray.test", "sec-fetch-site": "cross-site" })), false);
  assert.equal(allowAssistantRequest(req({ origin: "https://xray.test" })), true);
});
test("function declarations and multimodal history reach fixed provider; signatures remain byte-identical", async () => {
  const signed = { functionCall: { name: "project.inspect", args: {}, id: "call-1" }, thoughtSignature: "opaque+/==" };
  const contents = [...request.contents, { role: "model", parts: [signed] }, { role: "user", parts: [{ functionResponse: { name: "project.inspect", id: "call-1", response: { name: "Fixture" } } }, { inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } }] }];
  const result = await assistantAiTurn(JSON.stringify({ ...request, contents }), { env, fetcher: async (url, init) => {
    assert.match(String(url), /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-[\w.-]+:generateContent$/);
    assert.equal(init?.redirect, "error");
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.contents, contents);
    assert.deepEqual(body.tools, [{ functionDeclarations: request.declarations }]);
    assert.equal(body.toolConfig.functionCallingConfig.mode, "AUTO");
    return reply([signed, { thoughtSignature: "another-opaque-signature" }]);
  } });
  assert.equal(result.requestId, request.requestId);
  assert.deepEqual(result.content.parts, [signed, { thoughtSignature: "another-opaque-signature" }]);
});
test("search mode is separate and sources are bounded, deduplicated and safe links", async () => {
  const result = await assistantAiTurn(JSON.stringify({ ...request, declarations: [], webSearch: true }), { env, fetcher: async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.tools, [{ google_search: {} }]); assert.equal(body.toolConfig, undefined);
    return reply([{ text: "Source-supported answer" }], { groundingChunks: [{ web: { title: "Supplier", uri: "https://supplier.test/item" } }, { web: { title: "Duplicate", uri: "https://supplier.test/item" } }, { web: { title: "Bad", uri: "javascript:alert(1)" } }, { web: { title: "Credentials", uri: "https://user:pass@host.test/" } }] });
  } });
  assert.deepEqual(result.sources, [{ title: "Supplier", url: "https://supplier.test/item" }]);
  assert.equal(assistantRequestSchema.safeParse({ ...request, webSearch: true }).success, false);
});
test("invalid envelopes, duplicate tools, malformed images and excessive JSON reject before network", async () => {
  let called = false; const fetcher: typeof fetch = async () => { called = true; return reply(); };
  const invalid = [{ ...request, endpoint: "https://elsewhere.test" }, { ...request, declarations: [request.declarations[0], request.declarations[0]] }, { ...request, contents: [{ role: "user", parts: [{ inlineData: { mimeType: "text/html", data: "abcd" } }] }] }, { ...request, contents: Array(ASSISTANT_LIMITS.contents + 1).fill(request.contents[0]) }];
  for (const r of invalid) await assert.rejects(assistantAiTurn(JSON.stringify(r), { env, fetcher }), /Invalid assistant/);
  let nested: unknown = {}; for (let i=0;i<18;i++) nested={ child:nested };
  assert.equal(assistantRequestSchema.safeParse({ ...request, declarations: [{ ...request.declarations[0], parametersJsonSchema: nested }] }).success,false);
  assert.equal(called,false);
});
test("missing credentials, pre-abort and oversized request make no provider call", async () => {
  let count=0; const fetcher: typeof fetch=async()=>{count++;return reply()};
  await assert.rejects(assistantAiTurn(raw,{env:{},fetcher}),/not configured/);
  await assert.rejects(assistantAiTurn(raw,{env,fetcher,signal:AbortSignal.abort()}),/cancelled/);
  await assert.rejects(assistantAiTurn(" ".repeat(ASSISTANT_LIMITS.requestBytes+1),{env,fetcher}),/12 MB/);
  assert.equal(count,0);
});
test("native parity rejects role misuse, image MIME mismatch, cycles and protected JSON keys",()=>{
  const invalid = [
    {...request,contents:[{role:"user",parts:[{functionCall:{name:"project.inspect",args:{}}}]}]},
    {...request,contents:[{role:"model",parts:[{text:"Model cannot be last"}]}]},
    {...request,contents:[{role:"user",parts:[{inlineData:{mimeType:"image/jpeg",data:"iVBORw0KGgo="}}]}]},
    {...request,declarations:[{...request.declarations[0],parametersJsonSchema:JSON.parse('{"__proto__":{"type":"string"}}')}]},
  ];
  for(const value of invalid)assert.equal(assistantRequestSchema.safeParse(value).success,false);
  const cycle:Record<string,unknown>={};cycle.child=cycle;
  assert.equal(assistantRequestSchema.safeParse({...request,declarations:[{...request.declarations[0],parametersJsonSchema:cycle}]}).success,false);
});
test("provider errors and thrown diagnostics never expose secret values", async () => {
  await assert.rejects(assistantAiTurn(raw,{env,fetcher:async()=>new Response(env.GEMINI_API_KEY,{status:429})}),/HTTP 429/);
  try {await assistantAiTurn(raw,{env,fetcher:async()=>{throw Error(env.GEMINI_API_KEY)}});assert.fail();}catch(e){assert.equal(assistantFailure(e).error.includes(env.GEMINI_API_KEY),false)}
  assert.equal(assistantFailure(Error(env.GEMINI_API_KEY)).error.includes(env.GEMINI_API_KEY),false);
  await assert.rejects(assistantAiTurn(raw,{env,fetcher:async()=>reply([{text:env.GEMINI_API_KEY}])}),/output validation/);
});
test("incomplete, malformed and undeclared function calls fail closed", async()=>{
  const responses=[()=>new Response("bad JSON"),()=>Response.json({candidates:[{finishReason:"MAX_TOKENS",content:{role:"model",parts:[{text:"truncated"}]}}]}),()=>reply([{functionCall:{name:"unlisted",args:{}}}]),()=>reply([{functionResponse:{name:"project.inspect",response:{}}}])];
  for(const make of responses)await assert.rejects(assistantAiTurn(raw,{env,fetcher:async()=>make()}));
});
test("response streaming cap cancels the reader and remains safe",async()=>{
  let cancelled=false;
  const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(new Uint8Array(ASSISTANT_LIMITS.responseBytes+1))},cancel(){cancelled=true}});
  await assert.rejects(assistantAiTurn(raw,{env,fetcher:async()=>new Response(stream)}),/size limit/);
  assert.equal(cancelled,true);
  await assert.rejects(readAssistantBody(new ReadableStream({start(c){c.enqueue(new Uint8Array([255]));c.close()}}),100));
});

test("incomplete response explains length and tool-call failures without exposing provider diagnostics", async () => {
  for (const [finishReason, message] of [["MAX_TOKENS", /response length limit/], ["MALFORMED_FUNCTION_CALL", /invalid tool call/], [env.GEMINI_API_KEY, /incomplete response/]] as const) {
    await assert.rejects(assistantAiTurn(raw, {env, fetcher: async () => Response.json({candidates:[{finishReason, content:{role:"model",parts:[{functionCall:{name:"project.inspect",args:{}}}]}}]})}), error => {
      const failure = assistantFailure(error);
      assert.match(failure.error, message);
      assert.match(failure.error, /previously completed actions remain/);
      assert.equal(failure.error.includes(env.GEMINI_API_KEY), false);
      return true;
    });
  }
});
test("cancellation discards late provider results and releases the single-flight guard",async()=>{
  const controller=new AbortController();let release!:()=>void;
  const pending=assistantAiTurn(raw,{env,signal:controller.signal,fetcher:async()=>{await new Promise<void>(r=>{release=r});return reply()}});
  await assert.rejects(assistantAiTurn(raw,{env,fetcher:async()=>reply()}),/already running/);
  controller.abort();release();await assert.rejects(pending,/cancelled/);
  assert.equal((await assistantAiTurn(raw,{env,fetcher:async()=>reply()})).content.parts[0].text,"Result");
});

test("provider token totals are preserved without inventing absent or invalid usage", async () => {
  for (const tokens of [12345, 0, undefined, -1, 1.5, '12345']) {
    const result = await assistantAiTurn(raw, { env, fetcher: async () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'Result' }] } }],
      usageMetadata: { totalTokenCount: tokens },
    }) });
    assert.equal(result.totalTokens, typeof tokens === 'number' && Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : undefined);
  }
});

// X-10: a reply carrying the key, in any common spelling, is refused; a failure message never carries it.
test("a Gemini reply carrying the key in any spelling is refused, and a failure message is redacted", async () => {
  const key = env.GEMINI_API_KEY;
  for (const form of [key, encodeURIComponent(key), Buffer.from(key).toString("base64")])
    await assert.rejects(() => assistantAiTurn(raw, { env, fetcher: async () => reply([{ text: "key: " + form }]) }), /output validation/);
  const failure = assistantFailure(Object.assign(new Error("x"), {}), env);
  assert.equal(failure.error.includes(key), false);
  const { AssistantServiceError } = await import("./assistantAi.server.ts");
  assert.equal(assistantFailure(new AssistantServiceError(`provider said ${key}`, 502), env).error.includes(key), false, "a service error is redacted before it is returned");
});

// X-10 (second pass): a key that is spaced out, cut across two parts, or only partly sent is refused like the plain one.
test("a Gemini reply that spaces out, splits or partly sends the key is refused", async () => {
  const key = env.GEMINI_API_KEY;
  const disguises: Record<string, unknown[]> = {
    "spaced out": [{ text: "key: " + key.split("").join(" ") }],
    "cut across two parts": [{ text: key.slice(0, 14) }, { text: key.slice(14) }],
    "second half only": [{ text: "tail " + key.slice(-20) }],
    "base32": [{ text: Buffer.from(key).toString("base64").split("").reverse().join("") }],
  };
  for (const [label, parts] of Object.entries(disguises))
    await assert.rejects(() => assistantAiTurn(raw, { env, fetcher: async () => reply(parts) }), /output validation/, label);
  // An ordinary reply still goes through.
  assert.equal((await assistantAiTurn(raw, { env, fetcher: async () => reply([{ text: "The wall is 4000 mm long." }]) })).content.parts[0].text, "The wall is 4000 mm long.");
});

test("a Gemini reply that cuts the key into short pieces across many parts is refused", async () => {
  const pieces = env.GEMINI_API_KEY.match(/.{1,6}/g)!;
  await assert.rejects(() => assistantAiTurn(raw, { env, fetcher: async () => reply(pieces.map(text => ({ text }))) }), /output validation/);
});

// X-11 (second pass): the provider's own input and output counts are passed on only when they add up to the total it reported.
test("a Gemini reply passes on input and output tokens only when they add up to its reported total", async () => {
  const turn = (usageMetadata: unknown) => assistantAiTurn(raw, { env, fetcher: async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text: 'Result' }] } }], usageMetadata }) });
  const withThoughts = await turn({ promptTokenCount: 3000, candidatesTokenCount: 800, thoughtsTokenCount: 200, totalTokenCount: 4000 });
  assert.deepEqual([withThoughts.totalTokens, withThoughts.inputTokens, withThoughts.outputTokens], [4000, 3000, 1000], 'thinking tokens are output');
  const plain = await turn({ promptTokenCount: 3000, candidatesTokenCount: 1000, totalTokenCount: 4000 });
  assert.deepEqual([plain.totalTokens, plain.inputTokens, plain.outputTokens], [4000, 3000, 1000]);
  for (const odd of [
    { promptTokenCount: 3000, candidatesTokenCount: 800, toolUsePromptTokenCount: 500, totalTokenCount: 4300 },
    { promptTokenCount: 3000, candidatesTokenCount: 900, totalTokenCount: 4000 },
    { promptTokenCount: -1, candidatesTokenCount: 4001, totalTokenCount: 4000 },
    { promptTokenCount: '3000', candidatesTokenCount: 1000, totalTokenCount: 4000 },
    { promptTokenCount: 1.5, candidatesTokenCount: 3998.5, totalTokenCount: 4000 },
    { promptTokenCount: 4000, totalTokenCount: 4000 },
  ]) {
    const result = await turn(odd);
    assert.equal(result.totalTokens, 4000 === odd.totalTokenCount ? 4000 : 4300, 'the total is still passed on');
    assert.equal(result.inputTokens, undefined, JSON.stringify(odd));
    assert.equal(result.outputTokens, undefined, JSON.stringify(odd));
  }
  const noTotal = await turn({ promptTokenCount: 3000, candidatesTokenCount: 1000 });
  assert.deepEqual([noTotal.totalTokens, noTotal.inputTokens, noTotal.outputTokens], [undefined, undefined, undefined]);
});

// X-14 (second pass): the route tells the browser whether trying the same request again can help.
test("a Gemini outage or dropped connection is marked retryable; a refusal, a rate limit or a bad answer is not", async () => {
  const outcome = async (fetcher: () => Promise<Response>) => { try { await assistantAiTurn(raw, { env, fetcher }); return null; } catch (error) { return error as InstanceType<typeof AssistantServiceError>; } };
  for (const [status, retryable] of [[500, true], [502, true], [503, true], [504, true], [400, false], [401, false], [403, false], [404, false], [429, false]] as const) {
    const error = await outcome(async () => new Response("provider text", { status }));
    assert.equal(error?.retryable, retryable, "HTTP " + status);
    assert.equal(assistantFailure(error, env).retryable, retryable, "HTTP " + status + " as the route reports it");
  }
  assert.equal((await outcome(async () => { throw new TypeError("fetch failed"); }))?.retryable, true, "a dropped connection");
  assert.equal((await outcome(async () => new Response("not json", { status: 200 })))?.retryable, false, "invalid JSON is a bad answer, not an outage");
  assert.equal((await outcome(async () => Response.json({ candidates: [{ finishReason: "SAFETY" }] })))?.retryable, false, "a blocked answer");
  assert.equal(assistantFailure(new Error("anything else"), env).retryable, false);
});

test("a Gemini body that is not UTF-8 is not marked retryable; a dropped connection still is", async () => {
  const outcome = async (fetcher: () => Promise<Response>) => { try { await assistantAiTurn(raw, { env, fetcher }); return null; } catch (error) { return error as InstanceType<typeof AssistantServiceError>; } };
  assert.equal((await outcome(async () => new Response(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]), { status: 200 })))?.retryable, false);
  assert.equal((await outcome(async () => { throw new TypeError("fetch failed"); }))?.retryable, true);
});

// Review finding 10 (X-11): under a usage cap the Gemini route asks Gemini to count the request's input before sending it, and the
// answer may use only what the cap leaves after that count. Gemini's own count is the basis; it is returned with the response.
const capped = (remainingTokens: number, extra: object = {}) => JSON.stringify({ ...request, execution: { maxRounds: 8, maxToolCalls: 8, maxOutputTokens: 32768, timeoutMs: 60000, contextTokens: 200000 }, usageCap: { remainingTokens }, ...extra });
test("finding 10: with a cap, Gemini counts the input first and the answer may use only what the cap leaves after that count", async () => {
  const calls: Array<{ url: string; body: any }> = [];
  const result: any = await assistantAiTurn(capped(30_000), { env, fetcher: async (url, init) => {
    const body = JSON.parse(String(init?.body)); calls.push({ url: String(url), body });
    if (String(url).endsWith(":countTokens")) return Response.json({ totalTokens: 26_545 });
    return Response.json({ candidates: [{ finishReason: "STOP", content: { role: "model", parts: [{ text: "Result" }] } }], usageMetadata: { totalTokenCount: 30_000, promptTokenCount: 26_545, candidatesTokenCount: 3_455 } });
  } });
  assert.deepEqual(calls.map((c) => c.url.split(":").at(-1)), ["countTokens", "generateContent"]);
  const counted = calls[0].body.generateContentRequest, sent = calls[1].body;
  assert.deepEqual(counted.contents, sent.contents, "the count is of the same contents that are sent");
  assert.deepEqual(counted.systemInstruction.parts, sent.systemInstruction.parts.slice(0, -1), "and of the same system instruction; the limit sentence is a part of its own");
  // The limit sentence is counted by its bytes at the largest value it can take (30,000), on top of Gemini's count.
  const sentenceBytes = new TextEncoder().encode("Usage cap: the answer to this request may use at most 30,000 tokens.").length;
  const input = 26_545 + sentenceBytes, max = 30_000 - input;
  assert.equal(sent.generationConfig.maxOutputTokens, max);
  assert.ok(26_545 + sentenceBytes + sent.generationConfig.maxOutputTokens <= 30_000);
  assert.equal(sent.systemInstruction.parts.at(-1).text, `Usage cap: the answer to this request may use at most ${max.toLocaleString("en-US")} tokens.`);
  assert.deepEqual(result.capBound, { basis: "provider-count", inputTokens: input, maxOutputTokens: max, images: 0, guaranteed: true });
});

test("finding 10: when Gemini's count leaves less than an answer needs, nothing is sent and the refusal says so in numbers", async () => {
  const urls: string[] = [];
  await assert.rejects(assistantAiTurn(capped(28_000), { env, fetcher: async (url) => { urls.push(String(url)); return Response.json({ totalTokens: 27_500 }); } }),
    (error: any) => error.status === 409 && error.retryable === false && error.detail?.capRefusal?.basis === "provider-count"
      && error.message.includes(`input is ${(27_500 + new TextEncoder().encode("Usage cap: the answer to this request may use at most 28,000 tokens.").length).toLocaleString("en-US")} tokens (the provider's own count)`) && /Nothing was sent\.$/.test(error.message));
  assert.deepEqual(urls.map((u) => u.split(":").at(-1)), ["countTokens"]);
});

test("finding 10: if Gemini cannot count, the bound is the request's size in bytes, and that basis is returned", async () => {
  const result: any = await assistantAiTurn(capped(300_000), { env, fetcher: async (url, init) => {
    if (String(url).endsWith(":countTokens")) return new Response("busy", { status: 503 });
    return reply();
  } });
  assert.equal(result.capBound.basis, "utf8-bytes");
  assert.ok(result.capBound.inputTokens > 1024 && result.capBound.maxOutputTokens === Math.min(32_768, 300_000 - result.capBound.inputTokens));
});

test("finding 10: grounded web search adds input Gemini does not count beforehand, so that bound is not guaranteed", async () => {
  const result: any = await assistantAiTurn(capped(300_000, { declarations: [], webSearch: true }), { env, fetcher: async (url) => String(url).endsWith(":countTokens") ? Response.json({ totalTokens: 900 }) : reply() });
  assert.deepEqual([result.capBound.basis, result.capBound.guaranteed], ["provider-count", false]);
});
