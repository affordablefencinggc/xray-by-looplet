import { spawn } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { pipeline } from "node:stream";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { constants as zlibConstants, createBrotliCompress, createGzip } from "node:zlib";

const host = process.env.PREVIEW_HOST ?? "127.0.0.1";
const port = Number(process.env.PREVIEW_PORT ?? 8081);
const staticRoot = resolve(".vercel/output/static");
const EXIT_PORT_IN_USE = 98;

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".webmanifest": "application/manifest+json",
};

const COMPRESSIBLE_EXTENSIONS = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".json",
  ".svg",
  ".webmanifest",
  ".txt",
  ".xml",
  ".wasm",
]);

function chooseEncoding(acceptEncodingHeader) {
  const header = String(acceptEncodingHeader ?? "").toLowerCase();
  if (!header) return null;
  if (/\bbr\b/.test(header)) return "br";
  if (/\bgzip\b/.test(header)) return "gzip";
  return null;
}

function createCompressor(encoding) {
  if (encoding === "br") {
    return createBrotliCompress({
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 },
    });
  }
  return createGzip({ level: 6 });
}

function appendVaryAcceptEncoding(response) {
  const existing = response.getHeader("vary");
  if (!existing) {
    response.setHeader("Vary", "Accept-Encoding");
    return;
  }
  const text = Array.isArray(existing) ? existing.join(", ") : String(existing);
  if (!/\baccept-encoding\b/i.test(text)) {
    response.setHeader("Vary", `${text}, Accept-Encoding`);
  }
}

function isCompressibleContentType(contentType) {
  const lower = String(contentType ?? "").toLowerCase();
  if (!lower || lower.includes("text/event-stream")) return false;
  return (
    lower.startsWith("text/") ||
    lower.includes("application/javascript") ||
    lower.includes("application/json") ||
    lower.includes("image/svg+xml") ||
    lower.includes("application/manifest+json") ||
    lower.includes("application/xml") ||
    lower.includes("application/xhtml+xml") ||
    lower.includes("application/wasm")
  );
}

function staticCacheControl(pathname, ext) {
  if (ext === ".html" || pathname === "/xray-sw.js") return "no-store, no-cache, must-revalidate";
  if (pathname.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return "public, max-age=604800";
}

function staticFile(pathname) {
  const relative = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, "");
  const candidate = resolve(join(staticRoot, relative));
  if (candidate !== staticRoot && !candidate.startsWith(`${staticRoot}\\`) && !candidate.startsWith(`${staticRoot}/`)) return null;
  if (!existsSync(candidate)) return null;
  const stats = statSync(candidate);
  if (!stats.isFile()) return null;
  return { path: candidate, size: stats.size };
}

function parseRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== "string" || totalSize <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  let start = rawStart ? Number(rawStart) : totalSize - Number(rawEnd);
  let end = rawStart && rawEnd ? Number(rawEnd) : totalSize - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= totalSize) {
    return "invalid";
  }
  end = Math.min(end, totalSize - 1);
  return { start, end };
}

async function runWorker() {
  const { default: app } = await import("../.vercel/output/functions/__server.func/index.mjs");
  let server;
  let closing = false;

  const shutdown = (code = 0) => {
    if (closing) return;
    closing = true;
    if (!server) {
      process.exit(code);
      return;
    }
    const forceTimer = setTimeout(() => process.exit(code), 3000);
    forceTimer.unref();
    server.close(() => process.exit(code));
  };

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => shutdown(0));
  }
  process.on("disconnect", () => shutdown(0));
  process.on("uncaughtException", (error) => {
    console.error("[preview] worker uncaughtException:", error instanceof Error ? error.message : String(error));
    shutdown(1);
  });
  process.on("unhandledRejection", (reason) => {
    console.error("[preview] worker unhandledRejection:", reason instanceof Error ? reason.message : String(reason));
    shutdown(1);
  });

  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? `${host}:${port}`}`);
      if (url.pathname === "/api/service-routing") {
        const { serveServiceRouting } = await import("../src/lib/serviceRoutingHttp.server.ts");
        return await serveServiceRouting(request, response);
      }
      if (url.pathname === "/api/service-batch") {
        const { serveServiceBatch } = await import("../src/lib/serviceRoutingHttp.server.ts");
        return await serveServiceBatch(request, response);
      }
      if (url.pathname === "/api/site-context") {
        const { serveSiteContext } = await import("../src/lib/siteContextHttp.server.ts");
        return await serveSiteContext(request, response);
      }
      if (request.url === "/api/chatgpt-ai") {
        const { serveChatGpt } = await import("../src/lib/chatGptHttp.server.ts");
        return await serveChatGpt(request, response);
      }
      const file = staticFile(url.pathname);
      if (file) {
        const ext = extname(file.path).toLowerCase();
        const contentType = mime[ext] ?? "application/octet-stream";
        response.setHeader("content-type", contentType);
        response.setHeader("cache-control", staticCacheControl(url.pathname, ext));
        response.setHeader("accept-ranges", "bytes");

        const range = parseRangeHeader(request.headers.range, file.size);
        if (range === "invalid") {
          response.statusCode = 416;
          response.setHeader("content-range", `bytes */${file.size}`);
          response.end();
          return;
        }
        if (range) {
          response.statusCode = 206;
          response.setHeader("content-range", `bytes ${range.start}-${range.end}/${file.size}`);
          response.setHeader("content-length", String(range.end - range.start + 1));
          if (request.method === "HEAD") {
            response.end();
            return;
          }
          pipeline(createReadStream(file.path, { start: range.start, end: range.end }), response, (err) => {
            if (err && !response.destroyed) response.destroy();
          });
          return;
        }

        response.statusCode = 200;
        const encoding = COMPRESSIBLE_EXTENSIONS.has(ext) ? chooseEncoding(request.headers["accept-encoding"]) : null;
        if (encoding) {
          appendVaryAcceptEncoding(response);
          response.setHeader("content-encoding", encoding);
        } else {
          response.setHeader("content-length", String(file.size));
        }

        if (request.method === "HEAD") {
          response.end();
          return;
        }

        if (encoding) {
          pipeline(createReadStream(file.path), createCompressor(encoding), response, (err) => {
            if (err && !response.destroyed) response.destroy();
          });
        } else {
          pipeline(createReadStream(file.path), response, (err) => {
            if (err && !response.destroyed) response.destroy();
          });
        }
        return;
      }

      const headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (Array.isArray(value)) value.forEach((entry) => headers.append(key, entry));
        else if (value !== undefined) headers.set(key, value);
      }
      const body = request.method === "GET" || request.method === "HEAD" ? undefined : request;
      const result = await app.fetch(new Request(url, { method: request.method, headers, body, duplex: body ? "half" : undefined }), {
        waitUntil() {},
      });
      response.statusCode = result.status;
      result.headers.forEach((value, key) => response.setHeader(key, value));

      const contentType = result.headers.get("content-type") ?? "";
      if (!result.headers.has("cache-control") && contentType.toLowerCase().includes("text/html")) {
        response.setHeader("cache-control", "no-store, no-cache, must-revalidate");
      }

      if (!result.body || request.method === "HEAD") {
        response.end();
        return;
      }

      const encoding =
        !result.headers.has("content-encoding") && isCompressibleContentType(contentType)
          ? chooseEncoding(request.headers["accept-encoding"])
          : null;

      if (encoding) {
        response.removeHeader("content-length");
        appendVaryAcceptEncoding(response);
        response.setHeader("content-encoding", encoding);
        pipeline(Readable.from(result.body), createCompressor(encoding), response, (err) => {
          if (err && !response.destroyed) response.destroy();
        });
        return;
      }

      for await (const chunk of result.body) response.write(chunk);
      response.end();
    } catch (error) {
      if (!response.headersSent) {
        response.statusCode = 500;
        response.setHeader("content-type", "text/plain; charset=utf-8");
      }
      response.end(error instanceof Error ? error.message : "Built preview failed");
    }
  });

  server.on("error", (error) => {
    const code = error && typeof error === "object" && "code" in error ? error.code : null;
    console.error("[preview] server error:", error instanceof Error ? error.message : String(error));
    process.exit(code === "EADDRINUSE" ? EXIT_PORT_IN_USE : 1);
  });

  server.listen(port, host, () => {
    console.log(`[preview] built Vercel output on http://${host}:${port} (pid=${process.pid})`);
  });
}

function probeServerHealth(probeHost, probePort) {
  return new Promise((resolveProbe) => {
    const req = httpRequest(
      {
        host: probeHost,
        port: probePort,
        path: "/api/health",
        method: "GET",
        timeout: 4000,
      },
      (res) => {
        res.resume();
        resolveProbe((res.statusCode ?? 500) < 500);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolveProbe(false);
    });
    req.on("error", () => resolveProbe(false));
    req.end();
  });
}

function runSupervisor() {
  const scriptPath = fileURLToPath(import.meta.url);
  const probeHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  let child = null;
  let shuttingDown = false;
  let consecutiveFastFailures = 0;
  let startedAt = 0;
  let consecutiveFailedHealth = 0;
  let restartTimer = null;

  const stopSupervisor = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (restartTimer) clearTimeout(restartTimer);
    if (child && !child.killed) {
      try {
        child.kill(signal);
      } catch {
        // ignore
      }
      const forceTimer = setTimeout(() => process.exit(0), 4000);
      forceTimer.unref();
    } else {
      process.exit(0);
    }
  };

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => stopSupervisor(signal));
  }

  const spawnWorker = () => {
    if (shuttingDown) return;
    startedAt = Date.now();
    consecutiveFailedHealth = 0;
    const worker = spawn(process.execPath, [scriptPath, "--worker"], {
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      env: { ...process.env, XRAY_PREVIEW_WORKER: "1" },
    });
    child = worker;

    worker.on("exit", (code, signal) => {
      if (child === worker) child = null;
      if (shuttingDown) {
        process.exit(code ?? 0);
        return;
      }
      if (code === EXIT_PORT_IN_USE) {
        console.error(`[preview-supervisor] port ${host}:${port} already in use; stopping supervisor.`);
        process.exit(EXIT_PORT_IN_USE);
        return;
      }
      const uptimeMs = Date.now() - startedAt;
      if (uptimeMs < 5000) consecutiveFastFailures += 1;
      else consecutiveFastFailures = 0;
      const delayMs = uptimeMs < 5000 ? Math.min(5000, 250 * consecutiveFastFailures) : 150;
      console.warn(
        `[preview-supervisor] worker exited (code=${code ?? "null"}, signal=${signal ?? "none"}); restarting in ${delayMs}ms`,
      );
      restartTimer = setTimeout(spawnWorker, delayMs);
    });
  };

  const healthTimer = setInterval(async () => {
    if (shuttingDown || !child) return;
    if (Date.now() - startedAt < 5000) return;
    const healthy = await probeServerHealth(probeHost, port);
    if (healthy) {
      consecutiveFailedHealth = 0;
      return;
    }
    consecutiveFailedHealth += 1;
    if (consecutiveFailedHealth >= 3 && child && !shuttingDown) {
      console.warn("[preview-supervisor] worker failed 3 consecutive health probes; restarting worker");
      consecutiveFailedHealth = 0;
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
    }
  }, 10_000);
  healthTimer.unref();

  spawnWorker();
}

const args = new Set(process.argv.slice(2));
const isWorker = args.has("--worker") || args.has("--no-supervise") || process.env.XRAY_PREVIEW_WORKER === "1";

if (isWorker) {
  await runWorker();
} else {
  runSupervisor();
}
