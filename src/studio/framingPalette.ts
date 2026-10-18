/** Stable construction-role colors for the generated frame and its on-screen key. */
export const FRAMING_ROLE_COLORS = {
  "frame-bottom-plate": "#6b7b58",
  "frame-top-plate": "#337491",
  "frame-ribbon-plate": "#d59420",
  "frame-noggin": "#2f8b80",
} as const;

export const FRAMING_ROLE_LEGEND = [
  { type: "frame-bottom-plate", label: "Bottom plate" },
  { type: "frame-top-plate", label: "Top plate" },
  { type: "frame-ribbon-plate", label: "Ribbon plate" },
  { type: "frame-noggin", label: "Staggered noggings" },
] as const;

export function framingRoleColor(type: string): string | undefined {
  return Object.hasOwn(FRAMING_ROLE_COLORS, type)
    ? FRAMING_ROLE_COLORS[type as keyof typeof FRAMING_ROLE_COLORS]
    : undefined;
}
