// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 29eaa6ebee00109343936690063fb41c08f8dd37
// H1 (proof): 428905431549f3cbd3cbd3999e9248fefe34d630
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "29eaa6ebee00109343936690063fb41c08f8dd37", h1: "428905431549f3cbd3cbd3999e9248fefe34d630" });
