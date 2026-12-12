import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import { serveSiteContext } from "./siteContextHttp.server.ts";

const path = { kind: "path", x1: -5, y1: -2, x2: -5, y2: 305, width: 600, height: 30 };
const box = {
  kind: "paving",
  x: -5,
  y: 151.5,
  z: 15,
  length: 307,
  width: 600,
  height: 30,
  angle: Math.PI / 2,
};
const bytes = (v: unknown) => Buffer.from(JSON.stringify(v));
const request = JSON.stringify({ features: [path] });

async function local(t: TestContext, run?: Parameters<typeof serveSiteContext>[2]) {
  const server = createServer((req, res) => void serveSiteContext(req, res, run));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  return (body = request, headers: Record<string, string> = {}, method = "POST") =>
    fetch(origin + "/api/site-context", {
      method,
      body,
      headers: {
        origin,
        "Content-Type": "application/json",
        "X-Xray-Client": "site-context",
        ...headers,
      },
    });
}

test("site input is local JSON only, with no request-supplied Python arguments or file paths", async (t) => {
  let calls = 0;
  const post = await local(t, async () => {
    calls++;
    return bytes({ boxes: [box] });
  });
  const invalidHeaders: Record<string, string>[] = [
    { Origin: "http://localhost" },
    { "X-Xray-Client": "service-routing" },
    { "X-Real-IP": "127.0.0.1" },
    { "X-Forwarded-Host": "127.0.0.1" },
    { "Sec-Fetch-Site": "cross-site" },
  ];
  for (const h of invalidHeaders) assert.equal((await post(request, h)).status, 403);
  assert.equal((await post(request, {}, "PUT")).status, 405);
  assert.equal((await post(request, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post(" ".repeat(256 * 1024 + 1))).status, 413);
  for (const data of [
    null,
    { request: {} },
    { features: [], path: "x" },
    { features: [{ ...path, width: false }] },
    { features: [{ ...path, x2: -5, y2: -2 }] },
    { features: [{ ...path, height: 0 }] },
    { features: [{ ...path, unknown: 0 }] },
    { features: Array(257).fill(path) },
  ]) {
    const reply = await post(JSON.stringify(data));
    assert.equal(reply.status, 400);
    assert.equal(typeof (await reply.json()).error, "string");
  }
  assert.equal(calls, 0);
});

test("rejects malformed or private engine output, including unknown geometry and invalid elevations", async (t) => {
  const bad = [
    { ...box, kind: "other" },
    { ...box, width: -1 },
    { ...box, z: 3 },
    { ...box, angle: 4 },
    { ...box, path: "secret" },
  ];
  const outputs = [
    ...bad.map((x) => bytes({ boxes: [x] })),
    bytes({ boxes: Array(8193).fill(box) }),
    bytes({ boxes: [box], debug: "secret" }),
    Buffer.alloc(4 * 1024 * 1024 + 1),
    bytes({ error: "secret" }),
  ];
  const post = await local(t, async () => {
    const next = outputs.shift();
    if (!next) throw Error("secret");
    return next;
  });
  for (const status of [...Array(8).fill(502), 400, 503]) {
    const response = await post();
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /secret/);
  }
});

test("runs the actual Python generator on loopback, including duplicate field and budget failures", async (t) => {
  const post = await local(t);
  const response = await post();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { boxes: [box] });
  const mixed = await post(
    JSON.stringify({
      features: [
        path,
        { ...path, kind: "building", x2: 1200, width: 0 },
        { ...path, kind: "fence", height: 1700 },
      ],
    }),
  );
  assert.equal(mixed.status, 200);
  assert.deepEqual(
    new Set((await mixed.json()).boxes.map((b: { kind: string }) => b.kind)),
    new Set(["paving", "wall", "cap", "post", "panel", "rail"]),
  );
  assert.deepEqual(await (await post('{"features":[]}')).json(), { boxes: [] });
  assert.equal((await post('{"features":[],"features":[]}')).status, 400);
  const huge = { ...path, x1: -10_000_000, x2: 10_000_000 };
  assert.equal((await post(JSON.stringify({ features: [huge] }))).status, 400);
});

test("one site calculation at a time, with the slot released after completion", async (t) => {
  let release!: () => void, started!: () => void;
  const ready = new Promise<void>((r) => {
    started = r;
  });
  const wait = new Promise<void>((r) => {
    release = r;
  });
  const post = await local(t, async () => {
    started();
    await wait;
    return bytes({ boxes: [box] });
  });
  const first = post();
  await ready;
  try {
    assert.equal((await post()).status, 409);
  } finally {
    release();
  }
  assert.equal((await first).status, 200);
  assert.equal((await post()).status, 200);
});
