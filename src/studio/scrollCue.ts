/**
 * Whether a sideways-scrolling table has columns hidden to the right. Overflow of a few pixels is rounding, a border or a margin: no
 * column is hidden by it, so it must not raise the "More columns to the right" cue. A real hidden column is far wider than this.
 */
export const SCROLL_CUE_TOLERANCE_PX = 8;

export type ScrollBox = { scrollWidth: number; clientWidth: number; scrollLeft: number };

export function moreColumnsToTheRight(box: ScrollBox): boolean {
  const overflow = box.scrollWidth - box.clientWidth;
  const hiddenToTheRight = box.scrollWidth - box.clientWidth - box.scrollLeft;
  return overflow > SCROLL_CUE_TOLERANCE_PX && hiddenToTheRight > SCROLL_CUE_TOLERANCE_PX;
}
