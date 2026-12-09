import type { DocumentRevision } from "./domain";

export const MAX_PLAN_BYTES = 500 * 1024 * 1024;
export const MAX_PLAN_PAGES = 5_000;
export const MAX_PLAN_BATCH_FILES = 20;
export const MAX_PLAN_BATCH_BYTES = 1024 * 1024 * 1024;
export const PLAN_CONTENT_DB = "xray-plan-content-v1";
export const PLAN_CONTENT_DB_VERSION = 2;
export const PLAN_CONTENT_LEGACY_STORE = "documents";
export const PLAN_CONTENT_STORE = "projectDocuments";

export type SupportedPlanKind = Extract<DocumentRevision["kind"], "pdf" | "dxf" | "svg" | "dwg">;

export type PlanBinary = {
  documentId: string;
  name: string;
  kind: SupportedPlanKind;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  bytes: Uint8Array;
};

export type ImportedPlan = {
  revision: DocumentRevision;
  binary: PlanBinary;
  takeoff: unknown | null;
  note: string;
};

export type StoredPlanContent = Omit<PlanBinary, "bytes"> & {
  bytes: ArrayBuffer;
};

export type ProjectStoredPlanContent = StoredPlanContent & {
  projectId: string;
};

export interface PlanContentStore {
  /** Read from the project's namespace, promoting a legacy row only when it matches this revision exactly. */
  get(projectId: string, expected: DocumentRevision): Promise<ProjectStoredPlanContent | null>;
  /** Read only from the project's namespace without promoting or changing legacy content. */
  getReadOnly?(projectId: string, expected: DocumentRevision): Promise<ProjectStoredPlanContent | null>;
  /** Add once in this project; exact repeats are no-ops, conflicting reuse is rejected. */
  put(projectId: string, content: StoredPlanContent, beforeWrite?: () => void): Promise<void>;
  /** Add only when the key is absent; conflicts are rejected so cleanup can track ownership safely. */
  putNew?(projectId: string, content: StoredPlanContent): Promise<void>;
  /** Add a batch as one transaction; conflicts or storage errors leave every row unchanged. */
  putMany?(projectId: string, contents: readonly StoredPlanContent[], beforeWrite?: () => void): Promise<void>;
  /** Remove only this project's document row. */
  remove(projectId: string, documentId: string): Promise<void>;
}

export type DesktopPlanPayload = {
  name: string;
  kind: SupportedPlanKind;
  mimeType: string;
  sizeBytes: number;
  bytesBase64: string;
  takeoff: unknown | null;
};
