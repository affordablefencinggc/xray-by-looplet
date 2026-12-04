import { createHash } from "node:crypto";
import { PricingResearchError, searchSupplierProducts } from "./pricingResearch.server.ts";
import { estimateSearchCredits, pricingResearchFailureSchema, pricingResearchRequestSchema } from "../studio/pricing/pricingResearch.ts";
import { observePricingResearchUsage, type ObservedResearchUsage } from "./pricingResearchUsage.server.ts";

export type PricingResearchBudgetStore = {
  reserve(requestKey: string, estimate: number, limit: number): Promise<"reserved" | "duplicate" | "exhausted">;
  settle(requestKey: string, actual: number | null): Promise<void>;
};

export type PricingResearchAuthorization = "allowed" | "unauthenticated" | "forbidden";

type Options = NonNullable<Parameters<typeof searchSupplierProducts>[1]> & {
  getBudget(): Promise<{ store: PricingResearchBudgetStore; limit: number }>;
  authorize?: (context: { projectId: string; requestId: string; signal: AbortSignal }) => Promise<PricingResearchAuthorization> | PricingResearchAuthorization;
};

const failures = {
  unauthenticated: { status: 401, code: "unauthorized", retryable: false, message: "Sign in to run supplier research for this project. The provider was not called." },
  forbidden: { status: 403, code: "unauthorized", retryable: false, message: "Your account is not authorized to run supplier research for this project. The provider was not called." },
  authUnavailable: { status: 503, code: "disabled", retryable: true, message: "Project authorization could not be verified. The provider was not called." },
  duplicate: { status: 409, code: "busy", retryable: false, message: "This supplier research request ID has already been reserved. The provider was not called again." },
  exhausted: { status: 429, code: "rate-limited", retryable: false, message: "The operator's supplier research credit allowance cannot cover this search. The provider was not called." },
  unavailable: { status: 503, code: "disabled", retryable: true, message: "The operator's supplier research credit allowance could not be confirmed. The provider was not called." },
  settlement: { status: 503, code: "disabled", retryable: false, message: "The supplier research budget update could not be confirmed. Do not repeat this search." },
} as const;

export class PricingResearchBudgetError extends PricingResearchError {
  readonly status: number;
  readonly reason: keyof typeof failures;

  constructor(reason: keyof typeof failures, requestId: string, startedAt: string, reported?: number | null) {
    const { status, code, retryable, message } = failures[reason];
    const usage = reason !== "settlement" ? "" : reported == null
      ? "The provider completed the search without reporting its credit usage. "
      : `The provider reported ${reported} credit${reported === 1 ? "" : "s"} for the completed search. `;
    super(pricingResearchFailureSchema.parse({ requestId, code, retryable, message: usage + message, startedAt, finishedAt: new Date().toISOString() }));
    this.name = "PricingResearchBudgetError";
    this.status = status;
    this.reason = reason;
  }
}

type Reservation = { store: PricingResearchBudgetStore; key: string; signal: AbortSignal; usage: ObservedResearchUsage };

/** Always observe the write, including an acknowledgement arriving after the request deadline. */
async function settle({ store, key, signal }: Reservation, actual: number | null): Promise<boolean> {
  const written = Promise.resolve().then(() => store.settle(key, actual)).then(() => true, () => false);
  if (signal.aborted) return false;
  let onAbort!: () => void;
  const expired = new Promise<false>(resolve => {
    onAbort = () => resolve(false);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try { return await Promise.race([written, expired]); }
  finally { signal.removeEventListener("abort", onAbort); }
}

export async function searchSupplierProductsWithBudget(raw: string, options: Options) {
  const startedAt = new Date().toISOString();
  const state: { refusal?: PricingResearchBudgetError; dispatched?: Reservation } = {};

  // The underlying adapter calls this seam only after schema, operator, cancellation and busy checks.
  const guardedFetch: typeof fetch = async (url, init) => {
    const request = pricingResearchRequestSchema.parse(JSON.parse(raw));
    const key = createHash("sha256").update(request.requestId, "utf8").digest("hex");
    const estimate = estimateSearchCredits(request.limit);
    const signal = init!.signal!;
    signal.throwIfAborted();

    if (options.authorize) {
      let authDecision: PricingResearchAuthorization;
      try {
        authDecision = await options.authorize({ projectId: request.projectId, requestId: request.requestId, signal });
      } catch {
        signal.throwIfAborted();
        state.refusal = new PricingResearchBudgetError("authUnavailable", request.requestId, startedAt);
        throw state.refusal;
      }
      signal.throwIfAborted();
      if (authDecision !== "allowed") {
        const reason = authDecision === "unauthenticated" || authDecision === "forbidden" ? authDecision : "authUnavailable";
        state.refusal = new PricingResearchBudgetError(reason, request.requestId, startedAt);
        throw state.refusal;
      }
    }

    let budget: Awaited<ReturnType<Options["getBudget"]>>;
    let decision: Awaited<ReturnType<PricingResearchBudgetStore["reserve"]>>;
    try {
      budget = await options.getBudget();
      signal.throwIfAborted();
      if (!Number.isFinite(budget.limit) || budget.limit < 0) throw Error("Invalid operator credit limit");
      decision = await budget.store.reserve(key, estimate, budget.limit);
    } catch {
      signal.throwIfAborted();
      state.refusal = new PricingResearchBudgetError("unavailable", request.requestId, startedAt);
      throw state.refusal;
    }
    if (decision !== "reserved") {
      signal.throwIfAborted();
      const reason = decision === "duplicate" || decision === "exhausted" ? decision : "unavailable";
      state.refusal = new PricingResearchBudgetError(reason, request.requestId, startedAt);
      throw state.refusal;
    }
    const reservation: Reservation = { store: budget.store, key, signal, usage: { reported: null } };
    if (signal.aborted) {
      // The adapter may have returned its timeout while reserve was still in flight. No dispatch occurred.
      await settle(reservation, 0);
      signal.throwIfAborted();
    }
    state.dispatched = reservation;
    const response = await (options.fetcher ?? fetch)(url, init);
    return observePricingResearchUsage(response, signal, reservation.usage);
  };

  let result: Awaited<ReturnType<typeof searchSupplierProducts>>;
  try {
    result = await searchSupplierProducts(raw, { ...options, fetcher: guardedFetch });
  } catch (error) {
    // The adapter turns fetch exceptions into upstream-error. Restore only our own pre-dispatch refusal.
    if (state.refusal && error instanceof PricingResearchError && error.failure.code === "upstream-error") throw state.refusal;
    if (state.dispatched) {
      await state.dispatched.usage.errorBody;
      await settle(state.dispatched, state.dispatched.usage.reported);
    }
    throw error;
  }
  if (state.dispatched) {
    const reported = state.dispatched.usage.reported;
    if (!(await settle(state.dispatched, reported))) throw new PricingResearchBudgetError("settlement", result.requestId, startedAt, reported);
    if (result.creditsUsed !== reported) result = { ...result, creditsUsed: reported };
  }
  return result;
}
