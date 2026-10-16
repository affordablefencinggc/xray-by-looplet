import { create } from "zustand";
import { buildLineIndex, lineworkSegmentCount, type LineIndex, type Linework } from "./linework.ts";

/**
 * The snap geometry of the sheet on screen. Transient view state like the
 * evidence highlight: never part of a job, never persisted. It is keyed by
 * document, content hash and page so one sheet's lines can never be offered on
 * another.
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

export function lineworkKey(documentId: string, sha256: string, sheet: number): string {
  return `${documentId}:${sha256}:${sheet}`;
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
