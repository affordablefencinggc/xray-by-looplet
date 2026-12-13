import assert from "node:assert/strict";
import type { ChildProcessWithoutNullStreams, SpawnOptionsWithoutStdio } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { test, type TestContext } from "node:test";
import { chatGptCliCandidates, ChatGptCliError, createChatGptCliBridge } from "./chatGptCli.server.ts";

// No CLI discovery or real process is used. Every launch gets synthetic stdin, stdout and stderr.
class FakeChild extends EventEmitter {
  stdin = new PassThrough();
  stdout = new PassThrough();
  stderr = new PassThrough();
  killed = false;
  input = "";
  constructor() {
    super();
    this.stdin.on("data", bytes => { this.input += String(bytes); });
  }
  finish(code: number | null, stdout = "", stderr = "") {
    if (stdout) this.stdout.write(stdout);
    if (stderr) this.stderr.write(stderr);
    this.emit("close", code);
  }
  kill() {
    this.killed = true;
    this.finish(null);
    return true;
  }
}
type Invocation = { child: FakeChild; args: string[]; options: SpawnOptionsWithoutStdio; cwd: string };
const signedIn = "Logged in using ChatGPT\n";
const schema = JSON.stringify({ type: "object" });
const base = { requestId: "test", prompt: "Private synthetic question", images: [], timeoutMs: 10_000 };
const message = (text: string) => JSON.stringify({ type: "item.completed", item: { type: "agent_message", text } });
const complete = JSON.stringify({ type: "turn.completed", usage: { input_tokens: 14, output_tokens: 8 } });
const valid = JSON.stringify({ kind: "answer", text: "Synthetic result", tool: "", arguments: "{}" });
const throwsCode = (code: ChatGptCliError["code"]) => (err: unknown) =>
  err instanceof ChatGptCliError && err.code === code && !/Private synthetic|private-cli-error|access_token|xray-chatgpt-/i.test(err.message);
function fixture(t: TestContext, available = true) {
  const home = mkdtempSync(join(tmpdir(), "xray-cli-test-"));
  const calls: Invocation[] = [];
  const bridge = createChatGptCliBridge({ home, find: () => available ? "synthetic-native" : undefined,
    launch: (exe, args, options) => {
      assert.equal(exe, "synthetic-native");
      const child = new FakeChild();
      calls.push({ child, args, options, cwd: String(options.cwd) });
      return child as unknown as ChildProcessWithoutNullStreams;
    } });
  t.after(async () => {
    for (const call of calls) if (call.child.listenerCount("close")) call.child.kill();
    await flush();
    rmSync(home, { recursive: true, force: true });
    assert.ok(calls.every(c => !existsSync(c.cwd)), "each temporary workspace was removed");
  });
  return { ...bridge, home, calls };
}
const flush = () => new Promise<void>(done => setImmediate(done));

test("native discovery covers npm installations on Windows, macOS and Linux without shell wrappers", () => {
  const windows = chatGptCliCandidates("win32", "x64", "C:\\Users\\Test", "C:\\Users\\Test\\AppData\\Roaming");
  assert.match(windows[0].replaceAll("\\", "/"), /Roaming\/npm\/node_modules\/@openai\/codex\/node_modules\/@openai\/codex-win32-x64\/vendor\/x86_64-pc-windows-msvc\/bin\/codex\.exe$/);
  assert.ok(windows.every(file => file.endsWith("/codex.exe") || file.endsWith("\\codex.exe")));
  assert.ok(!chatGptCliCandidates("win32", "x64", "C:\\Test", "relative").some(p => p.includes("relative")));
  assert.ok(chatGptCliCandidates("darwin", "arm64", "/Users/Test").some(p => p.endsWith("aarch64-apple-darwin/bin/codex")));
  assert.ok(chatGptCliCandidates("linux", "x64", "/home/test").some(p => p.endsWith("x86_64-unknown-linux-musl/bin/codex")));
  assert.deepEqual(chatGptCliCandidates("unknown", "x64", "/"), []);
});

test("unavailable and API-key status cannot send a turn or expose diagnostics", async t => {
  const missing = fixture(t, false);
  assert.equal((await missing.connect("status")).state, "unavailable");
  await assert.rejects(missing.turn(base, schema, new AbortController().signal), throwsCode("unavailable"));
  assert.equal(missing.calls.length, 0);
  const cli = fixture(t);
  const status = cli.connect("status");
  cli.calls[0].child.finish(0, "", "Logged in using an API key. private-cli-error");
  const result = await status;
  assert.equal(result.state, "signedOut");
  assert.doesNotMatch(result.message, /private-cli-error/);
  const turn = cli.turn(base, schema, new AbortController().signal);
  cli.calls[1].child.finish(0, "", "Not logged in using ChatGPT");
  await assert.rejects(turn, throwsCode("signedOut"));
  assert.ok(cli.calls.every(c => c.args.slice(-2).join(" ") === "login status" && !c.child.input));
});

test("official login starts once, returns pending immediately, and can be cancelled or logged out", async t => {
  const cli = fixture(t);
  assert.equal((await cli.connect("login")).state, "pending");
  assert.equal((await cli.connect("login")).state, "pending");
  assert.equal((await cli.connect("status")).state, "pending");
  assert.equal(cli.calls.length, 1);
  cli.calls[0].child.finish(1, "", "Not logged in");
  await flush();
  assert.equal(cli.calls[1].args.at(-1), "login");
  for (const call of cli.calls) {
    assert.ok(call.args.includes('cli_auth_credentials_store="file"'));
    assert.ok(call.args.includes('history.persistence="none"'));
    assert.ok(call.args.includes("log_dir=" + JSON.stringify(call.cwd)));
  }
  await assert.rejects(cli.turn(base, schema, new AbortController().signal), throwsCode("pending"));
  assert.equal((await cli.connect("cancel")).state, "signedOut");
  assert.equal(cli.calls[1].child.killed, true);
  await cli.connect("login");
  cli.calls[2].child.finish(0, "", "Logged in with ChatGPT");
  await flush();
  assert.equal(cli.calls.length, 3, "a repeated login must preserve an existing session");
  const check = cli.connect("status");
  cli.calls[3].child.finish(0, "", signedIn);
  assert.equal((await check).state, "connected");
  const logout = cli.connect("logout");
  await flush();
  assert.equal(cli.calls[4].args.at(-1), "logout");
  assert.ok(cli.calls[4].args.includes('cli_auth_credentials_store="file"'));
  cli.calls[4].child.finish(0);
  assert.equal((await logout).state, "signedOut");
});

test("login timeout and launch errors never publish private CLI output", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const cli = fixture(t);
  assert.equal((await cli.connect("login")).state, "pending");
  cli.calls[0].child.finish(1, "", "Not logged in");
  await flush();
  cli.calls[1].child.stderr.write("private-cli-error");
  t.mock.timers.tick(300_000);
  await flush();
  assert.ok(cli.calls[1].child.killed);
  const check = cli.connect("status");
  cli.calls[2].child.finish(1, "", "Not logged in");
  const failed = await check;
  assert.equal(failed.state, "failed");
  assert.doesNotMatch(failed.message, /private-cli-error/);
  const turn = cli.turn(base, schema, new AbortController().signal);
  cli.calls[3].child.emit("error", Error("private-cli-error"));
  cli.calls[3].child.finish(null);
  await assert.rejects(turn, throwsCode("failed"));
});

test("signing out cancels an active turn, and an already aborted turn never starts", async t => {
  const cli = fixture(t);
  await assert.rejects(cli.turn(base, schema, AbortSignal.abort()), throwsCode("cancelled"));
  assert.equal(cli.calls.length, 0);
  const sent = cli.turn(base, schema, new AbortController().signal);
  cli.calls[0].child.finish(0, signedIn);
  await flush();
  const signOut = cli.connect("logout");
  await assert.rejects(sent, throwsCode("cancelled"));
  assert.equal(cli.calls[1].child.killed, true);
  cli.calls[2].child.finish(0);
  assert.equal((await signOut).state, "signedOut");
});

test("isolated read-only turn sends text on stdin and returns only the final JSON agent message and counts", async t => {
  const cli = fixture(t);
  const png = "iVBORw0KGgo=";
  const sent = cli.turn({ ...base, images: [{ mimeType: "image/png", data: png }] }, schema, new AbortController().signal);
  cli.calls[0].child.finish(0, "", signedIn);
  await flush();
  const { args, child, options, cwd } = cli.calls[1];
  assert.equal(options.shell, false);
  assert.equal(options.windowsHide, true);
  assert.notEqual(cwd, process.cwd());
  assert.equal(options.env?.CODEX_HOME, join(cli.home, ".xray-by-looplet", "chatgpt"));
  assert.ok(!Object.keys(options.env ?? {}).some(k => /API|KEY|TOKEN|PROXY|MCP|^NODE_|BROWSER/i.test(k)));
  assert.ok(args.includes("--ignore-user-config") && args.includes("--ignore-rules") && args.includes("--ephemeral"));
  assert.equal(args[args.indexOf("--sandbox") + 1], "read-only");
  assert.ok(args.includes("mcp_servers={}") && args.includes('forced_login_method="chatgpt"') && args.includes('web_search="disabled"'));
  assert.deepEqual(args.flatMap((s, i) => s === "--disable" ? [args[i + 1]] : []),
    ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "browser_use", "computer_use", "multi_agent", "image_generation", "view_image", "skill_search", "shell_snapshot"]);
  assert.equal(args.at(-1), "-");
  assert.equal(child.input, base.prompt);
  assert.doesNotMatch(JSON.stringify(args), /Private synthetic|iVBORw0KGgo=/);
  assert.equal(readFileSync(join(cwd, args[args.indexOf("--output-schema") + 1]), "utf8"), schema);
  assert.equal(readFileSync(join(cwd, args[args.indexOf("--image") + 1])).toString("base64"), png);
  child.finish(0, [message("Progress only"), message(valid), complete].join("\n"), "private-cli-error");
  assert.deepEqual(await sent, { text: valid, inputTokens: 14, outputTokens: 8 });
});

test("preflight rejects mismatched images, count, base64 size, total bytes and timeout before launching", async t => {
  const cli = fixture(t);
  const image = { mimeType: "image/png", data: "iVBORw0KGgo=" };
  for (const patch of [{ images: [{ ...image, mimeType: "image/webp" }] }, { images: Array(33).fill(image) },
    { images: [{ ...image, data: "A".repeat(12 * 1024 * 1024 + 4) }] }, { prompt: "雪".repeat(5 * 1024 * 1024) },
    { requestId: "../test" }, { timeoutMs: 9999 }, { timeoutMs: 300001 }])
    await assert.rejects(cli.turn({ ...base, ...patch }, schema, new AbortController().signal), throwsCode("invalid"));
  assert.equal(cli.calls.length, 0);
});

test("cancellation, timeout and output limits kill the process and discard incomplete replies", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const cli = fixture(t);
  for (const reason of ["cancelled", "timeout", "failed"] as const) {
    const stop = new AbortController();
    const sent = cli.turn(base, schema, stop.signal);
    cli.calls.at(-1)!.child.finish(0, signedIn);
    await flush();
    const child = cli.calls.at(-1)!.child;
    if (reason === "cancelled") stop.abort("private-cli-error");
    else if (reason === "timeout") t.mock.timers.tick(10000);
    else child.stderr.write(Buffer.alloc(4 * 1024 * 1024 + 1));
    await assert.rejects(sent, throwsCode(reason));
    assert.equal(child.killed, true);
  }
});

test("non-zero exit, invalid JSON, tool events and failed or truncated turns never become answers", async t => {
  const cli = fixture(t);
  for (const [code, text] of [[1, complete], [0, ""], [0, "bad JSON private-cli-error"], [0, message("private-cli-error") + "\n" + complete],
    [0, complete + "\n" + message(valid)], [0, '{"type":"item.completed","item":{"type":"unknown_tool"}}\n' + complete],
    [0, '{"type":"turn.failed","error":{"message":"private-cli-error"}}'], [0, '{"type":"item.started","item":{"type":"mcp_tool_call"}}\n' + complete]] as const) {
    const sent = cli.turn(base, schema, new AbortController().signal);
    cli.calls.at(-1)!.child.finish(0, signedIn);
    await flush();
    cli.calls.at(-1)!.child.finish(code, message(valid) + "\n" + text, "private-cli-error");
    await assert.rejects(sent, throwsCode("failed"));
  }
});

test("isolated web_search turn enables live web_search, extracts grounded sources, and rejects images or shell tools", async t => {
  const cli = fixture(t);
  // Images are forbidden on web search turns.
  await assert.rejects(
    cli.turn({ ...base, webSearch: true, images: [{ mimeType: "image/png", data: "iVBORw0KGgo=" }] }, schema, new AbortController().signal),
    throwsCode("invalid"),
  );
  // Normal turn (webSearch=false) still rejects web_search events.
  const normal = cli.turn(base, schema, new AbortController().signal);
  cli.calls[0].child.finish(0, signedIn);
  await flush();
  cli.calls[1].child.finish(0, ['{"type":"item.started","item":{"type":"web_search"}}', message(valid), complete].join("\n"));
  await assert.rejects(normal, throwsCode("failed"));

  // Dedicated webSearch=true turn passes web_search="live" and harvests real http(s) sources.
  const search = cli.turn({ ...base, webSearch: true }, schema, new AbortController().signal);
  cli.calls[2].child.finish(0, signedIn);
  await flush();
  const { args, child } = cli.calls[3];
  assert.ok(args.includes('web_search="live"'));
  assert.ok(!args.includes('web_search="disabled"'));
  assert.ok(args.includes("mcp_servers={}"));
  const wsStarted = JSON.stringify({ type: "item.started", item: { type: "web_search", query: "" } });
  const wsCompleted = JSON.stringify({
    type: "item.completed",
    item: {
      type: "web_search",
      query: "Gold Coast apartments",
      results: [
        { title: "NCC\nOnline", url: "https://ncc.abcb.gov.au/" },
        { title: "Unsafe", url: "file:///etc/passwd" },
        { title: "Dup", url: "https://ncc.abcb.gov.au/" },
      ],
    },
  });
  child.finish(0, [wsStarted, wsCompleted, message(valid), complete].join("\n"));
  assert.deepEqual(await search, {
    text: valid,
    inputTokens: 14,
    outputTokens: 8,
    sources: [{ title: "NCC Online", url: "https://ncc.abcb.gov.au/" }],
  });
});
