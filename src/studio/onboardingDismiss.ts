/**
 * U-13: the Getting started card can be hidden, and the choice is remembered on this browser (not per project: it is about
 * the person having seen it, not about a drawing). Only the exact value "1" means hidden, so a damaged or foreign value shows the card.
 * A storage that cannot be read shows the card; one that cannot be written reports that the choice was not saved.
 */
export const ONBOARDING_DISMISSED_KEY = "xray:onboarding-dismissed";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readOnboardingDismissed(storage: StorageLike | undefined): boolean {
  try { return storage?.getItem(ONBOARDING_DISMISSED_KEY) === "1"; } catch { return false; }
}

/** Returns false when the choice could not be saved, so the caller can say it holds for this visit only. */
export function writeOnboardingDismissed(storage: StorageLike | undefined, dismissed: boolean): boolean {
  try {
    if (!storage) return false;
    if (dismissed) storage.setItem(ONBOARDING_DISMISSED_KEY, "1"); else storage.removeItem(ONBOARDING_DISMISSED_KEY);
    return true;
  } catch { return false; }
}
