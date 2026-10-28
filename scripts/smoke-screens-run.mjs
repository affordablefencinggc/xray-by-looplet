#!/usr/bin/env node
/**
 * The pipeline step for the screen smoke gate (register row Q-02): starts the dev server on its own port, runs scripts/smoke-all-screens.mjs
 * over every screen in every state (empty, drawing, design, priced, traced) with the dialogs at both sizes, and stops the server it started.
 * It exits with the gate's exit code, so a run with any problem fails the step.
 *
 *   node scripts/smoke-screens-run.mjs [--port 8130] [--out smoke-screens-out] [--states empty,design] [--viewports 1280x800] [--sheets]
 *                                      [--no-dialogs] [--url http://127.0.0.1:8130/ --no-server]
 *
 * With --no-server it uses the server already running at --url and starts and stops nothing. The server it starts is only ever the one child
 * it spawned; it never touches another process. The dev server is required: the priced state sets itself up through the dev server's module URLs.
 */
import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WRAPPER_STATES, gateArgs, parseStates } from "./smoke-screens-lib.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const flag = (name) => process.argv.includes("--" + name);
const port = Number(arg("port", "8130"));
const out = resolve(arg("out", "smoke-screens-out"));
const noServer = flag("no-server");
const url = arg("url", `http://127.0.0.1:${port}/`);
const states = parseStates(arg("states", WRAPPER_STATES.join(",")), { drawing: "synthetic" });
mkdirSync(out, { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), "xray-smoke-"));
const drawing = join(tmp, "synthetic-smoke-source.svg");
writeFileSync(drawing, '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic smoke source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>');

let server = null, logFd = null;
function stopServer() {
  if (!server || server.exitCode !== null) return;
  try {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
    else process.kill(-server.pid, "SIGTERM");
  } catch { /* already gone */ }
}
process.on("exit", stopServer);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { stopServer(); process.exit(130); });

async function ready() {
  const started = Date.now();
  while (Date.now() - started < 240_000) {
    if (server && server.exitCode !== null) throw Error(`the dev server stopped early (exit ${server.exitCode}); its log is ${join(out, "server.log")}`);
    try { const response = await fetch(url); if (response.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw Error(`the dev server did not answer at ${url} within 240 seconds; its log is ${join(out, "server.log")}`);
}

let status = 2;
try {
  if (!noServer) {
    logFd = openSync(join(out, "server.log"), "w");
    server = spawn(process.execPath, [join(root, "scripts", "with-app-env.mjs"), "vite", "dev", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
      cwd: root, stdio: ["ignore", logFd, logFd], detached: process.platform !== "win32", windowsHide: true,
      env: { ...process.env, PATH: join(root, "node_modules", ".bin") + delimiter + (process.env.PATH ?? "") },
    });
    console.log(`Started the dev server on port ${port} (pid ${server.pid}).`);
  }
  await ready();
  console.log(`The app answers at ${url}. Walking states: ${states.join(", ")}.`);
  const args = gateArgs({ url, out, states, viewports: arg("viewports", null), drawing, sheets: flag("sheets"), dialogs: !flag("no-dialogs") });
  const run = spawnSync(process.execPath, [join(root, "scripts", "smoke-all-screens.mjs"), ...args], { cwd: root, stdio: "inherit" });
  status = run.status ?? 2;
  try { const result = JSON.parse(readFileSync(join(out, "smoke-screens.json"), "utf8")); console.log("Per viewport and state:", JSON.stringify(result.byState)); } catch { /* the gate wrote no result */ }
} catch (error) {
  console.error(String(error?.message ?? error));
  status = 2;
} finally {
  stopServer();
  if (logFd !== null) closeSync(logFd);
}
process.exit(status);
