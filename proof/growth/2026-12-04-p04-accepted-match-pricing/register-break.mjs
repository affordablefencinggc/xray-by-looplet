import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const root = new URL("../../../src/studio/", import.meta.url);
const controls = {
  "first-match": ["procurement/acceptedMatchPricing.ts", "candidate => candidate.id === matchId", "() => true"],
  "omit-identity": ["procurement/acceptedMatchPricing.ts", "acceptedMatch: { matchId: match.id, itemId: item.id }", "acceptedMatch: undefined"],
  "skip-relation": ["pricing/priceBooks.ts", 'for (const message of acceptedMatchPriceIssues(v)) ctx.addIssue({ code: "custom", message });', "void v;"],
  "allow-reassignment": ["pricing/priceBooks.ts", "assertAcceptedMatchPricesPreserved(session.value, parsed);", "void session;"],
  "reprice-match": ["pricing/priceBookApply.ts", "if (line.acceptedMatch)", "if (false)"],
};
const control = controls[process.env.P04_BREAK];
assert.ok(control, "Choose one named P04_BREAK control");
const [path, from, to] = control;
const target = new URL(path, root).href;
registerHooks({
  load(url, context, nextLoad) {
    const result = nextLoad(url, context);
    if (url !== target) return result;
    const source = String(result.source);
    assert.equal(source.split(from).length, 2, "The deliberate break must match once");
    return { ...result, source: source.replace(from, to) };
  },
});
