// Commit-pinned verification for U-13. Reads every artifact from the git blobs at the pinned commits.
// H0 (code): 755cd0ae045057b8ff95ec9564e5d3a37852749e
// H1 (proof): d77530b862e1d938bf636cb3b8d6ab047dc9c429
import { verifyRows } from "../2026-10-22-az-pricing-rows/tools/verify-common.mjs";

verifyRows({ ids: ["U-13"], h0: "755cd0ae045057b8ff95ec9564e5d3a37852749e", h1: "d77530b862e1d938bf636cb3b8d6ab047dc9c429" });
