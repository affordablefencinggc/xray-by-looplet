// Commit-pinned verification for R-14. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 8862856c7ba3e02db2ba15219755a725d8c28be4
// H1 (proof): 7b2335bf6c9d1e64c07c62ff3b1ef6aff2923558
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-14"], h0: "8862856c7ba3e02db2ba15219755a725d8c28be4", h1: "7b2335bf6c9d1e64c07c62ff3b1ef6aff2923558" });
