import { create } from "zustand";
import { buildLineIndex, lineworkSegmentCount, type LineIndex, type Linework } from "./linework.ts";

type LineworkDocument = {
  id: string;
  sha256?: string | null;
  kind?: string;
};

type LineworkBinary = {
  documentId: string;
  sha256: string;
  kind?: string;
};

/** The transient bytes and document metadata that must agree before drawing snap geometry. */
export type LineworkSourceScopeState = {
  job: {
    id: string;
    activeDocumentId: string | null;
    documents: readonly LineworkDocument[];
  };
  activePlanProjectId: string | null;
  activePlanBinary: LineworkBinary | null;
};

/** Project identity is part of every transient linework key. Legacy unscoped keys are ignored. */
export type LineworkSourceScope = {
  projectId: string;
  documentId: string;
  sourceSha256: string;
};

function validIdentity(value: string | null | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalHash(value: string | null | undefined): string | null {
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value) ? value.toLowerCase() : null;
}

/**
 * Return a scope only while the active project owns the exact loaded bytes for
 * its active source revision. Document IDs and source hashes are deliberately
 * insufficient on their own: copied projects can legitimately have both.
 */
export function lineworkSourceScope(state: LineworkSourceScopeState): LineworkSourceScope | null {
  const binary = state.activePlanBinary;
  const projectId = state.job.id;
  if (!binary || !validIdentity(projectId) || state.activePlanProjectId !== projectId) return null;
  if (!validIdentity(binary.documentId) || state.job.activeDocumentId !== binary.documentId) return null;
  const sourceSha256 = normalHash(binary.sha256);
  if (!sourceSha256) return null;
  const document = state.job.documents.find((entry) => entry.id === binary.documentId);
  if (!document || normalHash(document.sha256) !== sourceSha256) return null;
  if (document.kind && binary.kind && document.kind !== binary.kind) return null;
  return { projectId, documentId: binary.documentId, sourceSha256 };
}

/** Recheck an async result immediately before it can reach the global linework store. */
export function lineworkSourceScopeMatches(
  state: LineworkSourceScopeState,
  expected: LineworkSourceScope,
): boolean {
  const current = lineworkSourceScope(state);
  return current !== null &&
    current.projectId === expected.projectId &&
    current.documentId === expected.documentId &&
    current.sourceSha256 === expected.sourceSha256;
}

/**
 * The snap geometry of the sheet on screen. Transient view state like the
 * evidence highlight: never part of a job, never persisted. It is keyed by
 * project, document, content hash and page so a copied drawing's lines cannot
 * be offered in another project.
 */
export type LineworkStatus = "none" | "loading" | "ready" | "empty" | "error";

export type LineworkSource = "cad" | "pdf";

export type LineworkState = {
  key: string | null;
  status: LineworkStatus;
  index: LineIndex | null;
  source: LineworkSource | null;
  segments: number;
  truncated: boolean;
  setLoading: (key: string) => void;
  setReady: (key: string, source: LineworkSource, linework: Linework) => void;
  setUnavailable: (key: string | null, status: Exclude<LineworkStatus, "ready" | "loading">) => void;
};

export function lineworkKey(projectId: string, documentId: string, sha256: string, sheet: number): string {
  if (!validIdentity(projectId) || !validIdentity(documentId) || !normalHash(sha256) || !Number.isInteger(sheet) || sheet < 0)
    throw Error("Invalid linework source identity.");
  // JSON prevents separator collisions in project or document IDs. This is
  // session-only state, so v2 safely leaves legacy unscoped memory behind.
  return JSON.stringify(["xray.linework/v2", projectId, documentId, normalHash(sha256), sheet]);
}

export const useLineworkStore = create<LineworkState>((set) => ({
  key: null,
  status: "none",
  index: null,
  source: null,
  segments: 0,
  truncated: false,
  setLoading: (key) => set({ key, status: "loading", index: null, source: null, segments: 0, truncated: false }),
  setReady: (key, source, linework) => {
    const segments = lineworkSegmentCount(linework);
    if (segments === 0 && linework.points.length === 0) {
      set({ key, status: "empty", index: null, source, segments: 0, truncated: linework.truncated });
      return;
    }
    const index = buildLineIndex(linework);
    set({ key, status: "ready", index, source, segments, truncated: linework.truncated || index.incomplete });
  },
  setUnavailable: (key, status) => set({ key, status, index: null, source: null, segments: 0, truncated: false }),
}));

/** The index for exactly this sheet, or null while it is loading or absent. */
export function selectLineIndex(state: LineworkState, key: string | null): LineIndex | null {
  return key !== null && state.key === key && state.status === "ready" ? state.index : null;
}
