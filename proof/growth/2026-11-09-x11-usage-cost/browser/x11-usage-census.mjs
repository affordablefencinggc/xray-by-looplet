// X-11 "Provider usage is capped and reported per operation": a node-level census of the arithmetic and of what a hostile provider's usage numbers can do (wk-b12, 2026-11-09).
// Imports the app's own modules (src/studio/assistant/usageCost.ts, src/lib/assistantAi.server.ts, src/lib/minimaxAi.server.ts); no browser, no server.
//   1  HOSTILE USAGE: the real MiniMax route function (minimaxAiTurn, an injected fetcher) is handed a provider body whose usage numbers are negative, fractional, strings, unsafe, infinite, split wrongly
//      or missing; what the route passes on is compared with a rule written here (a whole non-negative safe integer total passes; input and output pass only when both are whole and add up to it);
//   2  COST: operationCost against an independent exact computation (my own integer arithmetic, written from the row's words "input times the one plus output times the other, summed and rounded UP once;
//      tokens without a split are priced at the higher rate") over a grid, plus six hand-checked anchors;
//   3  CAP ARITHMETIC: boundOutputToCap and reportedCapReached against an independent rule over a grid (room = cap - reported - input; fewer than 1,024 is refused; less than the output limit is a bound);
//   4  THE CEILING: what a task can send when the provider never reports usage, computed by iterating the app's own functions for as many rounds as the default budget allows (a GAP, with its numbers);
//   5  SETTINGS: the cap and the rate read back from damaged or hostile stored values.
//   node x11-usage-census.mjs [--expect-red=<break>]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const redArg = (args.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = redArg !== "";
const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const resultPath = join(import.meta.dirname, `x11-usage-census${red ? "-red-" + redArg : ""}.json`);

// ---- the grids (also used by the predictions below, which are RULES over these grids, written before any red run)
const CAP_GRID = [];
for (const cap of [null, 1000, 5000, 30000, 202000]) for (const reported of [0, 900, 4000, 29000]) for (const input of [0, 500, 3456, 26000]) for (const maxOutput of [1024, 32768]) CAP_GRID.push({ cap, reported, input, maxOutput });
const roomOf = (c) => c.cap === null ? null : c.cap - c.reported - c.input;
const COST_TOKENS = [[5000, 1500, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [333333, 111111, 7], [1000000, 1000000, 0], [123456789, 987654, 321]];
const COST_RATES = [{ in: "3.00", out: "15.00" }, { in: "0.000001", out: "0.000001" }, { in: "2.5", out: "0.1" }, { in: "99999999.999999", out: "0.000001" }, { in: "12.345678", out: "87.654321" }];
const P = (s) => { const [w, f = ""] = s.split("."); return BigInt(w + f.padEnd(6, "0")); };
const expectedCost = ([i, o, u], r) => { const hi = P(r.in) >= P(r.out) ? P(r.in) : P(r.out); const n = BigInt(i) * P(r.in) + BigInt(o) * P(r.out) + BigInt(u) * hi; const t = (n + 10n ** 8n - 1n) / 10n ** 8n; const s = t.toString().padStart(5, "0"); return `${s.slice(0, -4)}.${s.slice(-4)}`; };
const exact = (i, o, u, r) => (BigInt(i) * P(r.in) + BigInt(o) * P(r.out) + BigInt(u) * (P(r.in) >= P(r.out) ? P(r.in) : P(r.out))) % 10n ** 8n === 0n;

// ---- PREDICTIONS (committed before any red run)
const BREAKS = {
  "minimum-output-removed": { file: "src/studio/assistant/usageCost.ts", from: "  if (room < MIN_CAPPED_OUTPUT_TOKENS) {", to: "  if (room < 1) {",
    why: "a capped request is refused only when no room is left at all, not when fewer than 1,024 tokens are left for the answer",
    // RULE: every cap-grid case with a cap set and 1 <= room <= 1023 is now sent (bounded) instead of refused; its check id is "cap-grid-<cap>-<reported>-<input>-<maxOutput>".
    red: () => CAP_GRID.filter((c) => c.cap !== null && roomOf(c) >= 1 && roomOf(c) < 1024).map((c) => `cap-grid-${c.cap}-${c.reported}-${c.input}-${c.maxOutput}`) },
  "round-down": { file: "src/studio/assistant/usageCost.ts", from: "const roundUp = (numerator: bigint) => (numerator + DIVISOR - 1n) / DIVISOR;", to: "const roundUp = (numerator: bigint) => numerator / DIVISOR;",
    why: "a cost is rounded down instead of up",
    // RULE: every cost-grid case whose exact value is not a whole number of ten-thousandths is one unit lower; its id is "cost-grid-<i>-<o>-<u>-<in>-<out>". The anchors that are exact stay green; the two anchors that
    // need rounding up (1 token at 0.000001 per million, and the 7 unsplit tokens) fail too.
    red: () => [...COST_TOKENS.flatMap((t) => COST_RATES.filter((r) => !exact(t[0], t[1], t[2], r)).map((r) => `cost-grid-${t.join("-")}-${r.in}-${r.out}`)), "anchor-one-token-at-a-millionth-rounds-up-to-one-ten-thousandth", "anchor-tokens-without-a-split-are-priced-at-the-higher-rate"] },
  "usage-accepts-fractions": { file: "src/lib/assistantAi.server.ts", from: "const wholeCount = (value: unknown): number | undefined => Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined;",
    to: "const wholeCount = (value: unknown): number | undefined => typeof value === \"number\" && Number.isFinite(value) ? value : undefined;",
    why: "the route passes on any finite number a provider reports as usage",
    // The route then hands the response to the contract's own schema (nonnegative, whole, safe), which refuses it: so for the hostile cases whose number is finite but not a whole non-negative safe integer
    // (negative total, fractional total, a total of 2^53, a negative input beside a positive total) the reply is now REFUSED instead of delivered with no usage. Strings and infinity are still ignored.
    red: () => ["hostile-usage-negative-total-is-ignored-and-the-reply-is-delivered", "hostile-usage-fractional-total-is-ignored-and-the-reply-is-delivered", "hostile-usage-unsafe-total-is-ignored-and-the-reply-is-delivered", "hostile-usage-negative-input-beside-a-positive-total-passes-the-total-only"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const mod = (p) => import(pathToFileURL(join(repoRoot, p)).href);
const U = await mod("src/studio/assistant/usageCost.ts");
const { minimaxAiTurn } = await mod("src/lib/minimaxAi.server.ts");
const { DEFAULT_EXECUTION_BUDGET } = await mod("src/studio/assistant/executionBudget.ts");

const evidence = { schema: "xray.x11.usage-census/v1", mode: red ? "red:" + redArg : "green", startedAt: new Date().toISOString(), node: process.version, break: redArg || null, breakWhy: brk?.why ?? null, predictedRed: brk ? brk.red() : [],
  source: { commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), srcChanges: execFileSync("git", ["status", "--porcelain", "--", "src/studio/assistant", "src/lib"], { cwd: repoRoot, encoding: "utf8" }).trim() }, checks: [], gaps: [], observed: [] };
const check = (id, pass, detail = {}) => { evidence.checks.push({ id, pass: Boolean(pass), ...detail }); if (!pass) console.log(`FAIL ${id} ${JSON.stringify(detail).slice(0, 220)}`); };
const gap = (id, expected, observed) => { evidence.gaps.push({ id, status: "GAP", expected, observed }); console.log(`GAP  ${id}`); };
const observe = (id, value) => { evidence.observed.push({ id, value }); console.log("obs  " + id + " = " + JSON.stringify(value).slice(0, 400)); };

// 1. HOSTILE USAGE through the real route
const env = { MINIMAX_API_KEY: "SYNTH-x11c/census+key=1a2b3c-not-real", XRAY_AI_WEB_ENABLED: "true" };
const routeRequest = JSON.stringify({ schema: "xray.assistant-request/v1", requestId: "5c806de6-124e-4232-925b-0196c1258646", contents: [{ role: "user", parts: [{ text: "Inspect the project" }] }], declarations: [], webSearch: false });
async function viaRoute(usageText) {
  const fetcher = async () => new Response(`{"choices":[{"finish_reason":"stop","message":{"content":"Fine."}}]${usageText === undefined ? "" : `,"usage":${usageText}`}}`, { headers: { "content-type": "application/json" } });
  try { const out = await minimaxAiTurn(routeRequest, { env, fetcher }); return { delivered: true, totalTokens: out.totalTokens, inputTokens: out.inputTokens, outputTokens: out.outputTokens }; } catch (e) { return { delivered: false, error: String(e?.message ?? e).slice(0, 100) }; }
}
const HOSTILE = [
  ["a-normal-split", '{"total_tokens":100,"prompt_tokens":70,"completion_tokens":30}', { totalTokens: 100, inputTokens: 70, outputTokens: 30 }],
  ["a-split-that-does-not-add-up", '{"total_tokens":100,"prompt_tokens":70,"completion_tokens":20}', { totalTokens: 100 }],
  ["negative-total", '{"total_tokens":-5000,"prompt_tokens":1,"completion_tokens":1}', {}],
  ["fractional-total", '{"total_tokens":1.5}', {}],
  ["string-total", '{"total_tokens":"100"}', {}],
  ["null-total", '{"total_tokens":null,"prompt_tokens":5,"completion_tokens":5}', {}],
  ["unsafe-total", '{"total_tokens":9007199254740993}', {}],
  ["infinite-total", '{"total_tokens":1e999}', {}],
  ["negative-input-beside-a-positive-total", '{"total_tokens":100,"prompt_tokens":-10,"completion_tokens":110}', { totalTokens: 100 }],
  ["input-only", '{"total_tokens":100,"prompt_tokens":100}', { totalTokens: 100 }],
  ["a-zero-total", '{"total_tokens":0,"prompt_tokens":0,"completion_tokens":0}', { totalTokens: 0, inputTokens: 0, outputTokens: 0 }],
  ["the-largest-safe-total", '{"total_tokens":9007199254740991}', { totalTokens: 9007199254740991 }],
  ["no-usage-at-all", undefined, {}],
  ["usage-is-not-an-object", '"lots"', {}],
];
for (const [id, text, want] of HOSTILE) {
  const r = await viaRoute(text);
  const got = { ...(r.totalTokens !== undefined ? { totalTokens: r.totalTokens } : {}), ...(r.inputTokens !== undefined ? { inputTokens: r.inputTokens } : {}), ...(r.outputTokens !== undefined ? { outputTokens: r.outputTokens } : {}) };
  const pass = r.delivered && JSON.stringify(got) === JSON.stringify(want);
  const name = id.startsWith("negative-input") ? "hostile-usage-negative-input-beside-a-positive-total-passes-the-total-only" : id === "a-normal-split" || id === "a-split-that-does-not-add-up" || id === "a-zero-total" || id === "the-largest-safe-total" || id === "input-only" || id === "no-usage-at-all" ? "usage-" + id : "hostile-usage-" + id + "-is-ignored-and-the-reply-is-delivered";
  check(name, pass, { sent: text, got: r.delivered ? got : r.error, want });
}

// 2. COST
const mkUsage = (i, o, u) => ({ total: i + o + u, recordedResponses: 1, missingResponses: 0, inputTokens: i, outputTokens: o, splitResponses: i + o > 0 ? 1 : 0 });
for (const t of COST_TOKENS) for (const r of COST_RATES) {
  const [i, o, u] = t, usage = mkUsage(i, o, u);
  const rate = { currency: "AUD", inputPerMillionTokens: r.in, outputPerMillionTokens: r.out, source: "census" };
  const cost = U.operationCost(usage, rate);
  check(`cost-grid-${t.join("-")}-${r.in}-${r.out}`, cost.status === "reported" && cost.amount === expectedCost(t, r), { got: cost.amount, want: expectedCost(t, r) });
}
const anchor = (id, got, want) => check("anchor-" + id, got === want, { got, want });
{ const c = U.operationCost(mkUsage(5000, 1500, 0), { currency: "AUD", inputPerMillionTokens: "3.00", outputPerMillionTokens: "15.00", source: "census" }); anchor("5000-input-and-1500-output-at-3-and-15-is-0.0375", c.amount, "0.0375"); }
{ const c = U.operationCost(mkUsage(1000000, 0, 0), { currency: "AUD", inputPerMillionTokens: "3.00", outputPerMillionTokens: "15.00", source: "census" }); anchor("a-million-input-tokens-at-3-is-exactly-3", c.amount, "3.0000"); }
{ const c = U.operationCost(mkUsage(1, 0, 0), { currency: "AUD", inputPerMillionTokens: "0.000001", outputPerMillionTokens: "0.000001", source: "census" }); anchor("one-token-at-a-millionth-rounds-up-to-one-ten-thousandth", c.amount, "0.0001"); }
{ const c = U.operationCost({ total: 7, recordedResponses: 1, missingResponses: 0 }, { currency: "AUD", inputPerMillionTokens: "3.00", outputPerMillionTokens: "15.00", source: "census" }); // hand check: 7 tokens x 15.00 per million = 0.000105, rounded UP to four decimals = 0.0002 (my first figure, 0.0001, was my arithmetic error)
  anchor("tokens-without-a-split-are-priced-at-the-higher-rate", c.amount, "0.0002"); }
{ const c = U.operationCost({ total: 1000, recordedResponses: 1, missingResponses: 1 }, { currency: "AUD", perMillionTokens: "10", source: "census" }); check("anchor-a-response-without-usage-makes-the-figure-a-minimum", c.status === "minimum" && /^at least|minimum/.test(c.status === "minimum" ? "at least" : ""), { status: c.status }); }
{ const c = U.operationCost({ total: 1000, recordedResponses: 1, missingResponses: 0 }, null); check("anchor-no-rate-shows-tokens-and-no-amount", c.status === "no-rate" && c.amount === undefined && /no rate entered/.test(U.describeCost(c)), { status: c.status, text: U.describeCost(c) }); }
check("anchor-no-response-reported-is-no-usage", U.operationCost(undefined, null).status === "no-usage" && U.operationCost({ total: 0, recordedResponses: 0, missingResponses: 2 }, { currency: "AUD", perMillionTokens: "1", source: "x" }).status === "no-usage", {});
{ let u; for (const r of [{ totalTokens: 10, inputTokens: 6, outputTokens: 4 }, { totalTokens: 20 }, {}, { totalTokens: 5, inputTokens: 9, outputTokens: 9 }]) u = U.addResponseUsage(u, r);
  check("usage-adds-up-across-responses-and-trusts-only-a-split-that-adds-up", u.total === 35 && u.recordedResponses === 3 && u.missingResponses === 1 && u.splitResponses === 1 && u.inputTokens === 6 && u.outputTokens === 4, u); }

// 3. CAP ARITHMETIC
for (const c of CAP_GRID) {
  const b = U.boundOutputToCap({ cap: c.cap, reported: c.reported, input: { basis: "utf8-bytes", inputTokens: c.input }, maxOutput: c.maxOutput });
  const room = roomOf(c);
  const want = c.cap === null ? { send: true, maxOutputTokens: c.maxOutput, bounded: false } : room < 1024 ? { send: false } : room < c.maxOutput ? { send: true, maxOutputTokens: room, bounded: true } : { send: true, maxOutputTokens: c.maxOutput, bounded: false };
  const got = b.send ? { send: true, maxOutputTokens: b.maxOutputTokens, bounded: b.bounded } : { send: false };
  check(`cap-grid-${c.cap}-${c.reported}-${c.input}-${c.maxOutput}`, JSON.stringify(got) === JSON.stringify(want), { got, want });
}
for (const [cap, total, reached] of [[null, 9e9, false], [5000, 4999, false], [5000, 5000, true], [5000, 6000, true], [5000, 0, false]]) check(`cap-reached-${cap}-${total}`, U.reportedCapReached({ total, recordedResponses: 1, missingResponses: 0 }, cap) === reached, {});
check("cap-reached-with-no-usage-is-false", U.reportedCapReached(undefined, 5000) === false, {});

// 4. THE CEILING under omitted usage (a GAP when it exceeds the cap)
{
  const cap = 30000, input = 3456, rounds = DEFAULT_EXECUTION_BUDGET.maxRounds;
  let usage, sent = 0, sentTokens = 0;
  for (let n = 1; n <= rounds; n++) {
    const b = U.boundOutputToCap({ cap, reported: usage?.total ?? 0, input: { basis: "utf8-bytes", inputTokens: input }, maxOutput: DEFAULT_EXECUTION_BUDGET.maxOutputTokens });
    if (!b.send) break;
    sent++; sentTokens += input + b.maxOutputTokens; usage = U.addResponseUsage(usage, {});   // the provider reports nothing
  }
  observe("ceiling-when-the-provider-reports-no-usage", { cap, rounds, requestsTheCapAllows: sent, tokensThoseRequestsMayUse: sentTokens, reportedTotalAtTheEnd: usage?.total ?? 0 });
  if (sent > 1) gap("cap-does-not-stop-a-task-whose-provider-reports-no-usage", "a task is stopped at the cap whatever the provider reports", { cap, requestsAllowed: sent, ceilingTokens: sentTokens, ceilingIsTimesTheCap: Number((sentTokens / cap).toFixed(2)), whatStopsIt: "maxRounds " + rounds + " (execution budget)" });
  else check("cap-stops-a-task-whose-provider-reports-no-usage", true, {});
}

// 5. SETTINGS from damaged or hostile stored values
const store = (v) => ({ getItem: () => v });
for (const [id, stored, want] of [["a-whole-number", "5000", 5000], ["the-smallest", "1000", 1000], ["below-the-smallest", "999", null], ["the-largest", "1000000000", 1000000000], ["above-the-largest", "1000000001", null], ["fractional", "5000.5", null], ["a-string", '"5000"', null], ["negative", "-5000", null], ["damaged-json", "{5000", null], ["nothing-stored", null, null], ["exponent-form", "1e3", 1000]]) check("cap-setting-reads-" + id, U.readReportedTokenCap(store(stored)) === want, { stored, got: U.readReportedTokenCap(store(stored)), want });
const rateOf = (o) => JSON.stringify(o);
const goodBlended = { currency: "AUD", perMillionTokens: "3.00", source: "census" };
for (const [id, rate, ok] of [["a-good-blended-rate", goodBlended, true], ["a-zero-price", { ...goodBlended, perMillionTokens: "0" }, false], ["a-price-of-zeros", { ...goodBlended, perMillionTokens: "0.000000" }, false], ["a-leading-zero", { ...goodBlended, perMillionTokens: "03.00" }, false], ["an-exponent", { ...goodBlended, perMillionTokens: "1e3" }, false], ["a-negative-price", { ...goodBlended, perMillionTokens: "-1" }, false], ["nine-digits", { ...goodBlended, perMillionTokens: "123456789" }, false], ["seven-decimals", { ...goodBlended, perMillionTokens: "1.1234567" }, false], ["a-lower-case-currency", { ...goodBlended, currency: "aud" }, false], ["no-source", { ...goodBlended, source: " " }, false], ["both-kinds-of-price", { ...goodBlended, inputPerMillionTokens: "1", outputPerMillionTokens: "2" }, false], ["a-half-split-rate", { currency: "AUD", inputPerMillionTokens: "1", source: "x" }, false], ["a-good-split-rate", { currency: "AUD", inputPerMillionTokens: "3", outputPerMillionTokens: "15", source: "census" }, true]])
  check("rate-" + id + (ok ? "-is-accepted" : "-is-refused"), U.costRateSchema.safeParse(rate).success === ok, { rate });
check("rate-read-back-from-damaged-storage-is-none", U.readCostRate(store("{nope")) === null && U.readCostRate(store(rateOf({ currency: "AUD", perMillionTokens: "0", source: "x" }))) === null, {});

evidence.counts = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, gaps: evidence.gaps.length };
const failed = evidence.checks.filter((c) => !c.pass).map((c) => c.id).sort();
evidence.failedChecks = failed;
const ok = !brk ? failed.length === 0 : JSON.stringify(failed) === JSON.stringify([...brk.red()].sort());
evidence.finishedAt = new Date().toISOString();
if (original) {
  writeFileSync(original.path, original.bytes);
  const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
  evidence.restored = { [brk.file]: restored };
  evidence.result = ok && restored ? "RED AS EXPECTED" : "UNEXPECTED";
  if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
} else evidence.result = ok ? "PASS" : "FAIL";
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
console.log(`X-11 census ${red ? "(red " + redArg + ") " : ""}${evidence.result} ${JSON.stringify(evidence.counts)}` + (ok ? "" : " failed " + JSON.stringify(failed).slice(0, 600)));
process.exit(evidence.result === "PASS" || evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1);
