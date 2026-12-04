import assert from "node:assert/strict";

// The Vite proof transform injects only this provider transport and its synthetic status.
// The ordinary same-origin route still parses the request and returns its production JSON.
export const fixtureEnvironment = { FIRECRAWL_API_KEY: "fixture-only-P02", XRAY_PRICING_RESEARCH_WEB_ENABLED: "true" };

export async function fixtureFetch(url, options) {
  assert.equal(String(url), "https://api.firecrawl.dev/v2/search");
  assert.equal(options.method, "POST");
  const query = JSON.parse(options.body);
  assert.deepEqual(query.sources, ["web"]);
  if (query.query === "temporary catalogue outage") return new Response(null, { status: 429 });
  const hits = [
    { url: "https://supplier-b.example/pine", title: "Supplier B treated pine" },
    { url: "https://shop.supplier-a.example/pine", title: "Supplier A treated pine" },
  ];
  return Response.json({ success: true, id: [query.country, query.location || "all"].join("-"),
    creditsUsed: 0, data: { web: hits } });
}
