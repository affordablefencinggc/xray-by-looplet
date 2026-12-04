import type { Sql } from "./db.ts";

type Reservation = "reserved" | "duplicate" | "exhausted";

function requireDigest(key: string): void {
  if (typeof key !== "string" || key.length !== 64 || !/^[0-9a-f]{64}$/.test(key)) {
    throw new TypeError("Expected a lowercase SHA-256 pricing research request digest");
  }
}

export function createPricingResearchBudgetStore(sql: Pick<Sql, "query">) {
  return {
    async reserve(requestKey: string, estimate: number, limit: number): Promise<Reservation> {
      requireDigest(requestKey);
      if (!Number.isFinite(estimate) || estimate <= 0) throw new RangeError("Expected a positive finite credit estimate");
      if (!Number.isFinite(limit) || limit < 0) throw new RangeError("Expected a nonnegative finite credit limit");
      const [row] = await sql.query<{ outcome: Reservation }>(
        "select public.pricing_research_reserve($1, $2, $3) as outcome", [requestKey, estimate, limit],
      );
      if (row?.outcome !== "reserved" && row?.outcome !== "duplicate" && row?.outcome !== "exhausted") {
        throw new Error("Unexpected pricing research reservation response");
      }
      return row.outcome;
    },

    async settle(requestKey: string, actualCredits: number | null): Promise<void> {
      requireDigest(requestKey);
      if (actualCredits !== null && (!Number.isFinite(actualCredits) || actualCredits < 0)) {
        throw new RangeError("Expected a nonnegative finite credit charge or null for unreported usage");
      }
      await sql.query("select public.pricing_research_settle($1, $2)", [requestKey, actualCredits]);
    },
  };
}
