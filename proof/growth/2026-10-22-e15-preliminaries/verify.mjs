// Commit-pinned verification for E-15. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 69c998fd4f91835ffcd61d1b46fafdda670ed085
// H1 (proof): 8b360b5842bfd2422fcdc211446fcd8645557432
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-15"], h0: "69c998fd4f91835ffcd61d1b46fafdda670ed085", h1: "8b360b5842bfd2422fcdc211446fcd8645557432" });
