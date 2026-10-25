// Commit-pinned verification for U-01. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a49182054531dc3c9cbb538ba04d270ed9f111fb
// H1 (proof): e51cd47984c2791959cf780ab60d2735ef226bbb
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-01"], h0: "a49182054531dc3c9cbb538ba04d270ed9f111fb", h1: "e51cd47984c2791959cf780ab60d2735ef226bbb" });
