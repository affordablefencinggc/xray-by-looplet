// Commit-pinned verification for R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 1d3c0441b3f4684ae3223f5ea93c5f0eca0a1ed6
// H1 (proof): 0201939473173a040030c6e90f02370b6a5a9ed4
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08"], h0: "1d3c0441b3f4684ae3223f5ea93c5f0eca0a1ed6", h1: "0201939473173a040030c6e90f02370b6a5a9ed4" });
