import { spawn, type ChildProcessWithoutNullStreams, type SpawnOptionsWithoutStdio } from "node:child_process";
import { accessSync, closeSync, constants, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, posix, resolve, win32 } from "node:path";

type Action = "status" | "login" | "cancel" | "logout";
type Connection = { state: "unavailable" | "signedOut" | "pending" | "connected" | "failed"; message: string };
type Turn = { requestId: string; prompt: string; images: { mimeType: string; data: string }[]; timeoutMs: number; webSearch?: boolean };
type Source = { title: string; url: string };
type Reply = { text: string; inputTokens?: number; outputTokens?: number; sources?: Source[] };
const messages = {
  unavailable: "Install the official Codex CLI on this computer to connect ChatGPT.",
  signedOut: "Sign in to ChatGPT for X-Ray. An API key cannot be used here.",
  pending: "Complete the ChatGPT sign-in in your browser.",
  invalid: "Check the message size and attach only PNG, JPEG or WebP images.",
  cancelled: "The ChatGPT request was cancelled.",
  timeout: "ChatGPT took too long. Try a shorter request.",
  failed: "ChatGPT could not complete this request. Check the Codex CLI and your sign-in, then try again.",
};
export class ChatGptCliError extends Error {
  readonly code: keyof typeof messages;
  constructor(code: keyof typeof messages) {
    super(messages[code]);
    this.name = "ChatGptCliError";
    this.code = code;
  }
}
const connection = (state: Connection["state"]): Connection =>
  ({ state, message: state === "connected" ? "ChatGPT is connected." : messages[state] });

/** Only native installations at known locations. Never search the project, a request path or shell shims. */
export function chatGptCliCandidates(platform: string, arch: string, home: string, appData?: string): string[] {
  if (arch !== "x64" && arch !== "arm64") return [];
  const cpu = arch === "arm64" ? "aarch64" : "x86_64";
  const windows = platform === "win32";
  const target = windows ? "pc-windows-msvc" : platform === "linux" ? "unknown-linux-musl" : platform === "darwin" ? "apple-darwin" : null;
  if (!target) return [];
  const path = windows ? win32 : posix;
  const packageName = "codex-" + platform + "-" + arch;
  const native = windows ? "codex.exe" : "codex";
  const roots = windows ? (appData && win32.isAbsolute(appData) ? [win32.join(appData, "npm", "node_modules")] : [])
    : ["/usr/local/lib/node_modules", "/opt/homebrew/lib/node_modules", "/usr/lib/node_modules",
      posix.join(home, ".npm-global/lib/node_modules"), posix.join(home, ".local/lib/node_modules")];
  const files = roots.flatMap(root => [path.join(root, "@openai", "codex", "node_modules"), root].flatMap(parent =>
    ["bin", "codex"].map(dir => path.join(parent, "@openai", packageName, "vendor", cpu + "-" + target, dir, native))));
  if (windows) {
    for (const base of [process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (base && win32.isAbsolute(base)) files.push(win32.join(base, "OpenAI/Codex/bin/codex.exe"), win32.join(base, "Programs/Codex/bin/codex.exe"));
    }
  } else files.push("/usr/local/bin/codex", "/opt/homebrew/bin/codex", "/usr/bin/codex");
  files.push(path.join(home, ".local/bin", native), path.join(home, ".cargo/bin", native));
  return files.filter(file => path.isAbsolute(file));
}

function discover(): string | undefined {
  return chatGptCliCandidates(process.platform, process.arch, homedir(), process.env.APPDATA).find(file => {
    try {
      if (!lstatSync(file).isFile()) return false;
      accessSync(file, constants.X_OK);
      const fd = openSync(file, "r");
      try {
        const magic = Buffer.alloc(4);
        if (readSync(fd, magic, 0, 4, 0) !== 4) return false;
        if (process.platform === "win32") return magic.readUInt16BE() === 0x4d5a;
        if (process.platform === "linux") return magic.readUInt32BE() === 0x7f454c46;
        return [0xcffaedfe, 0xfeedfacf, 0xcafebabe, 0xcafebabf].includes(magic.readUInt32BE());
      } finally { closeSync(fd); }
    } catch { return false; }
  });
}

function environment(profile: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { CODEX_HOME: profile };
  // Leave provider keys, proxies, browser overrides, loader hooks and connector configuration behind.
  for (const key of ["HOME", "USER", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot", "WINDIR", "TEMP", "TMP", "TMPDIR",
    "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS", "LANG"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.PATH = process.platform === "win32" ? join(env.SystemRoot ?? "C:\\Windows", "System32") : "/usr/bin:/bin:/usr/sbin:/sbin";
  return env;
}

const disabled = ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "browser_use", "computer_use",
  "multi_agent", "image_generation", "view_image", "skill_search", "shell_snapshot"];
function execArgs(cwd: string, images: string[], webSearch: boolean) {
  return ["exec", "--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check",
    "--sandbox", "read-only", "--json", "--color", "never", "-C", cwd,
    ...['model_provider="openai"', 'forced_login_method="chatgpt"', 'model_reasoning_effort="low"',
      webSearch ? 'web_search="live"' : 'web_search="disabled"',
      "project_doc_max_bytes=0", "skills.include_instructions=false", "mcp_servers={}", "suppress_unstable_features_warning=true"].flatMap(c => ["-c", c]),
    ...disabled.flatMap(name => ["--disable", name]),
    ...images.flatMap(name => ["--image", name]), "--output-schema", "response.json", "--enable", "skip_host_skill_discovery", "-"];
}

const MiB = 1024 * 1024;
function attachments(turn: Turn) {
  const fail = () => { throw new ChatGptCliError("invalid"); };
  if (!turn || typeof turn.requestId !== "string" || !/^[\w.:-]{1,128}$/.test(turn.requestId)
    || typeof turn.prompt !== "string" || !turn.prompt.trim() || !Array.isArray(turn.images) || turn.images.length > 32
    || (turn.webSearch !== undefined && typeof turn.webSearch !== "boolean")
    || (turn.webSearch && turn.images.length > 0)
    || !Number.isInteger(turn.timeoutMs) || turn.timeoutMs < 10_000 || turn.timeoutMs > 300_000) fail();
  const promptBytes = Buffer.byteLength(turn.prompt);
  if (promptBytes > 14 * MiB) fail();
  let encoded = 0;
  const images = turn.images.map(image => {
    if (!image || typeof image.data !== "string") fail();
    encoded += image.data.length;
    if (encoded > 12 * MiB || encoded + promptBytes > 14 * MiB) fail();
    const bytes = Buffer.from(image.data, "base64");
    const head = bytes.subarray(0, 12).toString("latin1");
    const type = head.startsWith("\x89PNG\r\n\x1a\n") ? "png" : head.startsWith("\xff\xd8\xff") ? "jpeg"
      : head.startsWith("RIFF") && head.slice(8) === "WEBP" ? "webp" : null;
    if (!type || image.mimeType !== "image/" + type || bytes.toString("base64") !== image.data) fail();
    return { bytes, type };
  });
  if (Buffer.byteLength(JSON.stringify(turn)) > 14 * MiB) fail();
  return images;
}

function collectSearchSources(item: unknown, into: Source[], seen: Set<string>) {
  const results = (item as { results?: unknown })?.results;
  if (!Array.isArray(results)) return;
  for (const r of results) {
    if (into.length >= 50) return;
    const rawUrl = typeof (r as { url?: unknown })?.url === "string" ? (r as { url: string }).url : "";
    if (!rawUrl || rawUrl.length > 4000) continue;
    let parsed: URL;
    try { parsed = new URL(rawUrl); } catch { continue; }
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) continue;
    const url = parsed.toString();
    if (seen.has(url)) continue;
    seen.add(url);
    const rawTitle = typeof (r as { title?: unknown })?.title === "string" ? (r as { title: string }).title : "";
    const title = rawTitle.replace(/\s+/g, " ").trim().slice(0, 500) || parsed.hostname;
    into.push({ title, url });
  }
}

/** Exit success and turn.completed are both required. Never return a progress message or diagnostic. */
function parseReply(jsonl: string, allowWebSearch: boolean): Reply {
  let text = "";
  let usage: { input_tokens?: number; output_tokens?: number } | undefined;
  let completed = false;
  const sources: Source[] = [];
  const seenUrls = new Set<string>();
  const allowedItems = allowWebSearch
    ? ["agent_message", "reasoning", "todo_list", "web_search"]
    : ["agent_message", "reasoning", "todo_list"];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (completed || event.type === "error" || event.type === "turn.failed" ||
      (["item.started", "item.completed"].includes(event.type) &&
        !allowedItems.includes(event.item?.type))) throw new ChatGptCliError("failed");
    if (event.type === "item.completed" && event.item?.type === "agent_message") text = event.item.text;
    if (allowWebSearch && event.type === "item.completed" && event.item?.type === "web_search") {
      collectSearchSources(event.item, sources, seenUrls);
    }
    if (event.type === "turn.completed") { completed = true; usage = event.usage; }
  }
  if (!completed || typeof text !== "string" || Buffer.byteLength(text) > 2 * MiB) throw new ChatGptCliError("failed");
  const envelope = JSON.parse(text);
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) throw new ChatGptCliError("failed");
  const tokens = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
  return { text, ...(tokens(usage?.input_tokens) ? { inputTokens: usage.input_tokens } : {}),
    ...(tokens(usage?.output_tokens) ? { outputTokens: usage.output_tokens } : {}),
    ...(allowWebSearch && sources.length ? { sources } : {}) };
}

type Runtime = {
  find: () => string | undefined;
  home: string;
  launch: (file: string, args: string[], options: SpawnOptionsWithoutStdio) => ChildProcessWithoutNullStreams;
};
type Outcome = { code: number | null; output: string };

function run(runtime: Runtime, exe: string, args: string[], cwd: string, profile: string, timeoutMs: number,
  signal?: AbortSignal, input?: string): Promise<Outcome> {
  return new Promise((resolveResult, reject) => {
    if (signal?.aborted) return reject(new ChatGptCliError("cancelled"));
    // Keep the shared native profile for sign-in only. Direct login also writes CLI diagnostics,
    // so route them to this private, short-lived directory and turn off transcript history.
    const child = runtime.launch(exe, ["-c", 'cli_auth_credentials_store="file"', "-c", 'history.persistence="none"',
      "-c", "log_dir=" + JSON.stringify(cwd), ...args],
      { env: environment(profile), cwd, shell: false, windowsHide: true, stdio: "pipe" });
    const chunks: Buffer[] = [];
    const status = args[0] === "login" && args[1] === "status";
    let size = 0;
    let failure: ChatGptCliError | undefined;
    function stop(code: "timeout" | "cancelled" | "failed") {
      if (failure) return;
      failure = new ChatGptCliError(code);
      child.kill("SIGKILL");
    }
    const timer = setTimeout(() => stop("timeout"), timeoutMs);
    const abort = () => stop("cancelled");
    signal?.addEventListener("abort", abort, { once: true });
    const collect = (bytes: Buffer, retain: boolean) => {
      if (failure) return;
      size += bytes.length;
      if (size > (input === undefined ? 64 * 1024 : 4 * MiB)) stop("failed");
      else if (retain) chunks.push(bytes);
    };
    child.stdout.on("data", bytes => collect(bytes, input !== undefined || status));
    child.stderr.on("data", bytes => collect(bytes, status));
    child.stdin.on("error", () => stop("failed"));
    child.once("error", () => { failure ??= new ChatGptCliError("failed"); });
    child.once("close", code => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (failure) reject(failure);
      else resolveResult({ code, output: Buffer.concat(chunks).toString("utf8") });
    });
    child.stdin.end(input);
  });
}

/** Process and home are injected only by local tests. The server entry points below always use native discovery. */
export function createChatGptCliBridge(runtime: Runtime) {
  const profile = join(runtime.home, ".xray-by-looplet", "chatgpt");
  let login: { controller: AbortController; done: Promise<void> } | undefined;
  let failedLogin = false;
  const turns = new Set<AbortController>();

  async function workspace<T>(fn: (exe: string, cwd: string) => Promise<T>): Promise<T> {
    const exe = runtime.find();
    if (!exe) throw new ChatGptCliError("unavailable");
    for (const dir of [dirname(profile), profile]) {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      if (!lstatSync(dir).isDirectory()) throw new ChatGptCliError("failed");
    }
    const root = resolve(tmpdir());
    const cwd = mkdtempSync(join(root, "xray-chatgpt-"));
    try { return await fn(exe, cwd); }
    finally {
      if (dirname(cwd) === root) rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  async function status(exe: string, cwd: string, signal?: AbortSignal, timeout = 15_000) {
    const r = await run(runtime, exe, ["login", "status"], cwd, profile, timeout, signal);
    if (r.code === 0 && /^Logged in (?:using|with) ChatGPT\.?\s*$/im.test(r.output) && !/api[ _-]?key/i.test(r.output)) return "connected";
    if (/not logged in|signed out|api[ _-]?key/i.test(r.output)) return "signedOut";
    return "failed";
  }

  async function connect(action: Action): Promise<Connection> {
    try {
      if (action === "cancel" || action === "logout") {
        login?.controller.abort();
        await login?.done;
        failedLogin = false;
        if (action === "cancel") return connection("signedOut");
        for (const controller of turns) controller.abort();
        const out = await workspace((exe, cwd) => run(runtime, exe, ["logout"], cwd, profile, 15_000));
        return connection(out.code === 0 ? "signedOut" : "failed");
      }
      if (login) return connection("pending");
      if (action === "login") {
        if (!runtime.find()) return connection("unavailable");
        const controller = new AbortController();
        failedLogin = false;
        const done = workspace(async (exe, cwd) => {
          // Starting a new browser sign-in revokes the previous session. Check first.
          const prior = await status(exe, cwd, controller.signal);
          if (prior !== "signedOut") return prior === "connected";
          return (await run(runtime, exe, ["login"], cwd, profile, 300_000, controller.signal)).code === 0;
        })
          .then(ok => { failedLogin = !ok; }, () => { failedLogin = !controller.signal.aborted; })
          .finally(() => { login = undefined; });
        login = { controller, done };
        return connection("pending");
      }
      const result = await workspace((exe, cwd) => status(exe, cwd));
      return connection(failedLogin && result === "signedOut" ? "failed" : result);
    } catch (error) {
      return connection(error instanceof ChatGptCliError && error.code === "unavailable" ? "unavailable" : "failed");
    }
  }

  async function turn(request: Turn, schema: string, signal: AbortSignal): Promise<Reply> {
    const controller = new AbortController();
    turns.add(controller);
    try {
      const abort = AbortSignal.any([signal, controller.signal]);
      if (abort.aborted) throw new ChatGptCliError("cancelled");
      if (login) throw new ChatGptCliError("pending");
      const started = Date.now();
      const images = attachments(request);
      if (typeof schema !== "string" || !schema.length || Buffer.byteLength(schema) > MiB) throw new ChatGptCliError("invalid");
      return await workspace(async (exe, cwd) => {
        const result = await status(exe, cwd, abort, Math.min(15_000, request.timeoutMs));
        if (result !== "connected") throw new ChatGptCliError(result);
        if (abort.aborted) throw new ChatGptCliError("cancelled");
        writeFileSync(join(cwd, "response.json"), schema, { mode: 0o600, flag: "wx" });
        const names = images.map(({ bytes, type }, i) => {
          const name = "image-" + (i + 1) + "." + type;
          writeFileSync(join(cwd, name), bytes, { mode: 0o600, flag: "wx" });
          return name;
        });
        const remaining = request.timeoutMs - (Date.now() - started);
        if (remaining <= 0) throw new ChatGptCliError("timeout");
        const allowWebSearch = request.webSearch === true;
        const outcome = await run(runtime, exe, execArgs(cwd, names, allowWebSearch), cwd, profile, remaining, abort, request.prompt);
        if (outcome.code !== 0) throw new ChatGptCliError("failed");
        return parseReply(outcome.output, allowWebSearch);
      });
    } catch (error) {
      throw error instanceof ChatGptCliError ? error : new ChatGptCliError("failed");
    } finally { turns.delete(controller); }
  }
  return { connect, turn };
}

const cli = createChatGptCliBridge({ find: discover, home: homedir(), launch: (exe, args, options) => spawn(exe, args, options) });
export async function chatGptCliConnection(action: Action) { return cli.connect(action); }
export async function chatGptCliTurn(turn: Turn, schema: string, signal: AbortSignal) { return cli.turn(turn, schema, signal); }
