import { FIRECRAWL_SEARCH_URL } from "./pricingResearch.server.ts";

const MAX_BYTES = 1024 * 1024;

export type ObservedResearchUsage = { reported: number | null; errorBody?: Promise<void> };

function collector(capacity: number, expectedBytes: number | null, usage: ObservedResearchUsage) {
  let buffer: Uint8Array | null = new Uint8Array(capacity);
  let length = 0;
  return {
    add(chunk: Uint8Array): boolean {
      if (!buffer || chunk.length > buffer.length - length) { buffer = null; return false; }
      buffer.set(chunk, length);
      length += chunk.length;
      return true;
    },
    finish() {
      if (!buffer || (expectedBytes !== null && length !== expectedBytes)) return;
      try {
        const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
        if (value && typeof value === "object" && !Array.isArray(value) && "success" in value && typeof value.success === "boolean"
          && "creditsUsed" in value && typeof value.creditsUsed === "number" && Number.isFinite(value.creditsUsed) && value.creditsUsed >= 0) {
          usage.reported = value.creditsUsed;
        }
      } catch { /* Incomplete or undocumented billing data cannot reconcile a hold. */ }
      finally { buffer = null; }
    },
  };
}

async function observeErrorBody(body: ReadableStream<Uint8Array>, capture: ReturnType<typeof collector>, signal: AbortSignal) {
  const reader = body.getReader();
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener("abort", cancel, { once: true });
  let complete = false;
  let chunks = 0;
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (signal.aborted) break;
      if (chunk.done) { complete = true; capture.finish(); break; }
      if (!capture.add(chunk.value)) break;
      // An already-buffered source can produce many tiny chunks without yielding to the request timer.
      if (++chunks % 64 === 0) await new Promise<void>(resolve => setImmediate(resolve));
    }
  } catch { /* Keep the original HTTP failure. */ }
  finally {
    signal.removeEventListener("abort", cancel);
    if (!complete) cancel();
    reader.releaseLock();
  }
}

/** Observe one bounded provider stream. Only the validated numeric report leaves this helper. */
export function observePricingResearchUsage(response: Response, signal: AbortSignal, usage: ObservedResearchUsage): Response {
  if (!response.body || response.status < 200) return response;
  const init = { status: response.status, statusText: response.statusText, headers: response.headers };
  if (response.bodyUsed || response.body.locked) return response.ok ? response : new Response(null, init);
  const rawLength = response.headers.get("content-length");
  const declared = rawLength === null ? null : Number(rawLength);
  const invalidLength = rawLength !== null && (!/^\d+$/.test(rawLength) || !Number.isSafeInteger(declared) || declared! > MAX_BYTES);
  const type = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  const fromProvider = !response.redirected && (!response.url || response.url === FIRECRAWL_SEARCH_URL);
  const jsonType = !type || type === "application/json" || type === "text/plain" || /^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(type);
  const encodings = (response.headers.get("content-encoding") ?? "identity").toLowerCase().split(",").map(item => item.trim());
  const fullRepresentation = response.status !== 206 && !response.headers.has("content-range")
    && encodings.every(item => ["identity", "gzip", "x-gzip", "br", "deflate", "zstd"].includes(item));
  if (signal.aborted || invalidLength || !fromProvider || !jsonType || !fullRepresentation) {
    if (!response.ok || signal.aborted || (declared !== null && declared > MAX_BYTES)) {
      void response.body.cancel().catch(() => undefined);
      return new Response(null, init);
    }
    return response;
  }
  const expected = encodings.every(value => value === "identity") ? declared : null;
  const capture = collector(expected ?? MAX_BYTES, expected, usage);
  if (!response.ok) {
    usage.errorBody = observeErrorBody(response.body, capture, signal).catch(() => undefined);
    return new Response(null, init);
  }
  const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) { capture.add(chunk); controller.enqueue(chunk); },
    flush() { if (!signal.aborted) capture.finish(); },
  }), { signal });
  return new Response(stream, init);
}
