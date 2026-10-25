// Commit-pinned verification for Z-09. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): dab9ae23adf4a82ef15124747990caa4f8827369
// H1 (proof): 38dfac87f137f8fe0a73d755d51f59b6ea8c964f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["Z-09"], h0: "dab9ae23adf4a82ef15124747990caa4f8827369", h1: "38dfac87f137f8fe0a73d755d51f59b6ea8c964f" });
