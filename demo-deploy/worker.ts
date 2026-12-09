import {
  evaluateDisciplineLawChecks,
  getLawClauses,
  type EngineeringLawAuditInput,
  type JurisdictionCode,
} from "../src/studio/engineering/standardsLawPack";

interface Env {
  ASSETS: {
    fetch: (request: Request) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/jev-standards-review" && request.method === "POST") {
      try {
        const body = (await request.json()) as EngineeringLawAuditInput & {
          jurisdiction?: JurisdictionCode;
        };
        const jurisdiction: JurisdictionCode = body.jurisdiction === "NZ" ? "NZ" : "AU";
        const deterministic = evaluateDisciplineLawChecks({ ...body, jurisdiction });
        const applicableClauses = getLawClauses(body.discipline, jurisdiction);
        const isNz = jurisdiction === "NZ";

        return Response.json(
          {
            ok: true,
            mode: "deterministic-law-pack",
            jurisdiction,
            checkedAt: new Date().toISOString(),
            localDownloadedPdfCount: 0,
            bundledClauseCount: applicableClauses.length,
            deterministic,
            jev: null,
            statusNote: isNz
              ? "Deterministic New Zealand Law Pack checks completed on Cloudflare edge (reference aid only — not a substitute for CPEng PS1-PS4 or BCA consent sign-off)."
              : "Deterministic Australian Law Pack checks completed on Cloudflare edge (reference aid only — not a substitute for RPEQ or Registered Building Certifier sign-off).",
          },
          {
            headers: {
              "X-Robots-Tag": "noindex, nofollow",
              "Cache-Control": "no-store",
            },
          },
        );
      } catch (err) {
        return Response.json(
          {
            ok: false,
            error: "Invalid engineering review payload.",
            detail: err instanceof Error ? err.message : String(err),
          },
          { status: 400 },
        );
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResponse.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
