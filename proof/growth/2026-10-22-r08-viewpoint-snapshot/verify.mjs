// Commit-pinned verification for R-08. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): a9ca9ad81fbecec2fc405d68e750342b69655d38
// H1 (proof): 459cd4a069b85baabad0d18fccae8d6172aec86f
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["R-08"], h0: "a9ca9ad81fbecec2fc405d68e750342b69655d38", h1: "459cd4a069b85baabad0d18fccae8d6172aec86f" });
