// Commit-pinned verification for X-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 04af0a58832d25c1a127f29ffaeda7c64961b5ac
// H1 (proof): 7ba5767ce82fc491991b9213477d936682b2842d
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["X-14"], h0: "04af0a58832d25c1a127f29ffaeda7c64961b5ac", h1: "7ba5767ce82fc491991b9213477d936682b2842d" });
