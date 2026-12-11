export type AssistantRect = { x: number; y: number; width: number; height: number };
export type AssistantViewport = {
  width: number;
  height: number;
  /**
   * #251: the bottom of the app's top rows (header, navigation, mode row) in CSS pixels. The panel never
   * starts above it, so an open panel cannot cover the navigation on a phone or tablet. Absent or 0 keeps
   * the previous behaviour.
   */
  topInset?: number;
};
const MARGIN = 12,
  LAUNCHER = 52;
/** The least height a panel is given below the top rows, however short the viewport is. */
const LEAST_ROOM = 120;
export function fitAssistantRect(rect: AssistantRect, viewport: AssistantViewport): AssistantRect {
  const inset = Math.max(
    0,
    Math.min(viewport.topInset ?? 0, viewport.height - MARGIN * 2 - LAUNCHER - LEAST_ROOM),
  );
  const room = viewport.height - inset - MARGIN * 2 - LAUNCHER;
  const width = Math.max(
    Math.min(300, viewport.width - MARGIN * 2),
    Math.min(rect.width, viewport.width - MARGIN * 2),
  );
  const height = Math.max(Math.min(300, room), Math.min(rect.height, room));
  return {
    width,
    height,
    x: Math.max(MARGIN, Math.min(rect.x, viewport.width - width - MARGIN)),
    y: Math.max(inset + MARGIN, Math.min(rect.y, viewport.height - height - LAUNCHER - MARGIN)),
  };
}
export function defaultAssistantRect(viewport: AssistantViewport): AssistantRect {
  // 520px tall: at 400px the header, canvas action, task record and composer left about 50px for the conversation, so a person
  // could not read a reply or a failure. Comfortable 420px default width keeps controls and tool statuses horizontal.
  return fitAssistantRect({ x: viewport.width - 436, y: viewport.height - 588, width: 420, height: 520 }, viewport);
}
export function changeAssistantRect(
  rect: AssistantRect,
  dx: number,
  dy: number,
  mode: "move" | "resize",
  viewport: AssistantViewport,
) {
  if (mode === "move")
    return fitAssistantRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, viewport);
  const height = Math.max(300, Math.min(rect.height - dy, rect.y + rect.height - MARGIN));
  return fitAssistantRect(
    { ...rect, width: rect.width + dx, height, y: rect.y + rect.height - height },
    viewport,
  );
}
export function readAssistantRect(text: string | null, viewport: AssistantViewport) {
  try {
    const value = JSON.parse(text ?? "null");
    if (
      !value ||
      !["x", "y", "width", "height"].every(
        (k) => typeof value[k] === "number" && Number.isFinite(value[k]),
      )
    )
      return defaultAssistantRect(viewport);
    const width = viewport.width >= 941 ? Math.max(360, value.width) : value.width;
    return fitAssistantRect({ ...value, width }, viewport);
  } catch {
    return defaultAssistantRect(viewport);
  }
}
