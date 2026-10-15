import { create } from "zustand";
import { SHEETS, type SheetKind } from "./geometry";
import type { PresentationModel } from "./sourceModel";
import type { SourceBuildingData } from "./sourceBuilding";
import type { ViewMap } from "./viewMap";
import { MIN_SCALE_M, markupValue, rescaleSheetMarkups, sheetScale } from "./scale";

export type Pane =
  | "overview"
  | "sheets"
  | "takeoff"
  | "measure"
  | "sketch"
  | "components"
  | "model"
  | "review"
  | "cost"
  | "proof";

export type Tool = "none" | "length" | "area" | "count" | "sketch" | "calibrate";

export type Markup = {
  id: string;
  kind: "length" | "area" | "count" | "sketch";
  label: string;
  value: number;
  unit: string;
  sheet: number;
  points: { x: number; y: number }[];
};

export type Trade = { id: string; name: string; note: string };

/** Engine evidence being shown on the source sheet (PDF points, zero-based pages). */
export type EvidenceHighlight = {
  label: string;
  boxes: { page: number; bbox: [number, number, number, number]; raw: string }[];
};

export type ModelEvidenceRef = {
  page: number;
  evidenceState: string;
  note: string;
};

export type ModelSelection = {
  id: string;
  name: string;
  category: string;
  details: { label: string; value: string }[];
  evidence: ModelEvidenceRef[];
};

export type StudioState = {
  pane: Pane;
  sheet: number;
  skin: "navy" | "paper";
  lifted: boolean;
  chromeHidden: boolean;
  showSrc: boolean;
  showBld: boolean;
  showRoof: boolean;
  showMan: boolean;
  pose: "standing" | "laid";
  cam: "plan" | "iso";
  height: number;
  az: number;
  el: number;
  dist: number;
  planName: string | null;
  takeoff: unknown | null;
  model: PresentationModel | null;
  sourceFile: Blob | null;
  sourcePreviewUrl: string | null;
  sourceBuilding: SourceBuildingData | null;
  selectedModelPart: ModelSelection | null;
  sourcePageCount: number;
  /** Set when the previewed PDF is a converted view of a CAD source. */
  viewMap: ViewMap | null;
  engineNote: string;
  /** Scale of the active sheet (mirror of scaleBySheet[sheet], 1 when unset). */
  scaleM: number;
  /** Metres per drawing unit, per zero-based sheet. Absent = the user never set one. */
  scaleBySheet: Record<number, number>;
  tool: Tool;
  pending: { x: number; y: number }[];
  markups: Markup[];
  trades: Trade[];
  highlight: EvidenceHighlight | null;
  capsOpen: boolean;
  rightCollapsed: boolean;
  zoom2d: number;
  pan2d: { x: number; y: number };
  snappingEnabled: boolean;
  floors: number;
  explodeFloors: number;
  activeFloor: number | null;
  showSurfaces: boolean;
  setPane: (pane: Pane) => void;
  setSheet: (sheet: number) => void;
  toggle: (k: "showSrc" | "showBld" | "showRoof" | "showMan" | "rightCollapsed" | "capsOpen" | "snappingEnabled" | "showSurfaces") => void;
  toggleSnapping: () => void;
  toggleSurfaces: () => void;
  setFloors: (floors: number) => void;
  setExplodeFloors: (val: number) => void;
  setActiveFloor: (floor: number | null) => void;
  setSkin: (skin: "navy" | "paper") => void;
  lift: () => void;
  hideChrome: () => void;
  stand: () => void;
  lay: () => void;
  setCam: (cam: "plan" | "iso") => void;
  fit: () => void;
  setOrbit: (az: number, el: number) => void;
  setDist: (dist: number) => void;
  setHeight: (h: number) => void;
  setScale: (m: number) => void;
  setTool: (t: Tool) => void;
  setHighlight: (highlight: EvidenceHighlight | null) => void;
  setZoom2d: (zoom: number) => void;
  setPan2d: (pan: { x: number; y: number }) => void;
  setPlanName: (name: string | null) => void;
  setSourcePageCount: (count: number) => void;
  setPlan: (name: string, takeoff: unknown | null, model: PresentationModel | null, sourcePreviewUrl: string | null, note: string, sourceFile?: Blob | null, viewMap?: ViewMap | null) => void;
  setSourceBuilding: (sourceBuilding: SourceBuildingData | null) => void;
  setSelectedModelPart: (selectedModelPart: ModelSelection | null) => void;
  addPoint: (p: { x: number; y: number }) => void;
  commitPending: () => void;
  clearPending: () => void;
  removeMarkup: (id: string) => void;
  addTrade: (name: string) => void;
  removeTrade: (id: string) => void;
};

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

export const useStudio = create<StudioState>((set, get) => ({
  pane: "overview",
  sheet: 0,
  skin: "navy",
  lifted: false,
  chromeHidden: false,
  showSrc: true,
  showBld: true,
  showRoof: true,
  showMan: false,
  pose: "standing",
  cam: "iso",
  height: 0,
  az: -0.7,
  el: 0.35,
  dist: 1,
  planName: null,
  takeoff: null,
  model: null,
  sourceFile: null,
  sourcePreviewUrl: null,
  sourceBuilding: null,
  selectedModelPart: null,
  sourcePageCount: 0,
  viewMap: null,
  engineNote: "No plan loaded",
  scaleM: 1,
  scaleBySheet: {},
  tool: "none",
  pending: [],
  markups: [],
  trades: [],
  highlight: null,
  capsOpen: false,
  rightCollapsed: false,
  zoom2d: 1,
  pan2d: { x: 0, y: 0 },
  snappingEnabled: true,
  floors: 1,
  explodeFloors: 0,
  activeFloor: null,
  showSurfaces: true,
  toggleSnapping: () => set({ snappingEnabled: !get().snappingEnabled }),
  toggleSurfaces: () => set({ showSurfaces: !get().showSurfaces }),
  setFloors: (floors) => set({ floors: Math.max(1, Math.min(100, floors)) }),
  setExplodeFloors: (val) => set({ explodeFloors: Math.max(0, Math.min(3, val)) }),
  setActiveFloor: (floor) => set({ activeFloor: floor }),
  setPane: (pane) => set({ pane, lifted: pane === "model" ? get().lifted : false, chromeHidden: false }),
  setSheet: (sheet) => {
    const kind: SheetKind = SHEETS[sheet]?.kind ?? "plan";
    const scaleM = sheetScale(get().scaleBySheet, sheet) ?? 1;
    if (kind === "elev") {
      set({ sheet, scaleM, pending: [], pose: "standing", cam: "iso", az: -0.7, el: 0.35 });
    } else {
      set({ sheet, scaleM, pending: [], pose: "laid", cam: "plan", az: -Math.PI / 2, el: 1.38 });
    }
  },
  toggle: (k) => set({ [k]: !get()[k] } as Partial<StudioState>),
  setSkin: (skin) => set({ skin }),
  lift: () =>
    set((s) => {
      if (!s.lifted) return { lifted: true, chromeHidden: false };
      if (!s.chromeHidden) return { chromeHidden: true };
      return { lifted: false, chromeHidden: false };
    }),
  hideChrome: () => set({ chromeHidden: !get().chromeHidden }),
  stand: () => set({ pose: "standing", cam: "iso", az: -0.7, el: 0.35 }),
  lay: () => set({ pose: "laid", cam: "plan", az: -Math.PI / 2, el: 1.38 }),
  setCam: (cam) =>
    set(
      cam === "plan"
        ? { cam, az: -Math.PI / 2, el: 1.38, pose: "laid" }
        : { cam, az: -0.7, el: 0.35, pose: "standing" },
    ),
  fit: () =>
    set({
      dist: 1,
      az: get().cam === "plan" ? -Math.PI / 2 : -0.7,
      el: get().cam === "plan" ? 1.38 : 0.35,
      zoom2d: 1,
      pan2d: { x: 0, y: 0 },
    }),
  setOrbit: (az, el) => set({ az, el }),
  setDist: (dist) => set({ dist }),
  setHeight: (h) => set({ height: h }),
  setScale: (m) => {
    const { sheet, scaleBySheet, markups } = get();
    const scaleM = Math.max(MIN_SCALE_M, m);
    set({
      scaleM,
      scaleBySheet: { ...scaleBySheet, [sheet]: scaleM },
      // Stored values were derived from the old scale; re-derive from the points.
      markups: rescaleSheetMarkups(markups, sheet, scaleM),
    });
  },
  setTool: (t) => set({ tool: t, pending: [] }),
  setHighlight: (highlight) => set({ highlight }),
  setZoom2d: (zoom2d) => set({ zoom2d }),
  setPan2d: (pan2d) => set({ pan2d }),
  setPlanName: (name) => set({ planName: name }),
  setSourcePageCount: (sourcePageCount) => set({ sourcePageCount: Math.max(0, sourcePageCount) }),
  setPlan: (name, takeoff, model, sourcePreviewUrl, note, sourceFile = null, viewMap = null) => {
    const previous = get().sourcePreviewUrl;
    if (previous?.startsWith("blob:") && previous !== sourcePreviewUrl) URL.revokeObjectURL(previous);
    set({ planName: name, takeoff, model, highlight: null, sourceFile, sourcePreviewUrl, sourceBuilding: null, selectedModelPart: null, sourcePageCount: 0, viewMap, engineNote: note });
  },
  setSourceBuilding: (sourceBuilding) => set({
    sourceBuilding,
    sourcePageCount: sourceBuilding ? Math.max(get().sourcePageCount, sourceBuilding.source.pageCount) : get().sourcePageCount,
  }),
  setSelectedModelPart: (selectedModelPart) => set({ selectedModelPart }),
  addPoint: (p) => {
    const { tool, pending, sheet, scaleM, markups } = get();
    if (tool === "count") {
      set({
        markups: [
          ...markups,
          {
            id: uid(),
            kind: "count",
            label: "Count",
            value: 1,
            unit: "ea",
            sheet,
            points: [p],
          },
        ],
      });
      return;
    }
    if (tool === "calibrate") {
      if (pending.length >= 2) return;
      set({ pending: [...pending, p] });
      return;
    }
    const next = [...pending, p];
    if (tool === "length" && next.length === 2) {
      const metres = markupValue("length", next, scaleM);
      set({
        pending: [],
        markups: [
          ...markups,
          {
            id: uid(),
            kind: "length",
            label: "Length",
            value: metres,
            unit: "m",
            sheet,
            points: next,
          },
        ],
      });
      return;
    }
    set({ pending: next });
  },
  commitPending: () => {
    const { tool, pending, sheet, scaleM, markups } = get();
    if (tool === "area" && pending.length >= 3) {
      set({
        pending: [],
        markups: [
          ...markups,
          {
            id: uid(),
            kind: "area",
            label: "Area",
            value: markupValue("area", pending, scaleM),
            unit: "m²",
            sheet,
            points: pending,
          },
        ],
      });
      return;
    }
    if (tool === "sketch" && pending.length >= 2) {
      const metres = markupValue("sketch", pending, scaleM);
      set({
        pending: [],
        markups: [
          ...markups,
          {
            id: uid(),
            kind: "sketch",
            label: "Manual trace",
            value: metres,
            unit: "m",
            sheet,
            points: pending,
          },
        ],
      });
    }
  },
  clearPending: () => set({ pending: [] }),
  removeMarkup: (id) => set({ markups: get().markups.filter((m) => m.id !== id) }),
  addTrade: (name) => {
    const n = name.trim();
    if (!n) return;
    set({ trades: [...get().trades, { id: uid(), name: n, note: "Open-ended — from this sheet, not a default pack" }] });
  },
  removeTrade: (id) => set({ trades: get().trades.filter((t) => t.id !== id) }),
}));
