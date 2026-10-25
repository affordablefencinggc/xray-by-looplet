import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCALE_CARD_SELECTOR, showScaleCard } from "./scaleCardLink.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const fakeRoot = (card: { hasInput: boolean; hasButton: boolean } | null) => {
  const log: string[] = [];
  const control = (name: string) => ({ focus: (options?: unknown) => log.push(`focus ${name} ${JSON.stringify(options)}`) });
  const root = { querySelector: (selector: string) => {
    log.push(`find ${selector}`);
    if (!card) return null;
    return {
      scrollIntoView: (options?: unknown) => log.push(`scroll ${JSON.stringify(options)}`),
      querySelector: (inner: string) => (inner.startsWith("input") && card.hasInput ? control("input") : inner.startsWith("button") && card.hasButton ? control("button") : null),
    };
  } };
  return { root, log };
};

test("the link scrolls the printed-scale card into view and focuses its ratio field", () => {
  const { root, log } = fakeRoot({ hasInput: true, hasButton: true });
  assert.equal(showScaleCard(root), true);
  assert.deepEqual(log, [`find ${SCALE_CARD_SELECTOR}`, 'scroll {"block":"center","behavior":"instant"}', 'focus input {"preventScroll":true}']);
});

test("when the scale was read from the sheet there is no field, so focus goes to the apply button", () => {
  const { root, log } = fakeRoot({ hasInput: false, hasButton: true });
  assert.equal(showScaleCard(root), true);
  assert.equal(log.at(-1), 'focus button {"preventScroll":true}');
});

test("no card on this sheet: nothing is scrolled and the caller is told", () => {
  const { root, log } = fakeRoot(null);
  assert.equal(showScaleCard(root), false);
  assert.deepEqual(log, [`find ${SCALE_CARD_SELECTOR}`]);
});

test("the selector is the class the card really carries, and the notice offers the link only above the plan while the scale is unset", () => {
  assert.match(read("./PrintedScaleAction.tsx"), /className="integrity-notice printed-scale-action"/);
  assert.equal(SCALE_CARD_SELECTOR, ".printed-scale-action");
  const studio = read("./Studio.tsx");
  assert.match(studio, /import \{ showScaleCard \} from "\.\/scaleCardLink";/);
  assert.match(studio, /notice\.needsScale && source\?\.kind === "pdf" \? <button type="button" className="pill" data-testid="notice-scale-link" onClick=\{\(\) => showScaleCard\(\)\}>Apply printed scale<\/button>/);
});
