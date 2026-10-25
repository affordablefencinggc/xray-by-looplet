// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b4dd8b685fba22d1f05416d540649760fbf95c47
// H1 (proof): f99c71276e1993e5bd95ef0a516ae9b29fcc6c43
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "b4dd8b685fba22d1f05416d540649760fbf95c47", h1: "f99c71276e1993e5bd95ef0a516ae9b29fcc6c43" });
