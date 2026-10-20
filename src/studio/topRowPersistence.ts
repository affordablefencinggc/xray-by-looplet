/**
 * Top-row layout is part of a project workspace. A generic row ID such as
 * `mode` identifies chrome, not the project that owns the saved layout.
 * Encoding both values prevents one project's collapsed or resized rows from
 * changing what another project opens with.
 */
export function topRowStorageKey(projectId: string, rowId: string): string {
  if (!projectId || !rowId) throw Error("Top-row storage requires a project and row identity.");
  return `xray:top-row:v2:${encodeURIComponent(projectId)}:${encodeURIComponent(rowId)}`;
}
