/**
 * D-12: the numbers that a callout's drawing and its place on the paper both depend on, kept in one file so they cannot drift apart. Millimetres, measured
 * from the paper's top-left corner. Nothing here imports anything, so the glyph (sheetCallouts.ts) and the placement rules (sheetCalloutPlacements.ts) can both
 * use it.
 */
export const CALLOUT_RADIUS_MM = 6;

/**
 * The caption lines under a bubble (the pinned revision, and a warning when the target cannot be trusted): the first baseline sits CAPTION_FIRST_MM below the
 * bubble's lower edge and the next ones CAPTION_STEP_MM apart. There are never more than CAPTION_LINES_MAX.
 */
export const CAPTION_FIRST_MM = 2.6, CAPTION_STEP_MM = 2.4, CAPTION_LINES_MAX = 2;
/** Space kept between the last caption line and the title block rule. */
const CAPTION_CLEARANCE_MM = 1;

/** The sheet frame is 8 mm in from the paper edge; the title block takes the bottom 42 mm (see exportDrawingPdf and the paper preview). */
export const FRAME_MM = 8, TITLE_BLOCK_MM = 42;

export type CalloutLimits = { minX: number; maxX: number; minY: number; maxY: number };

/** From a bubble's centre down to the last caption line and its clearance: the room under a bubble that is kept whether or not it has captions today. */
export const CAPTION_DEPTH_MM = CALLOUT_RADIUS_MM + CAPTION_FIRST_MM + (CAPTION_LINES_MAX - 1) * CAPTION_STEP_MM + CAPTION_CLEARANCE_MM;

/**
 * Where a bubble's centre may be on a paper of this size (millimetres): the whole bubble inside the frame, and the caption lines it may print under it
 * above the title block. The lowest place is the same whether or not a callout has captions today, because a target that is trusted now can be superseded
 * by a later issue.
 */
export function calloutLimits([width, height]: readonly [number, number]): CalloutLimits {
  const margin = FRAME_MM + CALLOUT_RADIUS_MM;
  return { minX: margin, maxX: width - margin, minY: margin, maxY: height - TITLE_BLOCK_MM - CAPTION_DEPTH_MM };
}

/**
 * The room a callout keeps to itself on the printed paper, so that no two callouts overlap: 10 mm each side of the bubble's centre (the bubble is 6 mm; the
 * longest caption a callout prints, TARGET ARCHIVED or a long revision, is about 19 mm across at the caption size) and from the top of the bubble down to its
 * last caption line. It is the same for every callout whatever it says today, for the reason the lowest place is: a target that is trusted now can be superseded
 * by a later issue and print captions, and the callouts must not move when that happens.
 */
export const FOOTPRINT_HALF_WIDTH_MM = 10;
export const FOOTPRINT_WIDTH_MM = 2 * FOOTPRINT_HALF_WIDTH_MM, FOOTPRINT_HEIGHT_MM = CALLOUT_RADIUS_MM + CAPTION_DEPTH_MM;
