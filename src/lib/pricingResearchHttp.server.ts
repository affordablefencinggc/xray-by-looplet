import { estimateSearchCredits, type PricingResearchFailureCode } from "../studio/pricing/pricingResearch.ts";
import { allowPricingResearchRequest, failureHttpStatus, PricingResearchError, pricingResearchStatus } from "./pricingResearch.server.ts";
import { PricingResearchBudgetError, searchSupplierProductsWithBudget, type PricingResearchAuthorization } from "./pricingResearchBudget.server.ts";
import { createPricingResearchBudgetStore } from "./pricingResearchBudgetStore.server.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 64 * 1024;

type Options = {
  env?: Record<string, string | undefined>;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  getStore?: () => Promise<ReturnType<typeof createPricingResearchBudgetStore>>;
  authorize?: (context: { request: Request; projectId: string; requestId: string; signal: AbortSignal }) => Promise<PricingResearchAuthorization> | PricingResearchAuthorization;
};

function creditLimit(value: string | undefined) {
  const text = value?.trim();
  if (!text || !/^\d+$/.test(text)) return null;
  const limit = Number(text);
  return Number.isSafeInteger(limit) ? limit : null;
}

async function openSharedStore() {
  const { dbSource, getSql } = await import("./db.ts");
  if (dbSource !== "neon") throw new Error("The provider credit budget needs a persistent shared database.");
  return createPricingResearchBudgetStore(await getSql());
}

function failureJson(code: PricingResearchFailureCode, message: string, status: number, retryable = false) {
  const now = new Date().toISOString();
  const failure = { schema: "xray.pricing-research/v1", requestId: "", code, message, retryable, startedAt: now, finishedAt: now };
  return Response.json({ failure }, { status, headers: NO_STORE });
}

export function createPricingResearchHandlers(options: Options = {}) {
  const env = options.env ?? process.env;
  const limit = creditLimit(env.XRAY_PRICING_RESEARCH_CREDIT_LIMIT);
  let configurationIssue: string | null = null;
  if (limit === null) {
    configurationIssue = "Set XRAY_PRICING_RESEARCH_CREDIT_LIMIT to a nonnegative whole number on the server to enable supplier searches.";
  } else if (!options.getStore && !env.DATABASE_URL?.trim()) {
    configurationIssue = "Configure a persistent shared database for the supplier credit budget before starting a search.";
  }

  async function getBudget() {
    if (configurationIssue || limit === null) throw new Error("The supplier credit budget is unavailable.");
    const store = await (options.getStore ?? openSharedStore)();
    return { store, limit };
  }

  function getStatus() {
    const status = pricingResearchStatus(env);
    if (status.available) {
      if (configurationIssue) {
        status.available = false;
        status.message = configurationIssue;
      } else if (limit !== null && limit < estimateSearchCredits(1)) {
        status.available = false;
        status.message = "The configured supplier credit allowance is too small to reserve one search.";
      } else {
        status.message = "Supplier research is configured. Each search reserves estimated credits from the shared allowance before it starts.";
      }
    }
    return Response.json(status, { headers: NO_STORE });
  }

  async function post(request: Request) {
    if (!allowPricingResearchRequest(request))
      return failureJson("invalid-request", "Cross-site supplier research requests are not allowed.", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return failureJson("invalid-request", "Expected an application/json supplier research request.", 415);
    const reader = request.body?.getReader();
    if (!reader) return failureJson("invalid-request", "Empty supplier research request.", 400);

    const decoder = new TextDecoder();
    let size = 0, raw = "";
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.length;
        if (size > MAX_BODY_BYTES) {
          await reader.cancel().catch(() => {});
          return failureJson("too-large", "Supplier research request exceeds the 64 KiB limit.", 413);
        }
        raw += decoder.decode(chunk.value, { stream: true });
      }
      raw += decoder.decode();
      const authorize = options.authorize
        ? ({ projectId, requestId, signal }: { projectId: string; requestId: string; signal: AbortSignal }) =>
            options.authorize!({ request, projectId, requestId, signal })
        : env.VITE_AUTH_ENABLED === "true"
          ? () => "forbidden" as const
          : undefined;
      const result = await searchSupplierProductsWithBudget(raw, {
        env, getBudget, authorize, fetcher: options.fetcher, signal: request.signal, timeoutMs: options.timeoutMs,
      });
      return Response.json({ result }, { status: 200, headers: NO_STORE });
    } catch (error) {
      if (error instanceof PricingResearchBudgetError) {
        const failure = error.reason === "unavailable" && configurationIssue ? { ...error.failure, message: configurationIssue } : error.failure;
        return Response.json({ failure }, { status: error.status, headers: NO_STORE });
      }
      if (error instanceof PricingResearchError)
        return Response.json({ failure: error.failure }, { status: failureHttpStatus(error.failure.code), headers: NO_STORE });
      return failureJson("upstream-error", "Supplier research failed before a provider answer was recorded. No links were kept.", 502, true);
    } finally {
      reader.releaseLock();
    }
  }

  return { getStatus, post };
}
