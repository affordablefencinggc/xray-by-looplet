import type { Pane, Tool } from "./store";
import { MEASURING_TOOL_KEYS } from "./measureGate.ts";

export interface KeyboardShortcutActions {
  setPane: (pane: Pane) => void;
  setTool: (tool: Tool) => void;
  /** The project that owned the keyboard listener when it was registered. */
  projectId: string;
  toggleSnapping: (expectedProjectId: string) => void;
  cycleAngleLock: () => void;
  clearPending: () => void;
  commitPending: () => void;
  pendingLength: number;
  undo?: () => void;
  redo?: () => void;
  undoLastPoint?: () => void;
  deleteSelection?: () => void;
  clearSelection?: () => void;
  hasSelection?: boolean;
  /** True where the letters R, E, B and N mean something else (the Draftsman view). */
  suppressShapeKeys?: boolean;
  /** Why measuring is blocked right now (no locked scale, or a drawing lineage problem); a measuring letter then opens Measure and picks no tool. */
  measuringBlocked?: string | null;
}

export function shouldIgnoreShortcuts(activeElement: Element | null): boolean {
  if (!activeElement) return false;

  const tagName = activeElement.tagName.toUpperCase();
  if (
    tagName === "INPUT" ||
    tagName === "TEXTAREA" ||
    tagName === "SELECT" ||
    ("isContentEditable" in activeElement && (activeElement as any).isContentEditable)
  ) {
    return true;
  }
  return false;
}

/** #220: Single-character printable shortcuts (letters and digits without Ctrl/Cmd/Alt)
 * must ONLY fire when the active plan/CAD canvas has focus and never when focus sits on
 * the page body, a form, a panel or while a modal dialog is open. */
export function isSingleCharShortcutEvent(e: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && typeof e.key === "string" && e.key.length === 1;
}

export function isPlanCanvasFocused(activeElement: Element | null): boolean {
  if (!activeElement) return false;
  if (shouldIgnoreShortcuts(activeElement)) return false;
  const tagName = activeElement.tagName?.toUpperCase?.() ?? "";
  if (!tagName || tagName === "BODY" || tagName === "HTML") return false;
  const closest = typeof (activeElement as Element).closest === "function"
    ? (sel: string) => (activeElement as Element).closest(sel)
    : () => null;
  if (closest('form, fieldset, dialog, [role="dialog"], [aria-modal="true"], [role="menu"], [role="listbox"], [role="combobox"], aside, .settings-drawer, .workspace-settings, .live-assistant, .present-drawer, .collab-pins-drawer')) {
    return false;
  }
  const matches = typeof (activeElement as Element).matches === "function"
    ? (sel: string) => (activeElement as Element).matches(sel)
    : () => false;
  return (
    matches('[data-canvas-shortcut-scope="true"], canvas.plan-keyboard-canvas, svg.architect-plan, svg.arch-canvas') ||
    Boolean(closest('[data-canvas-shortcut-scope="true"]'))
  );
}

export function handleStudioKeyDown(
  e: { key: string; preventDefault: () => void; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; code?: string },
  actions: KeyboardShortcutActions,
  panes: { id: Pane; label: string }[]
) {
  const key = e.key;

  if (e.ctrlKey || e.metaKey) {
    // Undo/redo are ours; every other Ctrl/Cmd combination (copy, save, find, ...) belongs to the browser.
    const lower = key.toLowerCase();
    if (e.altKey) return;
    // The physical key wins on layouts whose letters are not Latin (Ctrl+Z is still the Z key).
    if (lower === "z" || e.code === "KeyZ") {
      e.preventDefault();
      if (e.shiftKey) actions.redo?.();
      else if (actions.pendingLength > 0 && actions.undoLastPoint) actions.undoLastPoint();
      else actions.undo?.();
    } else if (lower === "y" || e.code === "KeyY") {
      e.preventDefault();
      actions.redo?.();
    }
    return;
  }
  if (e.altKey) return;
  if (actions.suppressShapeKeys && /^[rebn]$/i.test(key)) return;

  if (key === "Delete" || key === "Backspace") {
    if (actions.pendingLength > 0 && actions.undoLastPoint) {
      e.preventDefault();
      actions.undoLastPoint();
    } else if (actions.hasSelection && actions.deleteSelection) {
      e.preventDefault();
      actions.deleteSelection();
    }
    return;
  }

  if (actions.measuringBlocked && MEASURING_TOOL_KEYS.test(key)) {
    // The tools are disabled in the toolbar for this reason; the shortcut must not get around it. Opening Measure shows the notice that says why.
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("none");
    return;
  }

  if (key === "l" || key === "L") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("length");
  } else if (key === "a" || key === "A") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("area");
  } else if (key === "c" || key === "C") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("count");
  } else if (key === "r" || key === "R") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("rect");
  } else if (key === "e" || key === "E") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("circle");
  } else if (key === "b" || key === "B") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("arc");
  } else if (key === "n" || key === "N") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("angle");
  } else if (key === "k" || key === "K") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("marker");
  } else if (key === "m" || key === "M") {
    e.preventDefault();
    actions.setPane("measure");
    actions.setTool("none");
  } else if (key === "s" || key === "S") {
    e.preventDefault();
    actions.toggleSnapping(actions.projectId);
  } else if (key === "o" || key === "O") {
    e.preventDefault();
    actions.cycleAngleLock();
  } else if (key === "Escape") {
    e.preventDefault();
    actions.clearPending();
    actions.clearSelection?.();
    actions.setTool("none");
  } else if (key === "Enter") {
    if (actions.pendingLength > 0) {
      e.preventDefault();
      actions.commitPending();
    }
  } else if (key >= "1" && key <= "9") {
    const idx = parseInt(key, 10) - 1;
    if (panes[idx]) {
      e.preventDefault();
      actions.setPane(panes[idx].id);
    }
  }
}
