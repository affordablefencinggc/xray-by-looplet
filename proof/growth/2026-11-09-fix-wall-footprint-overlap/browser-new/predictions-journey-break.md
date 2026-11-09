# Journey-level expected red for the wall-solids fix: prediction written before the run

Break: src/studio/architect/modelCheck.ts, `if (solids) issues.push(` becomes `if (false && solids) issues.push(` (the "no-hook-in" break of tests/predictions-unit-breaks.json), the dev server on 8121 serving the broken file, journey `browser-new/q04-design-faults-journey.mjs` at desktop 1280x800 and tablet 834x1112.
Predicted red at both sizes (4): S6:the-count-line-says-two-problems (the panel says "No problems found in 6 walls and 1 rooms"), S6:both-findings-are-the-new-kind, S6:each-finding-names-both-walls-and-quotes-the-arithmetic, S6:each-finding-says-what-to-do.
Predicted green: S6:the-arithmetic-finds-the-shared-volume-the-findings-rest-on, every check of S1 to S5, the end check. Nothing else.
