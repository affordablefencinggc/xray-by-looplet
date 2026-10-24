import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ONBOARDING_DISMISSED_KEY, readOnboardingDismissed, writeOnboardingDismissed } from "./onboardingDismiss.ts";

// U-13: the Getting started card can be hidden, the choice is remembered on this browser, and a damaged value never hides it.
function memory(initial: Record<string, string> = {}, fail: { get?: boolean; set?: boolean; remove?: boolean } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => { if (fail.get) throw new Error("read failed"); return map.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (fail.set) throw Object.assign(new Error("quota"), { name: "QuotaExceededError" }); map.set(k, v); },
    removeItem: (k: string) => { if (fail.remove) throw new Error("remove failed"); map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

test("U-13: the card shows by default, hides once chosen, is remembered and comes back when asked", () => {
  const storage = memory();
  assert.equal(readOnboardingDismissed(storage), false, "shown on a first visit");
  assert.equal(writeOnboardingDismissed(storage, true), true);
  assert.equal(readOnboardingDismissed(storage), true, "remembered");
  assert.deepEqual(storage.dump(), { [ONBOARDING_DISMISSED_KEY]: "1" });
  assert.equal(writeOnboardingDismissed(storage, false), true);
  assert.equal(readOnboardingDismissed(storage), false, "shown again when asked");
  assert.deepEqual(storage.dump(), {}, "showing it again leaves no record");
});

test("U-13: only the exact value 1 hides the card; a damaged or foreign value shows it", () => {
  for (const value of ["", "0", "true", "yes", "1 ", "{\"dismissed\":true}", "null", "x".repeat(1_000_000), "[]"]) assert.equal(readOnboardingDismissed(memory({ [ONBOARDING_DISMISSED_KEY]: value })), false, JSON.stringify(value).slice(0, 30));
  assert.equal(readOnboardingDismissed(undefined), false);
});

test("U-13: an unreadable store shows the card, and a store that cannot be written reports that the choice was not saved", () => {
  assert.equal(readOnboardingDismissed(memory({ [ONBOARDING_DISMISSED_KEY]: "1" }, { get: true })), false);
  const full = memory({}, { set: true });
  assert.equal(writeOnboardingDismissed(full, true), false);
  assert.deepEqual(full.dump(), {}, "nothing was written");
  assert.equal(writeOnboardingDismissed(memory({ [ONBOARDING_DISMISSED_KEY]: "1" }, { remove: true }), false), false);
  assert.equal(writeOnboardingDismissed(undefined, true), false);
});

test("U-13: the card offers Hide this card, and when hidden says so and offers Show getting started again", () => {
  const card = readFileSync(new URL("./GettingStarted.tsx", import.meta.url), "utf8");
  assert.match(card, />Hide this card</);
  assert.match(card, />Show getting started again</);
  assert.match(card, /hidden for this visit only: this browser could not save the choice/);
  assert.match(card, /This project starts empty\. Nothing you see is an example/, "the card's own promise is unchanged");
});
