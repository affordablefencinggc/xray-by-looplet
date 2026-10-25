// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dcdf0b79935e9a3714d6076138decf8b09a08bbe
// H1 (proof): d97f59a7a1ab04f6bd1bb1cada7a59800a9ccede
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "dcdf0b79935e9a3714d6076138decf8b09a08bbe", h1: "d97f59a7a1ab04f6bd1bb1cada7a59800a9ccede" });
