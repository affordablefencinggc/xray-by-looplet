import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  AUSTRALIAN_LAW_CLAUSES,
  evaluateDisciplineLawChecks,
  type EngineeringLawAuditInput,
} from "../studio/engineering/standardsLawPack";

const inputSchema = z.discriminatedUnion("discipline", [
  z.object({
    discipline: z.literal("roofs"),
    battenProfile: z.enum(["bluescope-tophat-40mm", "timber-batten"]),
    battenSpacingMm: z.number().finite(),
    eavesOverhangMm: z.number().finite(),
    pitchDeg: z.number().finite(),
    hasTopRidgeBatten: z.boolean(),
    hasDiagonalSpeedbrace: z.boolean(),
    speedbraceAngleDeg: z.number().finite(),
    hasCycloneStrapReturnToStud: z.boolean(),
    birdsmouthNotchPct: z.number().finite(),
    crestScrewLengthMm: z.number().finite(),
    hasAnticonBlanket: z.boolean(),
    hasValley: z.boolean(),
  }),
  z.object({
    discipline: z.literal("structural"),
    axialLoadKn: z.number().finite(),
    eulerCriticalLoadKn: z.number().finite(),
    amplificationFactorB2: z.number().finite(),
    swayMm: z.number().finite(),
    columnHeightM: z.number().finite(),
  }),
  z.object({
    discipline: z.literal("geospatial"),
    controlResidualMm: z.number().finite(),
    tinTriangleCount: z.number().int(),
    lidarPointCount: z.number().int(),
    lidarDeclaredAccuracyMm: z.number().finite(),
  }),
  z.object({
    discipline: z.literal("civil"),
    retainedHeightM: z.number().finite(),
    earthFaceCoverMm: z.number().finite(),
    hasGeotextileWrap: z.boolean(),
    hasAgPipeAndWeepholes: z.boolean(),
    weepholeSpacingMm: z.number().finite(),
  }),
  z.object({
    discipline: z.literal("corridor"),
    crossfallPct: z.number().finite(),
    roadWidthM: z.number().finite(),
    sweptWidthM: z.number().finite(),
    hasSubsoilEdgeDrains: z.boolean(),
  }),
  z.object({
    discipline: z.literal("cam"),
    collisionCount: z.number().int(),
    plateThicknessMm: z.number().finite(),
    toleranceMm: z.number().finite(),
  }),
]);

export const Route = createFileRoute("/api/jev-standards-review")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("sec-fetch-site") === "cross-site") {
          return new Response("Cross-site request refused.", { status: 403 });
        }

        let body: EngineeringLawAuditInput;
        try {
          body = inputSchema.parse(await request.json());
        } catch (err) {
          return Response.json(
            { error: "Invalid engineering review payload.", detail: err instanceof Error ? err.message : String(err) },
            { status: 400 },
          );
        }

        const deterministic = evaluateDisciplineLawChecks(body);
        const applicableClauses = AUSTRALIAN_LAW_CLAUSES.filter(
          (c) => c.discipline === body.discipline,
        );

        // Check local downloaded standards library count if present on workstation
        let localDownloadedPdfCount = 0;
        try {
          const lib = await import("../lib/standardsLibrary.server");
          const catalog = await lib.readStandardsCatalog();
          localDownloadedPdfCount = catalog.documents.length;
        } catch {
          localDownloadedPdfCount = 0;
        }

        const apiKey = process.env.TYPESAFE_API_KEY?.trim();
        if (!apiKey) {
          return Response.json(
            {
              ok: true,
              mode: "deterministic-law-pack",
              checkedAt: new Date().toISOString(),
              localDownloadedPdfCount,
              bundledClauseCount: applicableClauses.length,
              deterministic,
              jev: null,
              statusNote:
                "Deterministic Australian Law Pack checks completed. Configure TYPESAFE_API_KEY on the server to enable live TypeSafe Jev System One probability sign-off.",
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        }

        // Live TypeSafe Jev System One judgment over structured design state + exact AU clauses
        const jevEndpoint =
          process.env.TYPESAFE_API_URL?.trim() || "https://api.typesafe.ai/v1/systemone";
        const jevPayload = {
          model: "jev-latest",
          state: {
            jurisdiction: "Australia (NCC 2022 / AS-NZS)",
            designParameters: body,
            deterministicChecks: deterministic.checks,
            citedClauses: applicableClauses,
          },
          questions: {
            engineering_gate_decision: {
              type: "choice",
              instructions:
                "Based strictly on `designParameters`, `deterministicChecks`, and `citedClauses`, choose the appropriate engineering sign-off gate.",
              criteria: {
                approve_for_peer_review:
                  "All deterministic reference checks pass and load paths/tolerances match cited AU clauses; ready for licensed peer sign-off.",
                hold_for_remediation:
                  "One or more mandatory structural, bracing, tie-down, fastener, or clearance checks failed and must be corrected before issue.",
                escalate_to_rpeq:
                  "No hard failures, but height/stability/site conditions trigger mandatory site-specific RPEQ/CPEng structural or geotechnical engineering.",
              },
            },
            load_path_and_bracing_complete: {
              type: "noul",
              instructions:
                "Do `designParameters` and `deterministicChecks` show continuous structural load paths, bracing, drainage, or clearance without any failed clause?",
            },
            requires_site_specific_rpeq: {
              type: "noul",
              instructions:
                "Does this design trigger site-specific RPEQ/CPEng or licensed certifier engineering sign-off under the cited Australian clauses?",
            },
          },
        };

        try {
          const resp = await fetch(jevEndpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(jevPayload),
            signal: AbortSignal.timeout(12000),
          });
          if (!resp.ok) {
            throw new Error(`TypeSafe Jev API returned HTTP ${resp.status}`);
          }
          const jevJson = (await resp.json()) as Record<string, unknown>;
          return Response.json(
            {
              ok: true,
              mode: "jev-system-one-live",
              checkedAt: new Date().toISOString(),
              localDownloadedPdfCount,
              bundledClauseCount: applicableClauses.length,
              deterministic,
              jev: jevJson,
              statusNote: "Verified against Australian Law Pack and live TypeSafe Jev System One.",
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        } catch (err) {
          return Response.json(
            {
              ok: true,
              mode: "deterministic-fallback",
              checkedAt: new Date().toISOString(),
              localDownloadedPdfCount,
              bundledClauseCount: applicableClauses.length,
              deterministic,
              jev: null,
              statusNote: `Deterministic checks completed; live TypeSafe Jev request unavailable (${err instanceof Error ? err.message : "network error"}).`,
            },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
