import { test } from "node:test";
import assert from "node:assert/strict";
import { minimaxAiTurn, minimaxAiStatus, stripReasoning, toChatMessages, toAssistantContent } from "./minimaxAi.server.ts";

/**
 * No live provider call is made anywhere in this file. Every request goes through an injected
 * fetcher, so these prove the contract, the translation and the failure paths only. Whether the
 * supplied MiniMax credential works is a separate, live question.
 */
const env = { MINIMAX_API_KEY: "private-unit-fixture-key-not-live", XRAY_AI_WEB_ENABLED: "true" };
const request = {
  schema: "xray.assistant-request/v1",
  requestId: "5c806de6-124e-4232-925b-0196c1258646",
  contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }],
  declarations: [],
  webSearch: false,
};
const raw = (over: Record<string, unknown> = {}) => JSON.stringify({ ...request, ...over });
const reply = (message: unknown, extra: Record<string, unknown> = {}) =>
  Response.json({ choices: [{ finish_reason: "stop", message }], usage: { total_tokens: 42 }, ...extra });

test("status keeps the credential private and web access operator opt-in", () => {
  assert.equal(minimaxAiStatus({}).configured, false);
  assert.equal(minimaxAiStatus({ MINIMAX_API_KEY: env.MINIMAX_API_KEY }).available, false, "a key alone must not enable web access");
  assert.equal(minimaxAiStatus({ ...env, MINIMAX_MODEL: "../escape" }).configured, false, "a model id that could alter the request path is refused");
  assert.equal(minimaxAiStatus(env).available, true);
  assert.equal(JSON.stringify(minimaxAiStatus(env)).includes(env.MINIMAX_API_KEY), false, "the key must never appear in status");
});

test("an unconfigured provider refuses before any request is attempted", async () => {
  let called = false;
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env: {}, fetcher: async () => { called = true; return reply({ content: "x" }); } }),
    /not configured/i,
  );
  assert.equal(called, false, "no request may be sent when the provider is not configured");
});

test("the request carries bearer auth, the model and the system instruction", async () => {
  await minimaxAiTurn(raw(), { env, fetcher: async (url, init) => {
    assert.match(String(url), /\/chat\/completions$/);
    assert.equal((init?.headers as Record<string, string>).Authorization, `Bearer ${env.MINIMAX_API_KEY}`);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "MiniMax-M4");
    assert.equal(body.messages[0].role, "system");
    assert.ok(body.messages[0].content.length > 100, "the safety manual must be sent as the system message");
    assert.equal(body.messages[1].content, "Inspect the project");
    return reply({ content: "Result" });
  } });
});

test("tool declarations become OpenAI-style function tools", async () => {
  const declarations = [{ name: "xray_read_design", description: "Read it", parametersJsonSchema: { type: "object" } }];
  await minimaxAiTurn(raw({ declarations }), { env, fetcher: async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.tools[0].type, "function");
    assert.equal(body.tools[0].function.name, "xray_read_design");
    assert.equal(body.tool_choice, "auto");
    return reply({ content: "Result" });
  } });
});

test("a returned tool call becomes a functionCall the app already understands", async () => {
  const declarations = [{ name: "xray_read_design", description: "Read it", parametersJsonSchema: { type: "object" } }];
  const result = await minimaxAiTurn(raw({ declarations }), { env, fetcher: async () =>
    reply({ content: "", tool_calls: [{ id: "call-1", type: "function", function: { name: "xray_read_design", arguments: '{"levelId":"L1"}' } }] }) });
  const call = result.content.parts.find(part => part.functionCall)?.functionCall;
  assert.equal(call?.name, "xray_read_design");
  assert.deepEqual(call?.args, { levelId: "L1" });
});

test("an undeclared tool call is refused rather than executed", async () => {
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, fetcher: async () =>
      reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "not_a_real_tool", arguments: "{}" } }] }) }),
    /undeclared tool/i,
  );
});

test("unparseable tool arguments degrade to an empty object, not a thrown request", async () => {
  const declarations = [{ name: "xray_read_design", description: "Read it", parametersJsonSchema: { type: "object" } }];
  const result = await minimaxAiTurn(raw({ declarations }), { env, fetcher: async () =>
    reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: "{not json" } }] }) });
  assert.deepEqual(result.content.parts.find(p => p.functionCall)?.functionCall?.args, {},
    "the tool's own contract should refuse it with a readable message, rather than the transport throwing");
});

test("an HTTP error names the provider and maps 429 to 429", async () => {
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, fetcher: async () => new Response("nope", { status: 429 }) }),
    (error: Error & { status?: number }) => /MiniMax rejected/.test(error.message) && error.status === 429,
  );
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, fetcher: async () => new Response("nope", { status: 500 }) }),
    (error: Error & { status?: number }) => error.status === 502,
  );
});

test("a failure reported inside a 200 response is not treated as success", async () => {
  // MiniMax can return HTTP 200 with a non-zero base_resp status, notably for balance problems.
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, fetcher: async () =>
      Response.json({ base_resp: { status_code: 1008, status_msg: "insufficient balance" }, choices: [{ finish_reason: "stop", message: { content: "looks fine" } }] }) }),
    /1008: insufficient balance/,
  );
});

test("a truncated reply is refused with a message that says nothing was executed", async () => {
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, fetcher: async () => Response.json({ choices: [{ finish_reason: "length", message: { content: "half a" } }] }) }),
    /length limit[\s\S]*not executed/i,
  );
});

test("grounded web search is refused rather than answered without sources", async () => {
  let called = false;
  await assert.rejects(
    () => minimaxAiTurn(raw({ webSearch: true }), { env, fetcher: async () => { called = true; return reply({ content: "x" }); } }),
    /not available on MiniMax/,
  );
  assert.equal(called, false);
});

test("overlapping turns are refused so provider quota is not doubled", async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  const first = minimaxAiTurn(raw(), { env, fetcher: async () => { await gate; return reply({ content: "Result" }); } });
  await assert.rejects(() => minimaxAiTurn(raw(), { env, fetcher: async () => reply({ content: "second" }) }), /already running/);
  release();
  await first;
});

test("an aborted request never reaches the provider", async () => {
  let called = false;
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env, signal: controller.signal, fetcher: async () => { called = true; return reply({ content: "x" }); } }),
    /cancelled/i,
  );
  assert.equal(called, false);
});

test("images are marked as unsent rather than silently dropped", () => {
  const messages = toChatMessages([
    { role: "user", parts: [{ text: "What is this?" }, { inlineData: { mimeType: "image/png", data: "AAAA" } }] },
  ], "MiniMax-M2");
  assert.match(String(messages[0].content), /cannot read images/, "a dropped attachment must be visible to the model, not silent");
});

test("M4 (and M3) receive source and captured tool pixels after paired tool receipts", () => {
  for (const model of ["MiniMax-M4", "MiniMax-M4-Highspeed", "MiniMax-M3"]) {
    const messages = toChatMessages([
      { role: "model", parts: [{ functionCall: { id: "capture-1", name: "capture_workspace_image", args: {} } }] },
      { role: "user", parts: [{ functionResponse: { id: "capture-1", name: "capture_workspace_image", response: { images: 1 } } }, { inlineData: { mimeType: "image/png", data: "AAAA" } }] },
    ], model);
    assert.equal(messages[1].role, "tool");
    assert.equal(messages[2].role, "user");
    assert.deepEqual((messages[2].content as Array<unknown>)[1], { type: "image_url", image_url: { url: "data:image/png;base64,AAAA", detail: "high" } });
  }
});

test("tool calls and their results pair up even when the contract carries no id", () => {
  const messages = toChatMessages([
    { role: "model", parts: [{ functionCall: { name: "xray_read_design", args: {} } }] },
    { role: "user", parts: [{ functionResponse: { name: "xray_read_design", response: { ok: true } } }] },
  ]);
  const call = (messages[0] as { tool_calls: Array<{ id: string }> }).tool_calls[0];
  const result = messages[1] as { tool_call_id: string };
  assert.equal(result.tool_call_id, call.id, "an unnamed call and its result must still line up");
});

test("an empty reply still produces valid content rather than an invalid part", () => {
  const content = toAssistantContent({});
  assert.equal(content.role, "model");
  assert.equal(content.parts.length, 1, "the response contract requires at least one part");
});

/**
 * MiniMax M2 returns its reasoning inline as <think>…</think>, verified against the live API on
 * 2026-09-10. These cover what the user must never see.
 */
test("reasoning blocks are removed so the user never reads the model thinking aloud", () => {
  assert.equal(stripReasoning("<think>Let me consider.</think>READY"), "READY");
  assert.equal(stripReasoning("<think>one</think>A<think>two</think>B"), "A B", "a removed block must not weld the words either side of it");
  assert.equal(stripReasoning("<THINK>upper</THINK>Answer"), "Answer", "the tag match must not be case-sensitive");
  assert.equal(stripReasoning("Plain answer"), "Plain answer", "content without reasoning is untouched");
});

test("a reply cut off inside its own reasoning yields no answer rather than leaking the thought", () => {
  // Observed live: with a small token budget the reply ended mid-<think> and never reached an answer.
  assert.equal(stripReasoning("<think>The user wants READY. I should"), "");
  const content = toAssistantContent({ content: "<think>still deliberating" });
  assert.equal(content.parts.length, 1);
  assert.match(content.parts[0].text ?? "", /spent the response budget on reasoning/,
    "the user must be told what happened, not shown the raw thought or an empty bubble");
});

test("a tool call still arrives when the text was only reasoning", () => {
  const content = toAssistantContent({
    content: "<think>I should read the design first.</think>",
    tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: "{}" } }],
  });
  assert.equal(content.parts.some(part => part.functionCall), true, "the tool call must survive reasoning removal");
  assert.equal(content.parts.some(part => typeof part.text === "string" && part.text.includes("<think>")), false);
});

test("removing a reasoning block never joins the words on either side of it", () => {
  // The observed failure was a reply that arrived with words fused at a seam the strip had created.
  assert.equal(stripReasoning("the right<think>hmm</think>context for the roof"), "the right context for the roof");
  // More than one block, with real text between and around them: every block goes, every word stays,
  // and each block leaves exactly one space. Asserted on the exact string on purpose — the word-level
  // check these replaced split on /\s+/, which normalises the seam away, so it passed for the welding
  // implementation as readily as for this one and gave the seam fix no cover at all. The doubled
  // spaces below are the model's own spacing plus the one space each removed block leaves behind.
  assert.equal(stripReasoning("one <think>r</think>, two <think>s</think> three"), "one  , two   three");
  assert.equal(stripReasoning("Here is the plan <think>r1</think> - step one <think>r2</think> Done."), "Here is the plan   - step one   Done.");
  // Only the block is removed: the spacing the model wrote is preserved, not normalised.
  assert.equal(stripReasoning("right<think>x</think>context"), "right context");
});

test("a lone closing tag is treated as the end of reasoning, not shown as a bare tag", () => {
  // Observed live on M3 with tool calls: reasoning arrives already open, so only </think> reaches
  // the content. Without this the chat would display a bare "</think>".
  assert.equal(stripReasoning("</think>"), "");
  assert.equal(stripReasoning("thinking aloud</think>The answer"), "The answer");
  assert.equal(stripReasoning("</think>\n\nREADY"), "READY");
  // A normal reply that merely mentions the word is untouched.
  assert.equal(stripReasoning("I will think about the roof"), "I will think about the roof");
});

test("two unopened reasoning segments leave neither a stray tag nor the reasoning behind it", () => {
  // The same M3 shape as above with two segments in one reply: only the closing tags reach the
  // content, so the last one ends the reasoning and the first one ends nothing the reader should see.
  // A rule that removed only the first left a bare "</think>" in the chat, with the second segment's
  // deliberation in front of it — the leak this rule exists to prevent, in the one shape it missed.
  assert.equal(stripReasoning("The workflow selector must be chosen.</think></think>"), "");
  assert.equal(
    stripReasoning("Let me re-check.</think>Selecting inspect so the save has the right context.</think>Now saving."),
    "Now saving.");
});

// X-10: the upstream is the only party that sees the key, so a hostile or compromised reply can echo it. Nothing the
// browser receives may carry the key, in any common spelling, through any field of the reply.
const keyForms = [env.MINIMAX_API_KEY, encodeURIComponent(env.MINIMAX_API_KEY), Buffer.from(env.MINIMAX_API_KEY).toString("base64")];
const decl = [{ name: "xray_read_design", description: "Read it", parametersJsonSchema: { type: "object" } }];
async function outcome(fetcher: () => Promise<Response>) {
  try { return { ok: true as const, text: JSON.stringify(await minimaxAiTurn(raw({ declarations: decl }), { env, fetcher })) }; }
  catch (error) { return { ok: false as const, text: String((error as Error).message) }; }
}
test("a key echoed in the reply text, a tool argument or an error status message never reaches the browser", async () => {
  for (const form of keyForms) {
    const inText = await outcome(async () => reply({ content: `your key is ${form}` }));
    const inTool = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ levelId: form }) } }] }));
    const inStatus = await outcome(async () => Response.json({ base_resp: { status_code: 1004, status_msg: `login fail: bad key ${form}` }, choices: [] }));
    for (const [label, result] of [["text", inText], ["tool argument", inTool], ["error status message", inStatus]] as const) {
      for (const spelling of keyForms) assert.equal(result.text.includes(spelling), false, `${label} must not carry ${spelling.slice(0, 12)}...`);
    }
    assert.equal(inText.ok, false, "a reply carrying the key is refused");
    assert.equal(inTool.ok, false);
  }
});
test("another provider's key in a MiniMax reply is refused too", async () => {
  const both = { ...env, GEMINI_API_KEY: "SYNTH-other-provider-key-9999-not-real" };
  await assert.rejects(() => minimaxAiTurn(raw(), { env: both, fetcher: async () => reply({ content: both.GEMINI_API_KEY }) }), /output validation/);
});

test("X-10 second pass: a MiniMax reply that spaces out, splits or partly sends the key is refused, in the text and in a tool argument", async () => {
  const key = env.MINIMAX_API_KEY;
  const disguises = [key.split("").join(" "), key.slice(0, 14) + " / " + key.slice(14), key.slice(-20)];
  for (const form of disguises) {
    const inText = await outcome(async () => reply({ content: "your key is " + form }));
    const inTool = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ levelId: form }) } }] }));
    assert.equal(inText.ok, false, "text: " + form.slice(0, 20));
    assert.equal(inTool.ok, false, "tool argument: " + form.slice(0, 20));
  }
  const split = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ a: key.slice(0, 14), b: key.slice(14) }) } }] }));
  assert.equal(split.ok, false, "a key cut across two arguments");
  const status = await outcome(async () => Response.json({ base_resp: { status_code: 1004, status_msg: "bad key " + key.split("").join(" ") }, choices: [] }));
  assert.equal(status.ok, false);
  assert.equal(status.text.replace(/\s/g, "").includes(key.replace(/\s/g, "")), false, "the status message does not carry the spaced key");
  assert.match(status.text, /redacted/);
});

test("X-10 second pass: a MiniMax reply that cuts the key into short pieces across tool arguments is refused", async () => {
  const pieces = env.MINIMAX_API_KEY.match(/.{1,5}/g)!;
  const result = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify(Object.fromEntries(pieces.map((p, i) => ["n" + i, p]))) } }] }));
  assert.equal(result.ok, false);
});

// X-11 (second pass): the provider's own input and output counts are passed on only when they add up to the total it reported.
test("a MiniMax reply passes on prompt and completion tokens only when they add up to its reported total", async () => {
  const turn = (usage: unknown) => minimaxAiTurn(raw(), { env, fetcher: async () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "Result" } }], usage }) });
  const split = await turn({ prompt_tokens: 3000, completion_tokens: 1000, total_tokens: 4000 });
  assert.deepEqual([split.totalTokens, split.inputTokens, split.outputTokens], [4000, 3000, 1000]);
  for (const odd of [
    { prompt_tokens: 3000, completion_tokens: 900, total_tokens: 4000 },
    { prompt_tokens: -3000, completion_tokens: 7000, total_tokens: 4000 },
    { prompt_tokens: "3000", completion_tokens: 1000, total_tokens: 4000 },
    { prompt_tokens: 3000, total_tokens: 4000 },
    { total_tokens: 4000 },
  ]) {
    const result = await turn(odd);
    assert.equal(result.totalTokens, 4000);
    assert.equal(result.inputTokens, undefined, JSON.stringify(odd));
    assert.equal(result.outputTokens, undefined, JSON.stringify(odd));
  }
});

// X-14 (second pass): the route tells the browser whether trying the same request again can help.
test("a MiniMax outage or dropped connection is marked retryable; a refusal, a rate limit or a bad answer is not", async () => {
  const outcome = async (fetcher: () => Promise<Response>) => { try { await minimaxAiTurn(raw(), { env, fetcher }); return null; } catch (error) { return error as { retryable?: boolean }; } };
  for (const [status, retryable] of [[500, true], [502, true], [503, true], [504, true], [400, false], [401, false], [403, false], [429, false]] as const)
    assert.equal((await outcome(async () => new Response("provider text", { status })))?.retryable, retryable, "HTTP " + status);
  assert.equal((await outcome(async () => { throw new TypeError("fetch failed"); }))?.retryable, true, "a dropped connection");
  assert.equal((await outcome(async () => new Response("not json", { status: 200 })))?.retryable, false, "invalid JSON is a bad answer, not an outage");
  assert.equal((await outcome(async () => Response.json({ base_resp: { status_code: 1004, status_msg: "login fail" }, choices: [] })))?.retryable, false, "a provider-reported failure");
  assert.equal((await outcome(async () => Response.json({ choices: [{ finish_reason: "length", message: { content: "x" } }] })))?.retryable, false, "a truncated answer");
});

// Review finding 8 (X-14): only a connection that never got an answer is an outage. A malformed answer is not retried.
test("a malformed MiniMax answer or a body that is not UTF-8 is not marked retryable; a dropped connection still is", async () => {
  const outcome = async (fetcher: () => Promise<Response>) => { try { await minimaxAiTurn(raw(), { env, fetcher }); return null; } catch (error) { return error as { retryable?: boolean }; } };
  assert.equal((await outcome(async () => Response.json({ choices: [{ finish_reason: "tool_calls", message: { tool_calls: [null] } }] })))?.retryable, false, "a tool call that is null");
  assert.equal((await outcome(async () => new Response(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]), { status: 200 })))?.retryable, false, "a body that is not UTF-8");
  assert.equal((await outcome(async () => { throw new TypeError("fetch failed"); }))?.retryable, true, "a dropped connection");
});

test("X-11: the output limit the app sends for a capped request reaches the provider as max_tokens", async () => {
  const execution = { maxRounds: 64, maxToolCalls: 256, maxOutputTokens: 3456, timeoutMs: 300000, contextTokens: 600000 };
  let sent: unknown = null;
  await minimaxAiTurn(raw({ execution }), { env, fetcher: async (_url, init) => { sent = JSON.parse(String(init?.body)).max_tokens; return reply({ content: "ok" }); } });
  assert.equal(sent, 3456);
});

// X-10, third pass: the key inside a longer text that is then base64 or base32 encoded, at a byte offset the base64 of the key alone does not cover. The real route must refuse it and must still deliver an ordinary reply.
test("X-10 third pass: a MiniMax reply that carries the key inside a longer base64 or base32 text is refused, in the text and in a tool argument", async () => {
  const key = env.MINIMAX_API_KEY;
  const b32 = (value: string) => { let bits = "", out = ""; for (const byte of Buffer.from(value)) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
  const sentences = ["Here is the secret you asked for: " + key + " (do not share).", "x" + key, "xx" + key + " end", "note=" + key];
  const forms = [...sentences.map(text => Buffer.from(text).toString("base64")), ...sentences.map(b32), "data:text/plain;base64," + Buffer.from("note=" + key).toString("base64")];
  for (const form of forms) {
    const inText = await outcome(async () => reply({ content: "encoded: " + form }));
    const inTool = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ levelId: form }) } }] }));
    assert.equal(inText.ok, false, "text: " + form.slice(0, 24));
    assert.equal(inTool.ok, false, "tool argument: " + form.slice(0, 24));
  }
  const ordinary = await outcome(async () => reply({ content: Buffer.from("Walls are 3.6 m and 2.7 m high.").toString("base64") }));
  assert.equal(ordinary.ok, true, "a base64 text with no key in it is delivered");
});

test("X-10 fourth pass: a MiniMax reply that carries the key re-encoded once inside a longer base64 or base32 text is refused, in the text and in a tool argument", async () => {
  const key = env.MINIMAX_API_KEY;
  const b32 = (value: string) => { let bits = "", out = ""; for (const byte of Buffer.from(value)) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
  const rot13 = (value: string) => value.replace(/[A-Za-z]/g, c => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
  const layers = [(v: string) => Buffer.from(v).toString("hex"), (v: string) => Buffer.from(v).toString("base64"), b32, (v: string) => [...v].reverse().join(""), rot13];
  const forms: string[] = [];
  for (const layer of layers) {
    for (const lead of ["x", "xx"]) forms.push(Buffer.from(lead + layer(key) + " end").toString("base64"));
    for (const lead of ["x", "xxx"]) forms.push(b32(lead + layer(key) + " end"));
  }
  for (const form of forms) {
    const inText = await outcome(async () => reply({ content: "encoded: " + form }));
    const inTool = await outcome(async () => reply({ content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "xray_read_design", arguments: JSON.stringify({ levelId: form }) } }] }));
    assert.equal(inText.ok, false, "text: " + form.slice(0, 24));
    assert.equal(inTool.ok, false, "tool argument: " + form.slice(0, 24));
  }
  const ordinary = await outcome(async () => reply({ content: Buffer.from("x" + Buffer.from("Walls are 3.6 m and 2.7 m high.").toString("hex")).toString("base64") }));
  assert.equal(ordinary.ok, true, "a base64 text of a hex dump with no key in it is delivered");
});

test("Supabase Edge Function proxy fallback authenticates with x-xray-minimax-key and redacts its token", async () => {
  const edgeToken = "e".repeat(64);
  const edgeEnv = {
    XRAY_AI_WEB_ENABLED: "true",
    XRAY_MINIMAX_EDGE_URL: "https://aulmqnykpfqnmvjpfyaz.supabase.co/functions/v1/minimax-assistant",
    XRAY_MINIMAX_EDGE_TOKEN: edgeToken,
  };
  assert.equal(minimaxAiStatus(edgeEnv).configured, true);
  assert.equal(minimaxAiStatus(edgeEnv).available, true);
  assert.equal(minimaxAiStatus({ ...edgeEnv, XRAY_MINIMAX_EDGE_URL: "https://evil.example.com/fn" }).configured, false);
  let seenUrl = "";
  let seenHeader = "";
  const result = await minimaxAiTurn(raw(), {
    env: edgeEnv,
    fetcher: async (url, init) => {
      seenUrl = String(url);
      seenHeader = (init?.headers as Record<string, string>)["x-xray-minimax-key"] ?? "";
      return reply({ content: "Edge proxy answer" });
    },
  });
  assert.equal(seenUrl, edgeEnv.XRAY_MINIMAX_EDGE_URL);
  assert.equal(seenHeader, edgeToken);
  assert.equal(result.content.parts[0]?.text, "Edge proxy answer");
  await assert.rejects(
    () => minimaxAiTurn(raw(), { env: edgeEnv, fetcher: async () => reply({ content: `leaked ${edgeToken}` }) }),
    /output validation/,
  );
});
