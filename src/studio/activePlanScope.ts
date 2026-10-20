import type { PlanBinary } from "./documentContract.ts";

/**
 * Returns the loaded plan only when its project owner, active document and
 * immutable source hash all match the project currently on screen.
 *
 * A copied project can deliberately reuse a document ID and SHA-256. The
 * project ID is therefore part of the runtime ownership check, even where the
 * file bytes are identical.
 */
export type ActivePlanScopeState = Readonly<{
  job: Readonly<{
    id: string;
    activeDocumentId: string | null;
    documents: ReadonlyArray<Readonly<{ id: string; sha256?: string | null }>>;
  }>;
  activePlanProjectId: string | null;
  activePlanBinary: PlanBinary | null;
}>;

export function activePlanForCurrentProject(
  state: ActivePlanScopeState,
): PlanBinary | null {
  const documentId = state.job.activeDocumentId;
  const document = documentId
    ? state.job.documents.find((candidate) => candidate.id === documentId)
    : undefined;
  const binary = state.activePlanBinary;
  if (
    !document ||
    typeof document.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(document.sha256) ||
    !binary ||
    state.activePlanProjectId !== state.job.id ||
    binary.documentId !== document.id ||
    binary.sha256 !== document.sha256
  ) {
    return null;
  }
  return binary;
}
