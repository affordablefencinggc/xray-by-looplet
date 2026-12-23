// Backend & desktop proxy for MiniMax chat completions.
// MINIMAX_API_KEY lives exclusively in Supabase Edge Function secrets — never in a browser bundle or desktop binary.
// Clients authenticate with a revocable XRAY_MINIMAX_EDGE_TOKEN in the `x-xray-minimax-key` header.
const DEFAULT_MODEL = "MiniMax-M4";
const DEFAULT_BASE_URL = "https://api.minimax.io/v1";
const ALLOWED_HOSTS = new Set(["api.minimax.io", "api.minimaxi.chat"]);
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}$/;
const MAX_REQUEST_BYTES = 12 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_CONCURRENT = 4;
const MAX_HOURLY_CALLS = 240;

let active = 0;
let calls = 0;
let windowStart = 0;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function constantTimeEqual(aText: string, bText: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(aText)),
    crypto.subtle.digest("SHA-256", enc.encode(bText)),
  ]);
  const aBytes = new Uint8Array(a);
  const bBytes = new Uint8Array(b);
  let mismatch = 0;
  for (let i = 0; i < aBytes.length; i++) mismatch |= aBytes[i] ^ bBytes[i];
  return mismatch === 0;
}

async function readBounded(stream: ReadableStream<Uint8Array> | null, limit: number): Promise<string> {
  if (!stream) return "";
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw new Error("PAYLOAD_TOO_LARGE");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function resolveUpstreamUrl(): string | null {
  const raw = (Deno.env.get("MINIMAX_BASE_URL") || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.has(parsed.hostname)) return null;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}/chat/completions`;
  } catch {
    return null;
  }
}

Deno.serve(async (request: Request) => {
  const secret = (Deno.env.get("XRAY_MINIMAX_EDGE_TOKEN") ?? "").trim();
  const supplied = (request.headers.get("x-xray-minimax-key") ?? "").trim();
  if (!secret || secret.length < 32 || !supplied || supplied.length > 256) {
    return json({ error: "Unauthorized" }, 401);
  }
  if (!(await constantTimeEqual(secret, supplied))) {
    return json({ error: "Unauthorized" }, 401);
  }
  if (request.method !== "POST") {
    return json({ error: "POST required" }, 405);
  }
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return json({ error: "JSON required" }, 415);
  }

  const apiKey = (Deno.env.get("MINIMAX_API_KEY") ?? "").trim();
  const upstreamUrl = resolveUpstreamUrl();
  if (!apiKey || !upstreamUrl) {
    return json({ error: "MiniMax upstream is not configured on the edge function." }, 503);
  }

  const now = Date.now();
  if (now - windowStart > 3_600_000) {
    calls = 0;
    windowStart = now;
  }
  if (active >= MAX_CONCURRENT || calls >= MAX_HOURLY_CALLS) {
    return json({ error: "MiniMax assistant rate limit reached. Try again shortly." }, 429);
  }

  active++;
  calls++;
  try {
    let rawBody: string;
    try {
      rawBody = await readBounded(request.body, MAX_REQUEST_BYTES);
    } catch (error) {
      if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
        return json({ error: "Assistant request exceeds 12 MB." }, 413);
      }
      return json({ error: "Failed to read request body." }, 400);
    }

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return json({ error: "Invalid JSON object." }, 400);
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "Invalid JSON payload." }, 400);
    }

    if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
      return json({ error: "Request must include a non-empty messages array." }, 400);
    }

    const envModel = (Deno.env.get("MINIMAX_MODEL") || DEFAULT_MODEL).trim();
    const requestedModel = typeof payload.model === "string" && payload.model.trim() ? payload.model.trim() : envModel;
    if (!MODEL_RE.test(requestedModel)) {
      return json({ error: "Invalid MiniMax model identifier." }, 400);
    }

    const rawMaxTokens = typeof payload.max_tokens === "number" && Number.isFinite(payload.max_tokens)
      ? Math.floor(payload.max_tokens)
      : 16384;
    const maxTokens = Math.min(32768, Math.max(1, rawMaxTokens));

    const forwardBody: Record<string, unknown> = {
      model: requestedModel,
      messages: payload.messages,
      max_tokens: maxTokens,
    };
    if (Array.isArray(payload.tools) && payload.tools.length > 0) {
      forwardBody.tools = payload.tools;
      forwardBody.tool_choice = payload.tool_choice ?? "auto";
    }
    if (typeof payload.temperature === "number" && Number.isFinite(payload.temperature)) {
      forwardBody.temperature = Math.min(2, Math.max(0, payload.temperature));
    }
    if (typeof payload.top_p === "number" && Number.isFinite(payload.top_p)) {
      forwardBody.top_p = Math.min(1, Math.max(0.01, payload.top_p));
    }

    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      redirect: "error",
      signal: request.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(forwardBody),
    });

    const responseText = await readBounded(upstream.body, MAX_RESPONSE_BYTES);
    if (responseText.includes(apiKey) || responseText.includes(secret)) {
      return json({ error: "Upstream response failed secret boundary check." }, 502);
    }

    return new Response(responseText, {
      status: upstream.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "Upstream response exceeded size limit." }, 502);
    }
    if (request.signal.aborted) {
      return json({ error: "Assistant request cancelled." }, 499);
    }
    return json({ error: "MiniMax proxy connection failed." }, 502);
  } finally {
    active--;
  }
});
