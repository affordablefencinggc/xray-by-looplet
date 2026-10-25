/**
 * Takeoff > Measure keeps the card that asks for the printed scale in the Calibration column, which is below the fold at 1280x800 and two screens
 * down on a tablet. The notice above the plan offers a button that brings the card to the person: it scrolls the card into view and puts focus on
 * its first control (the ratio field, or the apply button when the scale was read from the sheet).
 */
export const SCALE_CARD_SELECTOR = ".printed-scale-action";

type FocusableLike = { focus: (options?: { preventScroll?: boolean }) => void };
type CardLike = { scrollIntoView: (options?: { block?: "center" | "start" | "nearest"; behavior?: "auto" | "instant" | "smooth" }) => void; querySelector: (selector: string) => FocusableLike | null };
type RootLike = { querySelector: (selector: string) => CardLike | null };

/** Returns true when the card was found and brought into view; false when this sheet has no such card (for example it is not a PDF). */
export function showScaleCard(root: RootLike = document as unknown as RootLike): boolean {
  const card = root.querySelector(SCALE_CARD_SELECTOR);
  if (!card) return false;
  card.scrollIntoView({ block: "center", behavior: "instant" });
  const target = card.querySelector("input:not([disabled])") ?? card.querySelector("button:not([disabled])");
  target?.focus({ preventScroll: true });
  return true;
}
