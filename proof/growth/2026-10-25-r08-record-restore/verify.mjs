// Commit-pinned verification for R-08 and R-07. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dcdf0b79935e9a3714d6076138decf8b09a08bbe
// H1 (proof): c0a848c783fdb3a06702b2b0d45a1bfb40563e74
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08","R-07"], h0: "dcdf0b79935e9a3714d6076138decf8b09a08bbe", h1: "c0a848c783fdb3a06702b2b0d45a1bfb40563e74" });
