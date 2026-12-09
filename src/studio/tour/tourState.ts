import { create } from "zustand";
import type { TourCategoryId } from "./tourSteps";

interface GuidedTourStoreState {
  open: boolean;
  stepIndex: number;
  categoryFilter: TourCategoryId | "all";
  showAll: boolean;
  openTour: (opts?: { category?: TourCategoryId | "all"; showAll?: boolean }) => void;
  closeTour: () => void;
  setStepIndex: (next: number | ((prev: number) => number)) => void;
  setCategoryFilter: (cat: TourCategoryId | "all") => void;
  setShowAll: (next: boolean | ((prev: boolean) => boolean)) => void;
}

/**
 * Module-scoped Guided Tour store so switching or creating project tabs (which briefly remounts
 * Studio while WorkspaceStartup acquires the new project's exclusive lock) never closes the tour
 * or drops the user's current step.
 */
export const useGuidedTour = create<GuidedTourStoreState>((set) => ({
  open: false,
  stepIndex: 0,
  categoryFilter: "all",
  showAll: false,
  openTour: (opts) =>
    set({
      open: true,
      stepIndex: 0,
      categoryFilter: opts?.category ?? "all",
      showAll: opts?.showAll ?? false,
    }),
  closeTour: () => set({ open: false }),
  setStepIndex: (next) =>
    set((s) => ({
      stepIndex: typeof next === "function" ? next(s.stepIndex) : next,
    })),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setShowAll: (next) =>
    set((s) => ({
      showAll: typeof next === "function" ? next(s.showAll) : next,
    })),
}));
