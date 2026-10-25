// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 6faa568c900a5e051636cea59a8ba12498538e29
// H1 (proof): e0953118d7cd81107f9a23fcea17da299132bc1f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "6faa568c900a5e051636cea59a8ba12498538e29", h1: "e0953118d7cd81107f9a23fcea17da299132bc1f" });
