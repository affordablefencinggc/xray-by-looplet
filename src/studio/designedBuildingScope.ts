export type DesignedBuildingScope = Readonly<{ jobId: string; documentId: string | null; sha256: string | null }>;

/** An in-memory design is not evidence for a different job or drawing. */
export function isDesignedBuildingCurrent(scope: DesignedBuildingScope | null | undefined, jobId: string, documentId: string | null, sha256: string | null): boolean {
  return scope != null && scope.jobId === jobId && scope.documentId === documentId && scope.sha256 === sha256;
}