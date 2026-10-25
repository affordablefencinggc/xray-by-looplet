/**
 * Top-row layout is part of a project workspace. A generic row ID such as
 * `mode` identifies chrome, not the project that owns the saved layout.
 * Encoding both values prevents one project's collapsed or resized rows from
 * changing what another project opens with.
 */
/**
 * Whether a row opens collapsed. A saved layout that says collapsed true or false is what the person chose and wins; with nothing saved
 * (or a value that is not a plain true or false) the row uses its own default.
 */
export function resolveCollapsed(saved: unknown, defaultCollapsed: boolean): boolean {
  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    const collapsed = (saved as { collapsed?: unknown }).collapsed;
    if (typeof collapsed === "boolean") return collapsed;
  }
  return defaultCollapsed;
}

export function topRowStorageKey(projectId: string, rowId: string): string {
  if (!projectId || !rowId) throw Error("Top-row storage requires a project and row identity.");
  return `xray:top-row:v2:${encodeURIComponent(projectId)}:${encodeURIComponent(rowId)}`;
}
