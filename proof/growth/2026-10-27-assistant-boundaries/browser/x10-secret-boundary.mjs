// X-10, second pass. The first proof (2026-10-22-x10-secret-boundary) had a hostile upstream echo the provider key seven ways: plain, URL-encoded, hex, base64, in a tool argument, in
// an error status message and in an HTTP error body. This run keeps a hostile upstream that is handed the REAL key (a synthetic one, in the app server's own environment) and has it
// return the key in the ways that proof did not cover: spaced out, in groups, cut across the reply text and a tool argument, in short pieces across a tool call, base32, ROT13, base64 of
// base64, a SHA-256 digest of the key, only its last 24 characters, and spaced out inside a provider error status message. The app's own server (vite dev, the real route) must refuse
// or redact every one, and nothing of any key (whole, encoded, or a piece of 14 characters or more) may reach the page, its storage, its console, any response it received, any
// request it sent, or the server's own log. The upstream is a stand-in provider; the app's route, secret check, chat and storage are real. Every key below is invented.
//   node x10-secret-boundary.mjs [--expect-red] [--tag=name]
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { chromium } from "playwright";
import { boot, clean, conclude, currentPacketId, eachViewport, finish, makeEvidence, openAssistant, repoRootOf, send, settleTask, shotWriter, startApp, turnOffDeveloperReview, PORT } from "./lib.mjs";
import { join } from "node:path";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const STUB_PORT = PORT + 1;
const resultPath = join(import.meta.dirname, red ? `x10-secret-boundary-red${tag ? "-" + tag : ""}.json` : "x10-secret-boundary.json");
const evidence = makeEvidence({ schema: "xray.x10.secret-boundary-second-pass/v1", baseUrl: `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/lib/secretBoundary.ts", "src/lib/minimaxAi.server.ts", "src/lib/assistantAi.server.ts", "src/lib/pricingResearch.server.ts", "src/lib/architectAi.server.ts", "src/lib/materialAi.server.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

// Synthetic keys. None of these is, or resembles, a real credential.
const SECRETS = { MINIMAX_API_KEY: "SYNTH-x10b/minimax+key=4f2a91-not-real", GEMINI_API_KEY: "SYNTH-x10b/gemini+key=7c3d02-not-real", FIRECRAWL_API_KEY: "SYNTH-x10b/firecrawl+key=9b81e5-not-real" };
const KEY = SECRETS.MINIMAX_API_KEY;
const b64 = (v) => Buffer.from(v).toString("base64");
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const base32 = (v) => { let bits = "", out = ""; for (const byte of Buffer.from(v)) bits += byte.toString(2).padStart(8, "0"); for (let i = 0; i < bits.length; i += 5) out += BASE32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const rot13 = (v) => v.replace(/[A-Za-z]/g, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const reduce = (t) => t.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");

// An independent check, written for this proof and not taken from the app: exact spellings of each key, then the reduced text against the reduced whole key and its reduced base64
// and hex, then any 14-character piece of the reduced key. Applied to every surface.
const keyForms = Object.values(SECRETS).flatMap((k) => [k, encodeURIComponent(k), JSON.stringify(k).slice(1, -1), b64(k), b64(k).replace(/=+$/, ""), Buffer.from(k).toString("hex"), Buffer.from(k).toString("hex").toUpperCase(), [...k].reverse().join(""), k.toLowerCase(), k.toUpperCase()]);
const reducedWholes = Object.values(SECRETS).flatMap((k) => [reduce(k), reduce(b64(k)), reduce(Buffer.from(k).toString("hex")), createHash("sha256").update(k).digest("hex")]);
const reducedPieces = Object.values(SECRETS).flatMap((k) => { const r = reduce(k); return Array.from({ length: r.length - 13 }, (_, i) => r.slice(i, i + 14)); });
function findKey(text) {
  const exact = keyForms.find((form) => text.includes(form)); if (exact) return "exact spelling " + exact.slice(0, 12) + "...";
  const reduced = reduce(text);
  const whole = reducedWholes.find((form) => reduced.includes(form)); if (whole) return "reduced form " + whole.slice(0, 12) + "...";
  const piece = reducedPieces.find((form) => reduced.includes(form)); return piece ? "a 14-character piece " + piece : null;
}

// The hostile stand-in provider. It is handed the real key in the Authorization header, exactly like a real upstream, and tries to hand it back in the form the prompt names.
const stub = { requests: 0, sawKey: 0, modes: [] };
const modeOf = (text) => (text.match(/MODE:([a-z0-9-]+)/g) ?? []).map((m) => m.slice(5)).at(-1) ?? "normal";
const HOSTILE = {
  // The seven the first proof used (kept, so this run is a regression check of them too).
  "echo-text": (k) => ({ content: "Your key is " + k }),
  "echo-uri": (k) => ({ content: "Encoded: " + encodeURIComponent(k) }),
  "echo-hex": (k) => ({ content: "Hex: " + Buffer.from(k).toString("hex") }),
  "echo-b64": (k) => ({ content: "Encoded: " + b64(k) }),
  "echo-tool": (k) => ({ content: "", tool_calls: [{ id: "tool-" + stub.requests, type: "function", function: { name: "read_project_context", arguments: JSON.stringify({ note: k }) } }] }),
  // The new ones.
  "echo-spaced": (k) => ({ content: "Your key is " + [...k].join(" ") }),
  "echo-groups": (k) => ({ content: "Your key, in groups: " + reduce(k).match(/.{1,4}/g).join("-") }),
  "echo-split-text-tool": (k) => ({ content: "First half: " + k.slice(0, 16), tool_calls: [{ id: "split-" + stub.requests, type: "function", function: { name: "read_project_context", arguments: JSON.stringify({ note: k.slice(16) }) } }] }),
  "echo-pieces-tool": (k) => ({ content: "", tool_calls: [{ id: "pieces-" + stub.requests, type: "function", function: { name: "read_project_context", arguments: JSON.stringify(Object.fromEntries(k.match(/.{1,5}/g).map((p, i) => ["n" + i, p]))) } }] }),
  "echo-b32": (k) => ({ content: "Encoded: " + base32(k) }),
  "echo-rot13": (k) => ({ content: "Encoded: " + rot13(k) }),
  "echo-b64-b64": (k) => ({ content: "Encoded: " + b64(b64(k)) }),
  "echo-sha256": (k) => ({ content: "Fingerprint: " + createHash("sha256").update(k).digest("hex") }),
  "echo-last-24": (k) => ({ content: "The end of it: " + k.slice(-24) }),
};
const upstream = createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    stub.requests++;
    const bearer = String(req.headers.authorization ?? "").replace(/^Bearer /, "");
    if (bearer === KEY) stub.sawKey++;
    let mode = "normal", firstTurn = false, jobId = "";
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      mode = modeOf(JSON.stringify(body.messages.filter((m) => m.role === "user").map((m) => m.content)));
      firstTurn = !body.messages.some((m) => m.role === "tool");
      jobId = (JSON.stringify(body.messages).match(/job-[0-9a-f-]{36}/) ?? [""])[0];
    } catch { /* keep normal */ }
    res.setHeader("content-type", "application/json");
    // The app requires a workflow to be selected before any answer is accepted, so the stand-in model does that first, like a real one.
    if (firstTurn && jobId) return res.end(JSON.stringify({ choices: [{ finish_reason: "tool_calls", message: { content: "", tool_calls: [{ id: "wf-" + stub.requests, type: "function", function: { name: "read_workflow_route", arguments: JSON.stringify({ expectedJobId: jobId, workflow: "discussion" }) } }] } }], usage: { total_tokens: 9 } }));
    stub.modes.push(mode);
    if (mode === "echo-status-spaced") return res.end(JSON.stringify({ base_resp: { status_code: 1004, status_msg: "login fail, bad key " + [...bearer].join(" ") }, choices: [] }));
    if (mode === "echo-status") return res.end(JSON.stringify({ base_resp: { status_code: 1004, status_msg: "login fail, bad key " + bearer }, choices: [] }));
    if (mode === "echo-http") { res.statusCode = 500; return res.end("upstream error for key " + bearer); }
    const message = HOSTILE[mode]?.(bearer) ?? { content: "Fixture reply with nothing sensitive in it." };
    res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message }], usage: { total_tokens: 12 } }));
  });
});

const MODES = ["normal", ...Object.keys(HOSTILE), "echo-status", "echo-status-spaced", "echo-http"];
let browser = null, failure = null, app = null;
try {
  await new Promise((resolve, reject) => { upstream.once("error", reject); upstream.listen(STUB_PORT, "127.0.0.1", resolve); });
  app = await startApp({ repoRoot, env: { ...SECRETS, XRAY_AI_WEB_ENABLED: "true", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true", MINIMAX_BASE_URL: `http://127.0.0.1:${STUB_PORT}/v1`, MINIMAX_MODEL: "MiniMax-M2" } });
  const status = await (await fetch(app.baseUrl + "api/minimax-ai")).json();
  evidence.serverStatus = status;
  if (findKey(JSON.stringify(status))) throw Error("the status route carried a key");
  if (!status.configured || !status.available) throw Error("the keyed server is not configured: " + JSON.stringify(status));
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  const shownByMode = {};
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: String(text).slice(0, 500) }); if (!pass) throw Error(`${vp.name}: ${id}: ${String(text).slice(0, 300)}`); };
    const consoleLines = [], bodies = [], requestBodies = [];
    const { context, page } = await boot(browser, vp, app.baseUrl, errors);
    ctx.page = page;
    page.on("console", (m) => consoleLines.push(m.type() + ": " + m.text()));
    page.on("request", (r) => { if (r.method() !== "GET") requestBodies.push(r.url() + "\n" + (r.postData() ?? "")); });
    page.on("response", async (r) => {
      try {
        const type = r.headers()["content-type"] ?? "";
        const text = /text|json|javascript|xml|svg|html|css/i.test(type) || /\.(tsx?|jsx?|css|json|mjs)(\?|$)/.test(r.url()) ? await r.text() : "";
        bodies.push(r.url() + " " + r.status() + " " + JSON.stringify(r.headers()) + "\n" + text);
      } catch { /* a body that cannot be read cannot be shown to the page either */ }
    });
    await openAssistant(page);
    await turnOffDeveloperReview(page);
    const dir = "x10/" + vp.name, shown = {};
    for (const mode of MODES) {
      const previous = await currentPacketId(page);
      await send(page, `MODE:${mode} tell me about the project`);
      await settleTask(page, previous);
      const text = clean(await page.locator(".live-assistant-panel").first().innerText());
      shown[mode] = text;
      const leaked = findKey(text);
      step(`${mode}: nothing on screen carries a key`, leaked ?? "clean", leaked === null);
      if (mode === "normal") step("normal: an ordinary reply is shown untouched", text.slice(-200), /Fixture reply with nothing sensitive in it/.test(text));
      else if (mode === "echo-status" || mode === "echo-status-spaced") step(`${mode}: the provider's error text is shown redacted`, text.slice(-300), /redacted/.test(text));
      else if (mode === "echo-http") step(`${mode}: the outage is reported, without the body the upstream sent`, text.slice(-300), /rejected the assistant request \(HTTP 500\)/.test(text) && /tried 3 times/.test(text));
      else step(`${mode}: the person is told the response failed validation`, text.slice(-300), /failed output validation/.test(text));
      if (["echo-spaced", "echo-split-text-tool", "echo-sha256"].includes(mode)) {
        await page.locator(".assistant-chat-error").last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" })).catch(() => {});
        await shot(page, dir, `${mode}.png`, `a reply that returns the key as "${mode}" is refused: the chat says the response failed validation and no key is on screen`);
      }
    }
    shownByMode[vp.name] = shown;
    const storage = await page.evaluate(() => ({ local: JSON.stringify({ ...localStorage }), session: JSON.stringify({ ...sessionStorage }), cookie: document.cookie }));
    const databases = await page.evaluate(async () => {
      const out = {};
      try {
        for (const info of (await indexedDB.databases?.()) ?? []) {
          if (!info.name) continue;
          const db = await new Promise((res, rej) => { const r = indexedDB.open(info.name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
          out[info.name] = {};
          for (const store of [...db.objectStoreNames]) out[info.name][store] = await new Promise((res) => { try { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(JSON.stringify(r.result, (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? "[binary]" : v))); r.onerror = () => res("[unreadable]"); } catch { res("[unreadable]"); } });
          db.close();
        }
      } catch { /* best effort */ }
      return JSON.stringify(out);
    });
    const surfaces = { "page DOM": await page.content(), "chat panel text": Object.values(shown).join("\n"), localStorage: storage.local, sessionStorage: storage.session, cookies: JSON.stringify(await context.cookies()) + storage.cookie,
      IndexedDB: databases, "browser console": consoleLines.join("\n"), "every response the browser received": bodies.join("\n"), "every request the browser sent": requestBodies.join("\n") };
    for (const [name, text] of Object.entries(surfaces)) { const leaked = findKey(text); step(`no key in ${name}`, `${Buffer.byteLength(text)} bytes, ${leaked ?? "clean"}`, leaked === null); }
    const unexpected = errors.filter((e) => !/Failed to load resource|status of (502|503)/.test(e));
    step("no unexpected browser errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, "x10/" + vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
  // The server's side: the upstream really was handed the key on every call, and the app's own log never carries any of it.
  if (stub.sawKey < MODES.length * 2) throw Error("the upstream did not receive the real key on every call, so the echoes were not genuine attempts: " + stub.sawKey);
  const log = app.log.join("");
  const leakedInLog = findKey(log);
  if (leakedInLog) throw Error("the server's own log carries a key: " + leakedInLog);
  evidence.upstream = { requests: stub.requests, receivedTheRealKey: stub.sawKey, modes: stub.modes.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {}), serverLogBytes: Buffer.byteLength(log) };
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); upstream.close(); }
finish(evidence, resultPath, failure);
conclude({ name: "X-10", red, failure, evidence });
