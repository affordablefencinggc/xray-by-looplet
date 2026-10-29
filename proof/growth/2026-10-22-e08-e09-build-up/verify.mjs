// Commit-pinned verification for E-08 and E-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): b8bb1d4e9def757604737511c72eb7fe5556de0f
// H1 (proof): 4722599216cb08f51a6fe9313d24a1b7c2278771
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["E-08","E-09"], h0: "b8bb1d4e9def757604737511c72eb7fe5556de0f", h1: "4722599216cb08f51a6fe9313d24a1b7c2278771" });
